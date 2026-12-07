#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: 보호 파일 패치(gates/graph-stop.mjs 행 대조 연결)를 붙이기 전후에 사람이 판정할 때 쓴다 — 붙인 뒤에는 턴 끝마다 그 블록이 실제로 돈다
//
// check-graph-stop-row-check.mjs — graph-stop.mjs 에 「적은 행과 고친 파일 대조」 블록이 붙었는지,
// 붙은 블록이 실제로 맞게 동작하는지 본다. 패치 docs/references/pending-patches/2026-12-07-graph-stop-row-check.md 의 판정용.
//
// graph-stop 전체를 돌리지 않는다(게이트 전체가 돌아 몇 분 걸린다). 대신 **진짜 graph-stop.mjs 에서 그 블록의
// 글자를 그대로 떼어** 임시 폴더에서 가짜 검사 스크립트와 맞물려 돌린다 — 패치 문서의 사본이 아니라
// 지금 붙어 있는 코드를 시험한다.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const expect = (name, ok, detail = "") => results.push({ name, ok, detail });

const src = readFileSync(join(ROOT, "gates", "graph-stop.mjs"), "utf-8").replace(/\r\n/g, "\n");
const start = src.indexOf("// ── 적은 행과 고친 파일 대조");
const blockStart = start < 0 ? -1 : src.indexOf("\n{", start);
let block = null;
if (blockStart >= 0) {
  // 블록 끝: 여는 중괄호와 짝이 맞는 닫는 중괄호
  let depth = 0;
  for (let i = blockStart + 1; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) {
      block = src.slice(blockStart + 1, i + 1);
      break;
    }
  }
}
expect("G1 graph-stop.mjs 에 행 대조 블록이 있다", block !== null);
expect("G2 블록이 scripts/check-row-vs-diff.mjs 를 활성 프로젝트로 부른다", block !== null && block.includes('"check-row-vs-diff.mjs"') && block.includes('"--project", active'));

const dir = mkdtempSync(join(tmpdir(), "gs-row-"));
try {
  const run = (fake) => {
    rmSync(join(dir, "scripts"), { recursive: true, force: true });
    if (fake !== null) {
      mkdirSync(join(dir, "scripts"), { recursive: true });
      writeFileSync(join(dir, "scripts", "check-row-vs-diff.mjs"), fake);
    }
    const harness = [
      'import { spawnSync } from "node:child_process";',
      'import { existsSync, mkdirSync, writeFileSync } from "node:fs";',
      'import { join } from "node:path";',
      `const ROOT = ${JSON.stringify(dir)};`,
      'const active = "p";',
      `const projDir = ${JSON.stringify(join(dir, "projects", "p"))};`,
      block,
      'console.log("블록 통과");',
    ].join("\n");
    writeFileSync(join(dir, "harness.mjs"), harness);
    return spawnSync("node", [join(dir, "harness.mjs")], { encoding: "utf-8" });
  };
  if (block) {
    const fail = run('console.log("[row-vs-diff/FAIL] 가짜 판정: 얇은 수정인데 공용 파일"); process.exit(1);');
    expect("G3 검사가 실패(exit 1)하면 턴을 막는다(exit 2)", fail.status === 2 && fail.stderr.includes("가짜 판정"), `exit ${fail.status}`);
    const pass = run("process.exit(0);");
    expect("G4 검사가 통과하면 막지 않는다", pass.status === 0 && pass.stdout.includes("블록 통과"), `exit ${pass.status}`);
    // 건너뛸 때: 막지 않되(exit 2 아님) 화면에 뜨게 exit 1, 그리고 기록 파일에 한 줄.
    // Stop 훅이 exit 0 이면 stderr 가 아무에게도 안 보인다(Claude Code 훅 문서) — 그래서 0 이 아니라 1 을 본다.
    const skipLog = join(dir, "projects", "p", "report", "row-check-skips.jsonl");
    const logLines = () => { try { return readFileSync(skipLog, "utf-8").trim().split("\n").filter(Boolean); } catch { return []; } };
    rmSync(join(dir, "projects"), { recursive: true, force: true });
    const missing = run(null);
    const afterMissing = logLines();
    expect("G5 검사 스크립트가 없으면 막지 않고(exit 1) 화면용 경고를 낸다", missing.status === 1 && missing.stderr.includes("[row-vs-diff/SKIP]") && missing.stderr.includes("검사 스크립트가 없다"), `exit ${missing.status}`);
    expect("G6 그때 기록 파일에 한 줄 남는다", afterMissing.length === 1 && afterMissing[0].includes("검사 스크립트가 없다"), `${afterMissing.length}줄`);
    const crash = run('throw new Error("돌지 못함");');
    const afterCrash = logLines();
    expect("G7 검사가 예외로 죽으면(exit 1, 표지 없음) 막지 않고(exit 1) 경고를 낸다", crash.status === 1 && crash.stderr.includes("[row-vs-diff/SKIP]") && crash.stderr.includes("돌지 못했다"), `exit ${crash.status}`);
    expect("G8 그때도 기록 파일에 한 줄 더 남는다", afterCrash.length === 2 && afterCrash[1].includes("돌지 못했다"), `${afterCrash.length}줄`);
    const args = run('import { writeFileSync } from "node:fs"; writeFileSync(new URL("./args.txt", import.meta.url), process.argv.slice(2).join(" "));');
    let got = "";
    try { got = readFileSync(join(dir, "scripts", "args.txt"), "utf-8"); } catch { /* 없음 */ }
    expect("G9 활성 프로젝트 이름을 --project 로 넘긴다", args.status === 0 && got === "--project p", got);
  } else {
    for (const n of ["G3", "G4", "G5", "G6", "G7", "G8", "G9"]) expect(`${n} (블록 없음 — 돌릴 수 없다)`, false);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
process.exit(failed === 0 ? 0 : 1);
