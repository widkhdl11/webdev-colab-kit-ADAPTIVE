#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: 보호 파일 패치를 붙이기 전후에 사람이 판정할 때 쓴다 — 게이트가 부르면 graph-stop 사본을 띄워 게이트→훅→게이트로 서로를 부른다
// check-graph-stop-reuse.mjs — 답 마무리 훅(graph-stop)의 「바뀐 파일이 없으면 지난 게이트 결과를 다시 쓴다」 검사.
//
// 사용: node scripts/check-graph-stop-reuse.mjs [훅 경로]   (기본: gates/graph-stop.mjs) — 30초 안팎
//
// 진짜 레포에서 돌리면 다른 세션이 파일을 고치는 순간 결과가 흔들리고 전체 검사가 한 번에 5~9분 걸린다.
// 그래서 임시 폴더에 작은 git 저장소를 만들어 돌린다: graph.mjs·gates/ 를 그대로 복사하고, 훅은 검사할 파일로,
// gates/run-gates.mjs 만 3초짜리 가짜로 바꾼다. 가짜 게이트는 돌 때마다 횟수를 세므로
// 「재사용했나」를 출력 문구가 아니라 **실제로 게이트가 돌았는지**로 판정한다.
//
// 가짜 게이트: src/bad.ts 가 있으면 FSD 위반, flaky.txt 가 있으면 시험 실패를 내고 exit 2.
//
// 항목 (패치 전 훅이면 2) 에서 실패한다)
//   1) 첫 실행 → 게이트가 돈다
//   2) 바뀐 것 없이 다시 → 게이트가 안 돈다
//   3) 훅이 쓰는 HANDOFF.md 만 바뀜 → 안 돈다
//   4) 소스 한 줄 수정 → 돈다
//   5) 이미 수정된 그 파일을 한 번 더 수정 → 돈다
//   6) 위반 심기(src/bad.ts) → 돌고, 게이트 실패(exit 2)로 잡힌다          ← 심은 위반을 재사용으로 놓치지 않는지
//   7) 위반 지움 → 5) 와 같은 상태라 안 돈다
//   8) 시험 실패(flaky.txt) → 돈다. 그대로 다시 → 또 돈다           ← 시험 실패는 저장하지 않는다
//   9) GRAPH_STOP_FULL=1 → 바뀐 것 없어도 돈다

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const KIT = process.cwd();
const hookSrc = resolve(process.argv[2] ?? join(KIT, "gates", "graph-stop.mjs"));
const box = mkdtempSync(join(tmpdir(), "graph-stop-reuse-"));
const counter = join(box + "-count.txt");
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? "  통과" : "  실패"} — ${msg}`); if (!cond) failed++; return cond; };
const git = (...a) => spawnSync("git", a, { cwd: box, encoding: "utf-8" });
const put = (p, s) => { mkdirSync(join(box, p, ".."), { recursive: true }); writeFileSync(join(box, p), s); };
const count = () => (existsSync(counter) ? readFileSync(counter, "utf-8").length : 0);

const FAKE_GATES = `// 가짜 게이트 — 돌 때마다 횟수 파일에 한 글자 붙인다
import { appendFileSync, existsSync } from "node:fs";
appendFileSync(${JSON.stringify(counter)}, "x");
await new Promise((r) => setTimeout(r, 3000));
const errs = [];
if (existsSync("projects/demo/src/bad.ts")) errs.push("[fsd/IMPORT] projects/demo/src/bad.ts:1 — shared 가 entities 를 불러온다");
if (existsSync("projects/demo/flaky.txt")) errs.push("[test/FAIL] projects/demo: npm test 실패");
if (errs.length) { console.error(errs.join("\\n")); process.exit(2); }
console.log("게이트 통과");
`;

function hook(label, env = {}) {
  const before = count();
  const r = spawnSync("node", [join(box, "gates", "graph-stop.mjs")], { cwd: box, encoding: "utf-8", env: { ...process.env, GRAPH_STOP_FULL: "", ...env } });
  const ran = count() > before;
  console.log(`[${label}] 게이트 ${ran ? "돌았다" : "안 돌았다(재사용)"}, 훅 exit ${r.status}`);
  if (r.status !== 0 && r.status !== 2) console.log((r.stdout ?? "") + (r.stderr ?? ""));
  return { ran, status: r.status };
}

try {
  cpSync(join(KIT, "graph.mjs"), join(box, "graph.mjs"));
  cpSync(join(KIT, "gates"), join(box, "gates"), { recursive: true });
  cpSync(hookSrc, join(box, "gates", "graph-stop.mjs"));
  writeFileSync(join(box, "gates", "run-gates.mjs"), FAKE_GATES);
  put("ACTIVE", "demo\n");
  put("projects/demo/src/a.ts", "export const a = 1;\n");
  put("projects/demo/workspace/.keep", "");
  git("init", "-q");
  git("-c", "user.email=t@t", "-c", "user.name=t", "add", "-A");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init");
  console.log(`훅: ${hookSrc}\n임시 저장소: ${box}\n`);

  ok(hook("1 첫 실행").ran, "1) 첫 실행은 게이트가 돈다");
  if (!ok(!hook("2 바뀐 것 없음").ran, "2) 바뀐 파일이 없으면 게이트를 다시 돌리지 않는다")) {
    console.log("\n재사용이 안 된다 — 패치 전 훅이다. 나머지는 건너뛴다.");
  } else {
    const ho = join(box, "projects/demo/workspace/HANDOFF.md");
    writeFileSync(ho, readFileSync(ho, "utf-8") + "\n<!-- 검사 -->\n");
    ok(!hook("3 HANDOFF 만 바뀜").ran, "3) 훅이 쓰는 HANDOFF.md 만 바뀐 턴은 다시 돌리지 않는다");

    put("projects/demo/src/a.ts", "export const a = 2;\n");
    ok(hook("4 소스 수정").ran, "4) 소스 한 줄을 고치면 게이트가 돈다");
    put("projects/demo/src/a.ts", "export const a = 3;\n");
    ok(hook("5 이미 수정된 파일 재수정").ran, "5) 이미 수정된(커밋 안 된) 파일을 다시 고쳐도 게이트가 돈다");

    put("projects/demo/src/bad.ts", "import '@/entities/x';\n");
    // 훅이 턴을 막는지는 보지 않는다 — 활성 프로젝트 실패를 막는지는 이 패치와 별개다(2026-09-04 부터 막지 않는다).
    // 여기서 보는 것: 게이트가 다시 돌아 위반을 잡았고, 그 결과가 기록에 실패로 남았는가.
    const v = hook("6 위반 심음");
    const rec = () => { try { return JSON.parse(readFileSync(join(box, ".git", "graph-stop-gate-cache.json"), "utf-8")).entries; } catch { return []; } };
    ok(v.ran && rec().some((e) => e.status === 2 && (e.stdout + e.stderr).includes("src/bad.ts")), "6) 심은 위반을 재사용으로 놓치지 않는다 — 게이트가 돌아 실패(exit 2)로 잡는다");
    rmSync(join(box, "projects/demo/src/bad.ts"));
    const back = hook("7 위반 지움");
    ok(!back.ran, "7) 5) 와 같은 상태로 돌아오면 그때 결과를 다시 쓴다");

    put("projects/demo/flaky.txt", "1");
    const f1 = hook("8a 시험 실패");
    const f2 = hook("8b 그대로 다시");
    ok(f1.ran && f2.ran && !rec().some((e) => (e.stdout + e.stderr).includes("[test/")), "8) 시험 실패 결과는 저장하지 않는다 — 같은 상태여도 다시 돈다");
    rmSync(join(box, "projects/demo/flaky.txt"));
    hook("8c 시험 실패 지움");

    ok(hook("9 강제", { GRAPH_STOP_FULL: "1" }).ran, "9) GRAPH_STOP_FULL=1 이면 바뀐 것 없어도 돈다");
  }
  console.log(failed ? `\n실패 ${failed}건` : "\n전부 통과");
  process.exitCode = failed ? 1 : 0;
} finally {
  rmSync(box, { recursive: true, force: true });
  rmSync(counter, { force: true });
}
