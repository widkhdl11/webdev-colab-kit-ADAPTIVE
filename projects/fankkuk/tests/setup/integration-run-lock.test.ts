import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acquireRunLock, RUN_LOCK_MAX_AGE_MS } from "./integration-run-lock";

// 통합 시험 실행 잠금 — 같은 로컬 DB 에 실행 둘이 동시에 붙으면 시작·끝 정리가 서로의 시험 데이터를 지운다.
// 잠금 자체만 본다(DB 에 붙지 않는다). 시작 정리보다 먼저 잡는지는 tests/integration/global-cleanup.ts 의 순서다.

let dir: string;
let lock: string;
const T0 = new Date("2026-12-06T00:00:00.000Z");
const at = (ms: number) => () => new Date(T0.getTime() + ms);
const holder = (pid: number, startedAt = T0) => JSON.stringify({ pid, startedAt: startedAt.toISOString(), token: "other" });
const owner = () => (JSON.parse(readFileSync(lock, "utf8")) as { pid: number }).pid;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "run-lock-"));
  lock = join(dir, "nested", "integration-run.lock");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("통합 시험 실행 잠금", () => {
  it("아무도 안 잡았으면 잡고(폴더가 없어도), 푸는 함수가 잠금 파일을 지운다", () => {
    const release = acquireRunLock(lock, { pid: 111, now: at(0) });
    expect(owner()).toBe(111);
    release();
    expect(existsSync(lock)).toBe(false);
  });

  it("살아 있는 다른 실행이 잡고 있으면 이유를 담아 던지고, 그 잠금은 그대로 둔다", () => {
    acquireRunLock(lock, { pid: 111, now: at(0) });
    expect(() => acquireRunLock(lock, { pid: 222, now: at(60_000), isAlive: () => true })).toThrow(/다른 통합 시험 실행이 같은 로컬 DB 를 쓰고 있다\(프로세스 111,/);
    expect(owner()).toBe(111);
  });

  it("주인 프로세스가 없는 잠금(강제 종료로 끝 정리를 못 한 실행)은 넘겨받는다", () => {
    acquireRunLock(lock, { pid: 111, now: at(0) });
    const release = acquireRunLock(lock, { pid: 222, now: at(60_000), isAlive: (p) => p !== 111 });
    expect(owner()).toBe(222);
    release();
    expect(existsSync(lock)).toBe(false);
  });

  it("최대 나이 경계 — 나이가 한도 1초 전이면 던지고, 한도에 닿으면 주인이 살아 있어도 넘겨받는다(번호가 다른 프로세스에 다시 쓰인 경우)", () => {
    acquireRunLock(lock, { pid: 111, now: at(0) });
    expect(() => acquireRunLock(lock, { pid: 222, now: at(RUN_LOCK_MAX_AGE_MS - 1000), isAlive: () => true })).toThrow(/프로세스 111/);
    acquireRunLock(lock, { pid: 222, now: at(RUN_LOCK_MAX_AGE_MS), isAlive: () => true });
    expect(owner()).toBe(222);
  });

  it("주인을 알 수 없는 깨진 잠금 파일은 넘겨받는다", () => {
    acquireRunLock(lock, { pid: 111, now: at(0) })(); // 폴더만 만들어 두고
    writeFileSync(lock, "{\"pid\":");
    acquireRunLock(lock, { pid: 222, now: at(0), isAlive: () => true });
    expect(owner()).toBe(222);
  });

  it("넘겨받힌 뒤 원래 주인이 푸는 함수를 불러도 새 주인의 잠금은 지우지 않는다", () => {
    const releaseOld = acquireRunLock(lock, { pid: 111, now: at(0) });
    acquireRunLock(lock, { pid: 222, now: at(60_000), isAlive: (p) => p !== 111 });
    releaseOld();
    expect(owner()).toBe(222);
  });

  it("실제 프로세스로 — 이 프로세스가 잡은 잠금은 막고, 이미 끝난 프로세스가 남긴 잠금은 넘겨받는다", () => {
    acquireRunLock(lock, { now: at(0) }); // 이 시험 프로세스 번호
    expect(() => acquireRunLock(lock, { pid: 222, now: at(60_000) })).toThrow(/다른 통합 시험 실행/);

    const ended = spawnSync(process.execPath, ["-e", ""]).pid;
    writeFileSync(lock, holder(ended));
    acquireRunLock(lock, { pid: 222, now: at(60_000) });
    expect(owner()).toBe(222);
  });
});
