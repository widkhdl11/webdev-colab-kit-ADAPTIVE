#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: 보호 파일 패치(gates/graph-stop.mjs 캡처 확인 사인오프)를 붙이기 전후에 사람이 판정할 때 쓴다 — 붙인 뒤에는 사인오프 판정마다 그 코드가 실제로 돈다
//
// check-graph-stop-thin.mjs — graph-stop.mjs 의 사인오프 판정에 「캡처 확인」 경로가 붙었는지, 붙은 코드가 맞게
// 동작하는지 본다. 패치 docs/references/pending-patches/2026-12-07-thin-signoff.md 의 판정용.
//
// graph-stop 전체를 돌리지 않는다. **지금 붙어 있는 graph-stop.mjs 에서 thinSignoff 함수의 글자를 그대로 떼어**
// 임시 폴더에서 가짜 판정 스크립트와 맞물려 돌린다. 판정 스크립트 자체(조건 1~6)는
// `node scripts/check-thin-signoff.mjs --self-test` 가 따로 본다.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const expect = (name, ok, detail = "") => results.push({ name, ok, detail });

const src = readFileSync(join(ROOT, "gates", "graph-stop.mjs"), "utf-8").replace(/\r\n/g, "\n");

// 함수 글자 떼기: 캐시 선언부터 thinSignoff 함수의 닫는 중괄호까지
function extract() {
  const start = src.indexOf("const thinSignoffCache");
  const fnAt = src.indexOf("function thinSignoff(");
  if (start < 0 || fnAt < 0) return null;
  const open = src.indexOf("{", fnAt);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  return null;
}
const fn = extract();
expect("S1 graph-stop.mjs 에 thinSignoff 함수가 있다", fn !== null);
const check = src.slice(src.indexOf("function signoffCheck("), src.indexOf("function signoffCheck(") + 3000);
expect(
  "S2 signoffCheck 가 security-reviewer 가 빠졌을 때 thinSignoff 를 부르고, 통과면 넘어간다",
  check.includes("const thin = thinSignoff(fm[1], reviewers, reviewer);") && check.includes("if (thin.ok) continue;"),
);

const dir = mkdtempSync(join(tmpdir(), "gs-thin-"));
try {
  const call = ({ fake, fm, reviewers, reviewer = "security-reviewer" }) => {
    rmSync(join(dir, "scripts"), { recursive: true, force: true });
    rmSync(join(dir, "called.txt"), { force: true });
    if (fake !== null) {
      mkdirSync(join(dir, "scripts"), { recursive: true });
      writeFileSync(
        join(dir, "scripts", "check-thin-signoff.mjs"),
        `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(join(dir, "called.txt"))}, process.argv.slice(2).join(" "));\n${fake}\n`,
      );
    }
    const harness = [
      'import { spawnSync } from "node:child_process";',
      'import { existsSync } from "node:fs";',
      'import { join } from "node:path";',
      `const ROOT = ${JSON.stringify(dir)};`,
      'const active = "p";',
      fn,
      `console.log(JSON.stringify(thinSignoff(${JSON.stringify(fm)}, ${JSON.stringify(reviewers)}, ${JSON.stringify(reviewer)})));`,
    ].join("\n");
    writeFileSync(join(dir, "harness.mjs"), harness);
    const r = spawnSync("node", [join(dir, "harness.mjs")], { encoding: "utf-8" });
    let out = null;
    try { out = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* 파싱 실패 */ }
    const called = existsSync(join(dir, "called.txt")) ? readFileSync(join(dir, "called.txt"), "utf-8") : null;
    return { out, called, err: r.stderr };
  };
  const FM = "status: passed\nbasis: abc\nreviewers: [capture-check]\nbasis_commit: 0123abcd";
  const thin = ["capture-check"];
  if (fn) {
    const t1 = call({ fake: "process.exit(0);", fm: FM, reviewers: thin });
    expect("S3 판정 스크립트가 통과하면 security-reviewer 없이 통과", t1.out?.ok === true, JSON.stringify(t1.out));
    expect("S4 basis_commit 을 판정 스크립트에 넘긴다", t1.called === "--project p --basis-commit 0123abcd", t1.called ?? "안 불림");
    const t2 = call({ fake: 'console.log("✗ src/lib/x.ts — 화면 파일(.tsx·.css)이 아니다\\n[thin-signoff/FAIL] 보안 리뷰어가 필요하다 1건"); process.exit(1);', fm: FM, reviewers: thin });
    expect("S5 허용 목록 밖 파일이 섞였다는 판정이면 거부하고 그 파일을 이유로 보인다", t2.out?.ok === false && (t2.out?.why ?? "").includes("src/lib/x.ts"), JSON.stringify(t2.out));
    const t3 = call({ fake: null, fm: FM, reviewers: thin });
    expect("S6 판정 스크립트가 없으면 거부(보안 리뷰어 요구 유지)", t3.out?.ok === false && (t3.out?.why ?? "").includes("없다"), JSON.stringify(t3.out));
    const t4 = call({ fake: 'throw new Error("죽음");', fm: FM, reviewers: thin });
    expect("S7 판정 스크립트가 예외로 죽으면 거부", t4.out?.ok === false && (t4.out?.why ?? "").includes("돌지 못했다"), JSON.stringify(t4.out));
    const t5 = call({ fake: "process.exit(0);", fm: FM, reviewers: ["ui-reviewer"] });
    expect("S8 reviewers 에 capture-check 가 없으면 판정 스크립트를 부르지 않고 거부", t5.out?.ok === false && t5.called === null, JSON.stringify(t5.out));
    const t6 = call({ fake: "process.exit(0);", fm: "status: passed\nreviewers: [capture-check]", reviewers: thin });
    expect("S9 basis_commit 이 없으면 거부", t6.out?.ok === false && (t6.out?.why ?? "").includes("basis_commit") && t6.called === null, JSON.stringify(t6.out));
    const t7 = call({ fake: "process.exit(0);", fm: FM, reviewers: thin, reviewer: "ux-reviewer" });
    expect("S10 security-reviewer 가 아닌 요구는 건너뛰지 않는다", t7.out?.ok === false && t7.called === null, JSON.stringify(t7.out));
  } else {
    for (let i = 3; i <= 10; i++) expect(`S${i} (함수 없음 — 돌릴 수 없다)`, false);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}${r.detail && !r.ok ? ` (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
process.exit(failed === 0 ? 0 : 1);
