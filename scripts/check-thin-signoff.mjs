#!/usr/bin/env node
// @check-role: standing
// 위반 심기: --self-test 가 임시 레포에 허용 목록 밖 파일·개인정보 화면·새 줄의 위험 코드를 심어 거부되는지 본다.
//
// check-thin-signoff.mjs — 「캡처 확인」 사인오프(reviewers: [capture-check])가 보안 리뷰어 없이 통과해도 되는지 본다.
// 2026-12-07 사용자 결정 카드 fankkuk-20261207-1-d4(조건 1~6)·d5(개인정보 화면은 두 방식 모두).
//
// 무엇을 보나: review.md 의 basis_commit(마지막 정식 사인오프 커밋) 이후 projects/<p>/src 에서 바뀐 파일
// (커밋된 것 + 커밋 안 된 것 + 새 파일)이 **전부** 아래를 만족해야 통과한다. 하나라도 어기면 보안 리뷰어가 필요하다.
//   1. 확장자가 .tsx 또는 .css
//   2. src/app/api/ 아래가 아니다
//   3. "use server" 가 없고 서버 전용 모듈(SERVER_IMPORT)을 가져오지 않는다
//   4. 위험 표면 게이트가 어느 표면으로도 잡지 않는다 — 패턴은 gates/run-gates.mjs 의 RISK_SURFACES 를 그대로 읽는다
//   5. 개인정보(주소·실명·전화번호·송장번호) 화면이 아니다 — (가) 그 필드를 쓰는 .ts 모듈에 import 로 닿거나
//      (나) 화면 파일 안에 필드 이름이 직접 나오면 개인정보 화면이다
//   6. basis_commit 이후 **새로 들어간 줄**에 위험 코드(RISKY_CODE)가 없다
// 그리고 basis_commit 자체가 정식 사인오프여야 한다 — 그 커밋의 review.md 가 status: passed 이고 reviewers 에
// security-reviewer 가 있어야 한다. 아니면 캡처 확인을 이어 붙여 보안 리뷰를 영영 건너뛸 수 있다.
//
// 사용:
//   node scripts/check-thin-signoff.mjs --project <p> --basis-commit <sha>
//   node scripts/check-thin-signoff.mjs --self-test
// 종료 코드: 0 통과 · 1 판정 실패(표지 줄 [thin-signoff/FAIL]) · 2 사용법 오류
// 부르는 곳: gates/graph-stop.mjs 의 사인오프 판정(패치 docs/references/pending-patches/2026-12-07-thin-signoff.patch).
// 그쪽은 이 스크립트가 없거나 돌지 못하면 지금처럼 보안 리뷰어를 요구한다(막는 쪽으로 틀린다).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildGraph } from "./check-row-vs-diff.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// ── 목록 — 더할 것이 있으면 여기 한 곳에만 더한다 ─────────────────────────────

