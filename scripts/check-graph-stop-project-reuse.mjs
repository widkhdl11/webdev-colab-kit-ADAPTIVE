#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: 보호 파일 패치(gates/graph-stop.mjs·gates/run-gates.mjs)를 붙이기 전후에 사람이 판정할 때 쓴다 — 게이트가 부르면 게이트 사본을 띄워 게이트→훅→게이트로 서로를 부른다
//
// check-graph-stop-project-reuse.mjs — 답 마무리 훅의 「타입 검사·테스트는 파일이 바뀐 프로젝트만 다시 돌린다」와
// 게이트의 「시안 폴더는 docs 경계 검사에서 뺀다」 검사.
//
// 사용: node scripts/check-graph-stop-project-reuse.mjs [--graph-stop <경로>] [--run-gates <경로>]
//       경로를 안 주면 이 레포의 gates/ 를 쓴다. 3~5분.
//
// 진짜 레포에서는 다른 세션이 파일을 고치는 순간 결과가 흔들리므로, 임시 폴더에 작은 git 저장소를 만들어 돈다.
// 「다시 돌았는가」는 출력 문구가 아니라 **프로젝트의 테스트가 실제로 실행됐는지**(테스트가 남기는 표시)로 판정한다.
//
// G — 훅의 판단(가짜 게이트: 아래 계약대로 「빼 달라는 프로젝트는 안 돌리고, 돌린 프로젝트마다 결과 줄」을 낸다)
//   G1  첫 실행 → a·b 둘 다 돈다
//   G2  a 의 소스만 고침 → a 만 돈다                                         ← 패치 전 실패
//   G3  아무것도 안 바뀜 → 하나도 안 돈다(1단 재사용)
//   G4  b 의 과정 기록(workspace/PROGRESS.md)만 고침 → 하나도 안 돈다
//   G5  공용 파일(scripts/ 아래 새 파일) → 둘 다 돈다
//   G6  공용 파일을 고쳐 커밋 → 둘 다 돈다
//   G7  a 를 고쳐 커밋 → a 만 돈다(다른 프로젝트 커밋이 b 를 다시 돌리지 않는다)
//   G8  b 시험 실패 → b 가 돌고, 그대로 다시 → b 가 또 돈다(실패는 건너뛰지 않는다). a 는 안 돈다
//   G9  b 실패가 출력에서 잘림(결과 줄만 fail) → 그대로 다시 → b 가 또 돈다(실패 줄 없음을 통과로 읽지 않는다)
//   G10 새 프로젝트 c → c 만 돈다
//   G11 기록이 2시간 지남 → 전부 돈다
//   G12 GRAPH_STOP_FULL=1 → 전부 돈다
//   G13 a 에 추적 안 하는 새 파일 → a 만 돈다
// R — 진짜 게이트(run-gates)가 계약을 지키는가
//   R1  옵션 없음 → 두 프로젝트 시험이 다 돌고 결과 줄이 둘
//   R2  --tsc-test-skip=p1 → p2 만 돈다                                        ← 패치 전 실패
//   R3  실패가 30건을 넘어 p2 의 [test/FAIL] 줄이 잘려도 p2 결과 줄은 fail       ← 패치 전 실패(결과 줄이 없다)
// D — docs 경계 검사
//   D1  시안 폴더(docs/design/mockups)에 하네스 이름을 심음 → 신고하지 않는다   ← 패치 전 실패
//   D2  docs 바로 아래에 심음 → 신고한다(검사가 계속 돈다는 확인)
// C — 진짜 훅 + 진짜 게이트를 같이(부분 적용 판정용 — 어느 조합이든 「바뀐 프로젝트·실패한 프로젝트는 반드시 돈다」)
//   C1  첫 실행 → 둘 다 돈다
//   C2  p1 만 고침 → p1 은 반드시 돈다. p2 는 두 파일 다 새 것일 때만 건너뛴다    ← 패치 전 실패(p2 도 돈다)
//   C3  p2 시험 실패 → p2 가 돈다. 그대로 다시 → p2 가 또 돈다

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const KIT = process.cwd();
const argOf = (k) => { const i = process.argv.indexOf(k); return i > 0 ? resolve(process.argv[i + 1]) : null; };
const GS = argOf("--graph-stop") ?? join(KIT, "gates", "graph-stop.mjs");
const RG = argOf("--run-gates") ?? join(KIT, "gates", "run-gates.mjs");
let failed = 0;
const ok = (cond, msg, why = "") => { console.log(`${cond ? "  통과" : "  실패"} — ${msg}${!cond && why ? `\n         ${why}` : ""}`); if (!cond) failed++; return cond; };
const boxes = [];
const newBox = (tag) => { const b = mkdtempSync(join(tmpdir(), `gs-proj-${tag}-`)); boxes.push(b); return b; };
const put = (box, p, s) => { mkdirSync(join(box, p, ".."), { recursive: true }); writeFileSync(join(box, p), s); };
const git = (box, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: box, encoding: "utf-8" });
const commitAll = (box, m) => { git(box, "add", "-A"); git(box, "commit", "-qm", m); };
const ranSince = (counter, before) => (existsSync(counter) ? readFileSync(counter, "utf-8").slice(before.length) : "");
const readCounter = (counter) => (existsSync(counter) ? readFileSync(counter, "utf-8") : "");
const set = (s) => [...new Set(s.split(""))].sort().join("");

