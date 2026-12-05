import { randomBytes } from "node:crypto";
import { mkdirSync, openSync, readFileSync, unlinkSync, writeSync, closeSync } from "node:fs";
import { dirname } from "node:path";

// 통합 시험 실행 잠금 — 같은 로컬 DB 에 통합 시험 실행 둘이 동시에 붙지 않게 한다.
// 통합 시험은 시작할 때와 끝날 때 시험 주문·시험 계정을 지운다(tests/integration/global-cleanup.ts).
// 두 실행이 겹치면 한쪽의 정리가 다른 쪽이 쓰는 중인 데이터를 지워 시험이 무더기로 실패하거나 끝나지 않는다
// (2026-10-15 전체 실행 40분 넘게 안 끝남 · 12-03 알림 시험 24개 실패 · 12-06 세션 둘이 겹침).
// 여러 세션이 같은 레포·같은 DB 를 쓰므로 약속으로는 못 막는다 — 정리 전에 이 잠금을 먼저 잡고, 못 잡으면 정리도 시험도 하지 않는다.

/** 이보다 오래된 잠금은 주인 프로세스 번호가 살아 있어도 낡은 것으로 본다 — 전체 실행이 3시간까지 걸린 적이 있다(BACKLOG 10-30). 번호가 다른 프로세스에 다시 쓰였을 때를 위한 것이다 */
export const RUN_LOCK_MAX_AGE_MS = 6 * 60 * 60 * 1000;

type LockBody = { pid: number; startedAt: string; token: string };

type Deps = {
  pid?: number;
  now?: () => Date;
  isAlive?: (pid: number) => boolean;
};

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0); // 신호 0 은 보내지 않고 있는지만 본다
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM"; // 있지만 권한이 없다 = 살아 있다
  }
}

function readLock(path: string): LockBody | null {
  try {
    const body = JSON.parse(readFileSync(path, "utf8")) as Partial<LockBody>;
    if (typeof body.pid !== "number" || typeof body.startedAt !== "string" || typeof body.token !== "string") return null;
    return body as LockBody;
  } catch {
    return null; // 반쯤 쓰인 파일·깨진 파일 — 주인을 알 수 없으니 낡은 것으로 본다
  }
}

function tryCreate(path: string, body: LockBody): boolean {
  let fd: number;
  try {
    fd = openSync(path, "wx"); // 파일이 이미 있으면 실패한다 — 두 실행이 동시에 와도 하나만 만든다
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
  try {
    writeSync(fd, JSON.stringify(body));
  } finally {
    closeSync(fd);
  }
  return true;
}

/**
 * 잠금을 잡고 푸는 함수를 돌려준다. 다른 실행이 잡고 있으면 이유를 담아 던진다.
 * 주인 프로세스가 죽었거나(강제 종료로 끝 정리를 못 한 실행) 너무 오래된 잠금은 넘겨받는다.
 */
export function acquireRunLock(path: string, deps: Deps = {}): () => void {
  const pid = deps.pid ?? process.pid;
  const now = deps.now ?? (() => new Date());
  const isAlive = deps.isAlive ?? processAlive;
  mkdirSync(dirname(path), { recursive: true });

  const mine: LockBody = { pid, startedAt: now().toISOString(), token: randomBytes(8).toString("hex") };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (tryCreate(path, mine)) return () => releaseRunLock(path, mine.token);
    const held = readLock(path);
    if (held) {
      const age = now().getTime() - new Date(held.startedAt).getTime();
      if (isAlive(held.pid) && age < RUN_LOCK_MAX_AGE_MS) {
        throw new Error(
          `다른 통합 시험 실행이 같은 로컬 DB 를 쓰고 있다(프로세스 ${held.pid}, ${held.startedAt} 시작). ` +
            `동시에 돌면 시작·끝 정리가 서로의 시험 데이터를 지운다 — 그 실행이 끝난 뒤 다시 돌린다. 잠금 파일: ${path}`,
        );
      }
    }
    try {
      unlinkSync(path); // 낡은 잠금 — 지우고 한 번 더 만든다(그 사이 다른 실행이 먼저 만들면 다음 바퀴에서 그 주인을 본다)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  throw new Error(`통합 시험 실행 잠금을 잡지 못했다(다른 실행과 동시에 시작한 것으로 보인다) — 다시 돌린다. 잠금 파일: ${path}`);
}

/** 내가 잡은 잠금일 때만 지운다 — 낡았다고 넘겨받은 다른 실행의 잠금을 지우지 않게 */
export function releaseRunLock(path: string, token: string): void {
  const held = readLock(path);
  if (!held || held.token !== token) return;
  try {
    unlinkSync(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