/** 6. 새로 들어간 줄에 있으면 보안 리뷰어가 필요한 코드. [이름, 정규식]. */
export const RISKY_CODE = [
  ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
  ["fetch(", /\bfetch\s*\(/],
  ["환경 변수 읽기", new RegExp(`\\b${["process", "env"].join("\\.")}\\b`)],
  ["<script", /<script\b/i],
  ["<iframe", /<iframe\b/i],
  // 2026-12-07 사용자 승인으로 더한 다섯 묶음
  ["eval(", /\beval\s*\(/],
  ["new Function(", /\bnew\s+Function\s*\(/],
  ["innerHTML", /\binnerHTML\b/],
  ["outerHTML", /\bouterHTML\b/],
  ["insertAdjacentHTML", /\binsertAdjacentHTML\b/],
  ["localStorage", /\blocalStorage\b/],
  ["sessionStorage", /\bsessionStorage\b/],
  ["window.open(", /\bwindow\.open\s*\(/],
  ["postMessage(", /\bpostMessage\s*\(/],
  ["javascript:", /javascript:/i],
];

/** 5. 개인정보 필드 이름 — 주소·실명·전화번호·송장번호. */
export const PII_FIELD =
  /\b(zipCode|zonecode|postcode|address1|address2|roadAddress|recipientName|realName|real_name|phone|phoneNumber|recipientPhone|trackingNumber|trackingNo|tracking_no|waybill\w*)\b/;

/** 3. 서버 전용 모듈. */
const SERVER_IMPORT =
  /from\s+["'](server-only|next\/headers|@\/shared\/api\/supabase\/(server|admin|detached|session-cookies)[^"']*)["']/;

const THIN_MARK = "capture-check";

// ── 위험 표면 패턴: run-gates.mjs 에서 그대로 읽는다(사본을 두면 갈라진다) ─────────────

export function loadRiskSurfaces(root = ROOT) {
  const src = readFileSync(join(root, "gates", "run-gates.mjs"), "utf-8");
  const a = src.indexOf("const RISK_SURFACES = {");
  const b = src.indexOf("const SURFACE_KEYS");
  if (a < 0 || b < 0) throw new Error("run-gates.mjs 에서 RISK_SURFACES 를 못 찾았다");
  const lit = src.slice(a + "const RISK_SURFACES = ".length, b).trim().replace(/;$/, "");
  return Function(`return (${lit});`)();
}

const stripLineComment = (l) => l.replace(/(^|[^:])\/\/.*$/, "$1");
function riskSurfacesIn(text, surfaces) {
  const hit = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const t = stripLineComment(raw);
    if (!t.trim() || /^\s*\*/.test(t)) continue;
    for (const [s, def] of Object.entries(surfaces)) {
      if (hit.has(s)) continue;
      if (def.rules.some(({ re, not }) => re.test(t) && !(not && not.test(t)))) hit.add(s);
    }
  }
  return [...hit];
}

// ── git ─────────────────────────────────────────────────────────────────────

const git = (root, args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const gitOk = (root, args) => {
  try {
    git(root, args);
    return true;
  } catch {
    return false;
  }
};

function fmField(text, key) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return null;
  const m = fm[1].match(new RegExp(`^${key}:\\s*(.*)$`, "m"));
  return m ? m[1].trim() : null;
}

/** 이 프로젝트 src 에서 basis 이후 바뀐 파일(프로젝트 기준 경로)과 상태. */
function changedSince(root, project, basis) {
  const prefix = `projects/${project}/`;
  const out = new Map();
  for (const l of git(root, ["diff", "--name-status", "--no-renames", basis, "--", `${prefix}src`]).split("\n").filter(Boolean)) {
    const [st, path] = l.split("\t");
    out.set(path.slice(prefix.length), st);
  }
  for (const path of git(root, ["ls-files", "--others", "--exclude-standard", "--", `${prefix}src`]).split("\n").filter(Boolean))
    out.set(path.slice(prefix.length), "A");
  return out;
}

/** basis 이후 이 파일에 새로 들어간 줄. 새 파일이면 전부. */
function addedLines(root, project, basis, rel, status) {
  const abs = join(root, "projects", project, rel);
  if (status === "A" && !gitOk(root, ["cat-file", "-e", `${basis}:projects/${project}/${rel}`]))
    return existsSync(abs) ? readFileSync(abs, "utf-8").split(/\r?\n/) : [];
  return git(root, ["diff", "-U0", basis, "--", `projects/${project}/${rel}`])
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1));
}

// ── 판정 ────────────────────────────────────────────────────────────────────

export function judge({ root = ROOT, project, basisCommit }) {
  const problems = [];
  const projDir = join(root, "projects", project);
  if (!basisCommit) return { problems: ["basis_commit 이 없다 — 마지막 정식 사인오프 커밋을 적어야 한다"], files: 0 };
  if (!gitOk(root, ["cat-file", "-e", `${basisCommit}^{commit}`])) return { problems: [`basis_commit ${basisCommit} 커밋이 없다`], files: 0 };
  if (!gitOk(root, ["merge-base", "--is-ancestor", basisCommit, "HEAD"]))
    return { problems: [`basis_commit ${basisCommit} 가 지금 HEAD 의 조상이 아니다`], files: 0 };

  // basis_commit 이 정식 사인오프인가
  let prev = "";
  try {
    prev = git(root, ["show", `${basisCommit}:projects/${project}/workspace/review.md`]);
  } catch {
    /* 없음 */
  }
  const prevStatus = fmField(prev, "status");
  const prevReviewers = fmField(prev, "reviewers") ?? "";
  if (prevStatus !== "passed" || !/\bsecurity-reviewer\b/.test(prevReviewers))
    problems.push(`basis_commit ${basisCommit.slice(0, 8)} 의 사인오프가 정식이 아니다(status: ${prevStatus ?? "없음"}, reviewers: ${prevReviewers || "없음"}) — security-reviewer 가 있는 사인오프 커밋이어야 한다`);

  const changed = changedSince(root, project, basisCommit);
  if (changed.size === 0) return { problems, files: 0 };
  const surfaces = loadRiskSurfaces(root);
  const graph = buildGraph(projDir);
  const read = (rel) => (existsSync(join(projDir, rel)) ? readFileSync(join(projDir, rel), "utf-8") : "");
  const piiModuleCache = new Map();
  const isPiiModule = (rel) => {
    if (!rel.endsWith(".ts")) return false;
    if (!piiModuleCache.has(rel)) piiModuleCache.set(rel, PII_FIELD.test(read(rel)));
    return piiModuleCache.get(rel);
  };

  for (const [rel, status] of [...changed].sort()) {
    const why = [];
    if (!/\.(tsx|css)$/.test(rel)) why.push("화면 파일(.tsx·.css)이 아니다");
    if (rel.startsWith("src/app/api/")) why.push("API 경로 안");
    const text = read(rel);
    if (status !== "D") {
      if (/^\s*["']use server["']/m.test(text)) why.push("서버 동작(use server)");
      if (SERVER_IMPORT.test(text)) why.push("서버 전용 모듈·쿠키·DB 연결을 가져온다");
      const rs = riskSurfacesIn(text, surfaces);
      if (rs.length) why.push(`위험 표면 게이트가 잡는다(${rs.join("·")})`);
      if (rel.endsWith(".tsx") && PII_FIELD.test(text)) why.push("개인정보 필드 이름이 화면 안에 있다");
      else if (/\.(tsx|css)$/.test(rel)) {
        const via = graph.reaches(rel, isPiiModule);
        if (via) why.push(`개인정보 모듈에 닿는다(${via})`);
      }
      const added = addedLines(root, project, basisCommit, rel, status);
      const risky = RISKY_CODE.filter(([, re]) => added.some((l) => re.test(stripLineComment(l)))).map(([n]) => n);
      if (risky.length) why.push(`새로 들어간 줄에 위험 코드: ${risky.join(", ")}`);
    }
    if (why.length) problems.push(`${rel} — ${why.join(" · ")}`);
  }
  return { problems, files: changed.size };
}

// ── 자체 시험 ────────────────────────────────────────────────────────────────

export function selfTest() {
  const results = [];
  const dir = mkdtempSync(join(tmpdir(), "thin-signoff-"));
  const P = "projects/p";
  const put = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const g = (...a) => git(dir, a);
  const commit = (msg) => {
    g("add", "-A");
    g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", msg);
    return g("rev-parse", "HEAD").trim();
  };
  try {
    // 위험 표면 패턴은 진짜 run-gates.mjs 의 것을 시험 레포에 그대로 둔다
    put("gates/run-gates.mjs", readFileSync(join(ROOT, "gates", "run-gates.mjs"), "utf-8"));
    put(`${P}/src/widgets/card/card.tsx`, "export const Card = () => 1;\n");
    put(`${P}/src/widgets/card/card.module.css`, ".c { color: red; }\n");
    put(`${P}/src/app/a/page.tsx`, 'import { Card } from "@/widgets/card/card";\nexport default () => Card;\n');
    put(`${P}/src/entities/address/model/addr.ts`, "export type Addr = { zipCode: string; address1: string };\nexport const label = 'x';\n");
    put(`${P}/src/widgets/addr/addr-view.tsx`, 'import { label } from "@/entities/address/model/addr";\nexport const V = () => label;\n');
    put(`${P}/src/widgets/admin/phone-cell.tsx`, "export const PhoneCell = (p: { phone: string }) => p.phone;\n");
    put(`${P}/src/shared/lib/util.ts`, "export const n = 1;\n");
    put(`${P}/src/widgets/old/legacy.tsx`, "export const L = () => { const s = localStorage; return s; };\n");
    put(`${P}/workspace/review.md`, "---\nproject: p\nstatus: passed\nbasis: aaa\nreviewers: [security-reviewer, ui-reviewer]\n---\n");
    g("init", "-q");
    const full = commit("정식 사인오프");
    put(`${P}/workspace/review.md`, "---\nproject: p\nstatus: passed\nbasis: bbb\nreviewers: [capture-check]\n---\n");
    const thinBase = commit("캡처 확인 사인오프");

    const reset = () => {
      g("reset", "-q", "--hard", thinBase);
      g("clean", "-qfd");
    };
    const touch = (rel, extra = "// 수정\n") => writeFileSync(join(dir, P, rel), readFileSync(join(dir, P, rel), "utf-8") + extra);
    const scenario = (name, { edit, basis = full, expectFail, expectText, commitIt }) => {
      reset();
      edit();
      if (commitIt) commit("변경");
      const r = judge({ root: dir, project: "p", basisCommit: basis });
      const failed = r.problems.length > 0;
      const textOk = !expectText || r.problems.some((p) => p.includes(expectText));
      results.push({ name, ok: failed === expectFail && textOk, detail: r.problems.join(" / ") || "문제 없음" });
    };

    scenario("화면 tsx·css 만 바뀜 → 통과", { edit: () => { touch("src/widgets/card/card.tsx"); touch("src/widgets/card/card.module.css", "/* x */\n"); }, expectFail: false });
    scenario("커밋된 변경도 같은 판정 → 통과", { edit: () => touch("src/widgets/card/card.tsx"), commitIt: true, expectFail: false });
    scenario("허용 목록 밖 파일(.ts) 하나가 섞임 → 실패", { edit: () => { touch("src/widgets/card/card.tsx"); touch("src/shared/lib/util.ts"); }, expectFail: true, expectText: "화면 파일(.tsx·.css)이 아니다" });
    scenario("API 경로의 tsx → 실패", { edit: () => put(`${P}/src/app/api/x/view.tsx`, "export const X = 1;\n"), expectFail: true, expectText: "API 경로" });
    scenario("use server 가 있는 tsx → 실패", { edit: () => touch("src/widgets/card/card.tsx", '"use server";\n'), expectFail: true, expectText: "use server" });
    scenario("서버 전용 모듈을 가져오는 tsx → 실패", { edit: () => touch("src/widgets/card/card.tsx", 'import { cookies } from "next/headers";\n'), expectFail: true, expectText: "서버 전용" });
    scenario("위험 표면 게이트가 잡는 tsx(결제 낱말) → 실패", { edit: () => touch("src/widgets/card/card.tsx", "export const checkout = 1;\n"), expectFail: true, expectText: "위험 표면" });
    scenario("개인정보 모듈에 닿는 화면 하나가 섞임 → 실패", { edit: () => { touch("src/widgets/card/card.tsx"); touch("src/widgets/addr/addr-view.tsx"); }, expectFail: true, expectText: "개인정보 모듈" });
    scenario("개인정보 필드를 props 로 그리는 화면 → 실패", { edit: () => touch("src/widgets/admin/phone-cell.tsx"), expectFail: true, expectText: "개인정보 필드" });
    scenario("바뀐 줄에 fetch( → 실패", { edit: () => touch("src/widgets/card/card.tsx", "const r = fetch('/x');\n"), expectFail: true, expectText: "fetch(" });
    scenario("바뀐 줄에 dangerouslySetInnerHTML → 실패", { edit: () => touch("src/widgets/card/card.tsx", "const p = { dangerouslySetInnerHTML: { __html: s } };\n"), expectFail: true, expectText: "dangerouslySetInnerHTML" });
    scenario("바뀐 줄에 환경 변수 읽기 → 실패", { edit: () => touch("src/widgets/card/card.tsx", `const k = ${["process", "env"].join(".")}.X;\n`), expectFail: true, expectText: "환경 변수" });
    scenario("바뀐 줄에 <iframe → 실패", { edit: () => touch("src/widgets/card/card.tsx", "const f = <iframe src='x' />;\n"), expectFail: true, expectText: "<iframe" });
    scenario("새 파일 전체가 새 줄 — localStorage → 실패", { edit: () => put(`${P}/src/widgets/n/new.tsx`, "export const N = () => localStorage.getItem('k');\n"), expectFail: true, expectText: "localStorage" });
    scenario("위험 코드가 원래 있던 파일의 다른 줄만 바뀜 → 통과", { edit: () => touch("src/widgets/old/legacy.tsx"), expectFail: false });
    scenario("주석 안의 위험 코드 → 통과", { edit: () => touch("src/widgets/card/card.tsx", "// fetch( 는 쓰지 않는다\n"), expectFail: false });
    scenario("basis_commit 이 정식 사인오프가 아님(캡처 확인끼리 이어 붙임) → 실패", { edit: () => touch("src/widgets/card/card.tsx"), basis: thinBase, expectFail: true, expectText: "정식이 아니다" });
    scenario("basis_commit 이 없는 커밋 → 실패", { edit: () => {}, basis: "0123456789abcdef0123456789abcdef01234567", expectFail: true, expectText: "커밋이 없다" });
    scenario("basis_commit 비어 있음 → 실패", { edit: () => {}, basis: "", expectFail: true, expectText: "basis_commit 이 없다" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

// ── 실행 ────────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const argValue = (k) => {
    const i = process.argv.indexOf(`--${k}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const t0 = performance.now();
  if (process.argv.includes("--self-test")) {
    const results = selfTest();
    for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}${r.ok ? "" : ` (${r.detail})`}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
    console.log(`걸린 시간 ${Math.round(performance.now() - t0)}ms`);
    process.exit(failed === 0 ? 0 : 1);
  }
  const project = argValue("project");
  if (!project || !existsSync(join(ROOT, "projects", project))) {
    console.error("사용: node scripts/check-thin-signoff.mjs --project <p> --basis-commit <sha> | --self-test");
    process.exit(2);
  }
  const { problems, files } = judge({ project, basisCommit: argValue("basis-commit") ?? "" });
  console.log(`basis_commit 이후 바뀐 src 파일 ${files}개`);
  for (const p of problems) console.log(`✗ ${p}`);
  console.log(problems.length === 0 ? `캡처 확인 사인오프 가능 — 보안 리뷰어 없이 통과` : `[thin-signoff/FAIL] 보안 리뷰어가 필요하다 ${problems.length}건`);
  console.log(`걸린 시간 ${Math.round(performance.now() - t0)}ms`);
  process.exit(problems.length === 0 ? 0 : 1);
}