// 공통: 훅이 돌 수 있는 최소 킷
function kitBase(box, { gs, rg }) {
  cpSync(join(KIT, "graph.mjs"), join(box, "graph.mjs"));
  cpSync(join(KIT, "gates"), join(box, "gates"), { recursive: true });
  cpSync(gs, join(box, "gates", "graph-stop.mjs"));
  if (rg) cpSync(rg, join(box, "gates", "run-gates.mjs"));
  put(box, "README.md", "공용 파일\n");
}
function hook(box, env = {}) {
  return spawnSync("node", [join(box, "gates", "graph-stop.mjs")], { cwd: box, encoding: "utf-8", env: { ...process.env, GRAPH_STOP_FULL: "", ...env } });
}

console.log(`훅: ${GS}\n게이트: ${RG}\n`);
try {
  // ═══ G ═══
  {
    console.log("G — 훅의 판단(가짜 게이트)");
    const box = newBox("g");
    const counter = join(box + "-count.txt");
    const FAKE = `import { appendFileSync, existsSync, readdirSync } from "node:fs";
const arg = process.argv.find((a) => a.startsWith("--tsc-test-skip=")) ?? "";
const skip = new Set(arg.slice("--tsc-test-skip=".length).split(",").filter(Boolean));
const errs = [];
for (const p of readdirSync("projects").sort()) {
  if (!existsSync("projects/" + p + "/src") || skip.has(p)) continue;
  appendFileSync(${JSON.stringify(counter)}, p);
  const fail = existsSync("projects/" + p + "/fail.txt");
  const hidden = existsSync("projects/" + p + "/fail-hidden.txt");
  if (fail) errs.push("[test/FAIL] projects/" + p + ": npm test 실패");
  if (hidden) errs.push("[fsd/IMPORT] projects/" + p + "/src/a.ts:1 — 앞 30건에 밀려 시험 실패 줄은 잘렸다");
  console.log("ℹ [tsc-test/RESULT] projects/" + p + " " + (fail || hidden ? "fail" : "pass"));
}
if (errs.length) { console.error(errs.join("\\n")); process.exit(2); }
console.log("게이트 통과");
`;
    kitBase(box, { gs: GS, rg: null });
    writeFileSync(join(box, "gates", "run-gates.mjs"), FAKE);
    put(box, "ACTIVE", "a\n");
    for (const p of ["a", "b"]) { put(box, `projects/${p}/src/a.ts`, "export const a = 1;\n"); put(box, `projects/${p}/workspace/PROGRESS.md`, "# 진행\n"); }
    git(box, "init", "-q"); commitAll(box, "init");
    const step = (label, env) => { const before = readCounter(counter); const r = hook(box, env); const ran = set(ranSince(counter, before)); console.log(`    [${label}] 시험이 돈 프로젝트: ${ran || "없음"} (훅 exit ${r.status})`); if (r.status !== 0 && r.status !== 2) console.log((r.stdout ?? "") + (r.stderr ?? "")); return ran; };

    ok(step("G1") === "ab", "G1 첫 실행은 a·b 둘 다 돈다");
    put(box, "projects/a/src/a.ts", "export const a = 2;\n");
    const g2 = step("G2");
    if (!ok(g2 === "a", "G2 a 의 소스만 고치면 a 만 돈다", `돈 프로젝트: ${g2 || "없음"} — 프로젝트별 재사용이 없다(패치 전 훅)`)) {
      console.log("    프로젝트별 재사용이 없어 G3~G13 은 건너뛴다.");
    } else {
      ok(step("G3") === "", "G3 아무것도 안 바뀌면 하나도 안 돈다");
      put(box, "projects/b/workspace/PROGRESS.md", "# 진행\n- 한 줄\n");
      ok(step("G4") === "", "G4 과정 기록(workspace/)만 바뀌면 하나도 안 돈다");
      put(box, "scripts/new-tool.mjs", "export {};\n");
      ok(step("G5") === "ab", "G5 공용 파일(scripts/)이 새로 생기면 둘 다 돈다");
      put(box, "README.md", "공용 파일 — 고침\n"); commitAll(box, "shared");
      ok(step("G6") === "ab", "G6 공용 파일을 고쳐 커밋하면 둘 다 돈다");
      put(box, "projects/a/src/a.ts", "export const a = 3;\n"); commitAll(box, "a");
      ok(step("G7") === "a", "G7 a 만 고쳐 커밋하면 a 만 돈다");
      put(box, "projects/b/fail.txt", "1");
      const g8a = step("G8a"); const g8b = step("G8b");
      ok(g8a === "b" && g8b === "b", "G8 실패한 b 는 그대로여도 다시 돈다, a 는 안 돈다", `첫 ${g8a || "없음"} · 다시 ${g8b || "없음"}`);
      rmSync(join(box, "projects/b/fail.txt")); step("G8c");
      put(box, "projects/b/fail-hidden.txt", "1");
      const g9a = step("G9a"); const g9b = step("G9b");
      ok(g9a === "b" && g9b === "b", "G9 실패 줄이 잘려 결과 줄만 fail 이어도 b 는 다시 돈다", `첫 ${g9a || "없음"} · 다시 ${g9b || "없음"}`);
      // 실패 원인만 지우면 레포 전체가 G8c 때와 같아져 1단 재사용이 걸리고, b 는 「직전 실패」 기록 없이 남는다
      // (다음에 레포가 바뀌면 b 가 한 번 더 돈다 — 안전한 쪽). G10 을 c 만으로 보려고 b 를 고쳐 실제로 다시 통과시킨다.
      rmSync(join(box, "projects/b/fail-hidden.txt"));
      put(box, "projects/b/src/a.ts", "export const a = 9;\n");
      ok(step("G9c") === "b", "G9c 실패를 고친 b 가 다시 돌아 통과한다");
      put(box, "projects/c/src/a.ts", "export const c = 1;\n");
      ok(step("G10") === "c", "G10 새 프로젝트 c 는 c 만 돈다");
      const pc = join(box, ".git", "graph-stop-project-cache.json");
      const rec = JSON.parse(readFileSync(pc, "utf-8"));
      for (const k of Object.keys(rec.projects)) rec.projects[k].at -= 3 * 60 * 60 * 1000;
      writeFileSync(pc, JSON.stringify(rec));
      put(box, "projects/c/src/b.ts", "export const d = 1;\n");   // 1단 재사용을 피하려고 c 를 바꾼다 — a·b 는 기록이 낡아서 돌아야 한다
      ok(step("G11") === "abc", "G11 기록이 2시간 지나면 전부 돈다");
      ok(step("G12", { GRAPH_STOP_FULL: "1" }) === "abc", "G12 GRAPH_STOP_FULL=1 이면 전부 돈다");
      put(box, "projects/a/src/new-untracked.ts", "export const n = 1;\n");
      ok(step("G13") === "a", "G13 a 에 추적 안 하는 새 파일이 생기면 a 만 돈다");
    }
    rmSync(counter, { force: true });
  }

  // ═══ R · D · C 공통: 진짜 게이트가 도는 프로젝트(가짜 tsc + 표시를 남기는 시험) ═══
  const realProject = (box, name, counter) => {
    put(box, `projects/${name}/src/shared/x.ts`, "export const x = 1;\n");
    put(box, `projects/${name}/tsconfig.json`, "{}\n");
    put(box, `projects/${name}/node_modules/.bin/tsc.cmd`, "@echo off\r\nexit /b 0\r\n");
    put(box, `projects/${name}/node_modules/.bin/tsc`, "#!/bin/sh\nexit 0\n");
    put(box, `projects/${name}/package.json`, JSON.stringify({ name, version: "1.0.0", private: true, scripts: { test: "node mark.mjs" } }));
    put(box, `projects/${name}/mark.mjs`, `import { appendFileSync, existsSync } from "node:fs";\nappendFileSync(${JSON.stringify(counter)}, ${JSON.stringify(name.slice(-1))});\nif (existsSync("fail.txt")) { console.error("시험 실패"); process.exit(1); }\n`);
    put(box, `projects/${name}/.gitignore`, "node_modules/\n");
  };

  // ═══ R ═══
  {
    console.log("\nR — 진짜 게이트가 빼 달라는 프로젝트를 빼는가");
    const box = newBox("r");
    const counter = join(box + "-count.txt");
    cpSync(join(KIT, "gates"), join(box, "gates"), { recursive: true });
    cpSync(RG, join(box, "gates", "run-gates.mjs"));
    realProject(box, "p1", counter); realProject(box, "p2", counter);
    const gate = (args) => { const before = readCounter(counter); const r = spawnSync("node", [join(box, "gates", "run-gates.mjs"), ...args], { cwd: box, encoding: "utf-8" }); return { ran: set(ranSince(counter, before)), out: (r.stdout ?? "") + "\n" + (r.stderr ?? "") }; };
    const r1 = gate([]);
    ok(r1.ran === "12" && /RESULT\] projects\/p1 pass/.test(r1.out) && /RESULT\] projects\/p2 pass/.test(r1.out), "R1 옵션 없이 부르면 두 프로젝트 시험이 다 돌고 결과 줄이 둘 나온다", `돈 것: ${r1.ran || "없음"} · 결과 줄 ${(r1.out.match(/tsc-test\/RESULT/g) ?? []).length}개`);
    const r2 = gate(["--tsc-test-skip=p1"]);
    ok(r2.ran === "2", "R2 --tsc-test-skip=p1 이면 p2 만 돈다", `돈 것: ${r2.ran || "없음"} — 게이트가 이 옵션을 모른다(패치 전 게이트)`);
    for (let i = 0; i < 35; i++) put(box, `projects/p1/src/shared/e${i}.ts`, `export const v${i} = eval("1");\n`);
    put(box, "projects/p2/fail.txt", "1");
    const r3 = gate([]);
    const truncated = !/\[test\/FAIL\] projects[\\/]p2/.test(r3.out);
    ok(/RESULT\] projects\/p2 fail/.test(r3.out), `R3 실패가 30건을 넘어 p2 실패 줄이 ${truncated ? "잘려도" : "(이번엔 안 잘렸지만)"} 결과 줄은 fail 이다`, "결과 줄이 없다(패치 전 게이트)");
    rmSync(counter, { force: true });
  }

  // ═══ D ═══
  {
    console.log("\nD — docs 경계 검사가 시안 폴더를 빼는가");
    const box = newBox("d");
    cpSync(join(KIT, "gates"), join(box, "gates"), { recursive: true });
    cpSync(RG, join(box, "gates", "run-gates.mjs"));
    put(box, "projects/p1/src/shared/x.ts", "export const x = 1;\n");
    put(box, "projects/p1/docs/design/mockups/m-20261204/notes.md", "이 판정은 gates/run-gates.mjs 가 한다.\n");
    const q = () => { const r = spawnSync("node", [join(box, "gates", "run-gates.mjs"), "--quick"], { cwd: box, encoding: "utf-8" }); return (r.stdout ?? "") + (r.stderr ?? ""); };
    ok(!/HARNESS_REF\] projects[\\/]p1[\\/]docs[\\/]design[\\/]mockups/.test(q()), "D1 시안 폴더 안의 하네스 이름은 신고하지 않는다", "시안 폴더를 아직 훑는다(패치 전 게이트)");
    put(box, "projects/p1/docs/notes.md", "이 판정은 gates/run-gates.mjs 가 한다.\n");
    ok(/HARNESS_REF\] projects[\\/]p1[\\/]docs[\\/]notes\.md/.test(q()), "D2 docs 바로 아래에 심은 하네스 이름은 신고한다(검사가 계속 돈다)", "검사가 아예 안 돈다");
  }

  // ═══ C ═══
  {
    console.log("\nC — 진짜 훅 + 진짜 게이트");
    const box = newBox("c");
    const counter = join(box + "-count.txt");
    kitBase(box, { gs: GS, rg: RG });
    put(box, "ACTIVE", "p1\n");
    realProject(box, "p1", counter); realProject(box, "p2", counter);
    put(box, "projects/p1/workspace/.keep", "");
    git(box, "init", "-q"); commitAll(box, "init");
    const step = (label) => { const before = readCounter(counter); const r = hook(box); const ran = set(ranSince(counter, before)); console.log(`    [${label}] 시험이 돈 프로젝트: ${ran ? ran.split("").map((d) => "p" + d).join(",") : "없음"} (훅 exit ${r.status})`); if (r.status !== 0 && r.status !== 2) console.log(((r.stdout ?? "") + (r.stderr ?? "")).slice(-1500)); return ran; };
    ok(step("C1") === "12", "C1 첫 실행은 둘 다 돈다");
    put(box, "projects/p1/src/shared/x.ts", "export const x = 2;\n");
    const c2 = step("C2");
    ok(c2.includes("1"), "C2-안전 p1 만 고치면 p1 은 반드시 돈다");
    ok(c2 === "1", "C2-속도 p2 는 건너뛴다", `돈 것: ${c2} — 프로젝트별 재사용이 없다(두 파일 중 하나라도 패치 전)`);
    put(box, "projects/p2/fail.txt", "1");
    const c3a = step("C3a"); const c3b = step("C3b");
    ok(c3a.includes("2") && c3b.includes("2"), "C3-안전 실패한 p2 는 그대로여도 다시 돈다", `첫 ${c3a} · 다시 ${c3b}`);
    rmSync(counter, { force: true });
  }

  console.log(failed ? `\n실패 ${failed}건` : "\n전부 통과");
  process.exitCode = failed ? 1 : 0;
} finally {
  for (const b of boxes) rmSync(b, { recursive: true, force: true });
}
