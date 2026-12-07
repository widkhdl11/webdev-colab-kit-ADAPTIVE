#!/usr/bin/env node
// @check-role: standing
// 위반 심기: --self-test 가 임시 레포에 얇은 수정으로 적고 공용 컴포넌트·토큰·결제 화면·약관 파일을 고친 변경을 심어 잡히는지 본다.
//
// check-row-vs-diff.mjs — 작업을 시작할 때 적은 행(CLAUDE.md 「표면별 판단」 표)과 실제로 고친 파일을 대조한다.
//
// 왜 (2026-12-07): 작업 깊이는 모델이 선언 한 줄로만 정했고 기계가 보지 않았다. 「얇은 수정」이라고
// 적고 토큰·공용 컴포넌트·결제 화면·약관을 고쳐도 아무도 몰랐다. 반대로 작은 수정에 무거운 절차가
// 붙는 일도 선언 말고는 근거가 없었다. 그래서 적은 행을 파일로 남기고(report-note --row), 턴 끝에
// 바뀐 파일이 그 행의 범위 안인지 이 스크립트가 본다.
//
// 행 이름은 여기 적지 않는다 — check-rule-depth 의 readRowNames 로 CLAUDE.md 표에서 읽는다.
// 단 「얇은 수정」 한 행은 이 검사가 범위를 따지는 대상이라 이름을 상수로 둔다. 표에서 그 이름이
// 사라지면 검사를 조용히 건너뛰지 않고 실패한다.
//
// 고친 파일 = (기록의 head..HEAD 커밋 diff) ∪ (지금 git status 의 바뀐·미추적 파일) − 기록의 excluded,
//             그중 projects/<p>/ 안의 것(report/ 는 기록 자체라 뺀다).
//   기록이 없으면 기준점이 없어 git status 전체(다른 세션의 미커밋 파일 포함)가 잡힌다. 그래서 그때만
//   report/activity.jsonl(과 그날 activity-YYYY-MM-DD.jsonl)에서 이 세션이 오늘 Edit·Write·MultiEdit·
//   NotebookEdit 로 고친 target 만 「고친 파일」로 본다.
//   한계: Bash(sed·node 스크립트 등)로 고친 파일은 activity 에 편집으로 남지 않아 여기서 안 잡힌다.
// 규칙 A: 기록이 없는데 화면 파일(src/ 아래 .tsx·.css, 테스트 제외)이 바뀌었다 → 실패.
// 규칙 B: 기록 행이 「얇은 수정」인데 아래에 닿았다 → 실패.
//   (a) 토큰 파일 — `:root` 블록 안에 `--이름:` 정의가 있는 CSS
//   (b) 둘 이상 화면이 쓰는 파일 — import 를 거슬러 src/app/**/page.tsx 를 센다. layout.tsx 에 닿으면 둘 이상
//   (c) 결제·금액 화면 — 바뀐 화면 파일이 결제 모듈(src/entities/payment/, 경로 조각이 pay·payment(s)·checkout)
//       이거나 import 를 따라 거기 닿는다
//   (d) 약관·개인정보처리방침·메일·알림톡 — docs/copy/*.md frontmatter 의 `source:` 목록(파일 경로, 폴더는 끝에 /)
// 목록의 경로가 실제로 없으면 행과 상관없이 실패한다.
//
// 사용:
//   node scripts/check-row-vs-diff.mjs [--project <p>] [--session <id>]
//   node scripts/check-row-vs-diff.mjs --self-test
//   node scripts/check-row-vs-diff.mjs --day YYYY-MM-DD [--project <p>]   그날 기준을 옮긴 기록과 뺀 파일
//
// 참고: gates/run-gates.mjs 의 결제 식별자 패턴은 export 되지 않은 지역 상수라 재사용하지 않았다.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readRowNames } from "./check-rule-depth.mjs";
import { recordRow, sessionFileName, sessionIdFromEnv, statusFiles } from "./report-note.mjs";
import { frontmatterText } from "../gates/lib/frontmatter.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const THIN_ROW = "얇은 수정";
const SHARED_ROW = "토큰 값·공용 컴포넌트·공용 CSS 변경";

const SOURCE_EXT = /\.(tsx?|css)$/;
const TEST_FILE = /\.test\./;
const isScreenFile = (rel) => rel.startsWith("src/") && /\.(tsx|css)$/.test(rel) && !TEST_FILE.test(rel);
const isPage = (rel) => /^src\/app\/(.*\/)?page\.tsx$/.test(rel);
const isLayout = (rel) => /^src\/app\/(.*\/)?layout\.tsx$/.test(rel);
const PAY_TOKEN = /^(pay|payments?|checkout)$/;
const isPaymentModuleByPath = (rel) =>
  rel.startsWith("src/entities/payment/") || rel.split(/[/\-_.()[\]]+/).some((t) => PAY_TOKEN.test(t));

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
}

// ── import 그래프 ───────────────────────────────────────────────────────

function walk(dir, base, out) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name.startsWith(".")) continue;
    const abs = join(dir, ent.name);
    const rel = `${base}/${ent.name}`;
    if (ent.isDirectory()) walk(abs, rel, out);
    else if (SOURCE_EXT.test(ent.name) && !TEST_FILE.test(ent.name)) out.push(rel);
  }
  return out;
}

const IMPORT_RE = /(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const CSS_IMPORT_RE = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g;

/** 프로젝트 src 의 import 그래프. 키·값은 프로젝트 기준 경로(src/...). */
export function buildGraph(projDir) {
  const files = walk(join(projDir, "src"), "src", []);
  const set = new Set(files);
  // docs/copy 의 not_payment: 목록 — 결제 폴더에 있지만 결제 동작이 아닌 표시용 값(예: 차액 기한 일수).
  // 이 파일에만 닿는 화면은 결제 화면으로 보지 않는다(2026-12-07 사용자 지시).
  const notPayment = readCopySources(projDir, "not_payment").map((x) => x.path);
  const isPaymentModule = (rel) => isPaymentModuleByPath(rel) && !notPayment.some((p) => matchesSource(rel, p));
  const resolveSpec = (from, spec) => {
    let base;
    if (spec.startsWith("@/")) base = `src/${spec.slice(2)}`;
    else if (spec.startsWith(".")) base = posix.join(posix.dirname(from), spec);
    else return null;
    base = posix.normalize(base);
    for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (set.has(c)) return c;
    return null;
  };
  const imports = new Map();
  const importers = new Map();
  for (const f of files) {
    const txt = readFileSync(join(projDir, f), "utf-8");
    const re = f.endsWith(".css") ? CSS_IMPORT_RE : IMPORT_RE;
    for (const m of txt.matchAll(re)) {
      const r = resolveSpec(f, m[1] ?? m[2] ?? m[3]);
      if (!r || r === f) continue;
      if (!imports.has(f)) imports.set(f, new Set());
      imports.get(f).add(r);
      if (!importers.has(r)) importers.set(r, new Set());
      importers.get(r).add(f);
    }
  }
  const closure = (start, edges) => {
    const seen = new Set([start]);
    const q = [start];
    while (q.length) {
      const x = q.pop();
      for (const y of edges.get(x) ?? []) if (!seen.has(y)) { seen.add(y); q.push(y); }
    }
    return seen;
  };
  return {
    files,
    /** 이 파일을 (간접적으로) 쓰는 page.tsx 목록과 layout 에 닿는지. */
    screensOf(f) {
      const up = closure(f, importers);
      return { pages: [...up].filter(isPage), layout: [...up].some(isLayout) };
    },
    /** 이 파일이 (간접적으로) 쓰는 파일 중 조건에 맞는 것 하나(자기 자신 포함, 없으면 null). */
    reaches(f, pred) {
      for (const x of closure(f, imports)) if (pred(x)) return x;
      return null;
    },
    /** 이 파일이 (간접적으로) 쓰는 결제 모듈 하나(없으면 null). */
    paymentOf(f) {
      if (isPaymentModule(f)) return f;
      for (const x of closure(f, imports)) if (isPaymentModule(x)) return x;
      return null;
    },
  };
}

// ── 돈·법적 문구 목록 ───────────────────────────────────────────────────

/** frontmatter 의 source: 목록. 인라인 [a, b] 와 블록 `- a` 둘 다 받는다. 없으면 null. */
export function readSourceList(src, key = "source") {
  const fm = frontmatterText(src);
  if (fm === null) return null;
  const lines = fm.split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (i < 0) return null;
  const unq = (s) => s.trim().replace(/^['"]|['"]$/g, "").trim();
  const inline = lines[i].slice(key.length + 1).trim();
  if (inline.startsWith("[")) return inline.replace(/^\[|\]$/g, "").split(",").map(unq).filter(Boolean);
  if (inline) return [unq(inline)];
  const out = [];
  for (const l of lines.slice(i + 1)) {
    const m = l.match(/^\s*-\s*(.+)$/);
    if (!m) break;
    out.push(unq(m[1].replace(/\s+#.*$/, "")));
  }
  return out;
}

export function readCopySources(projDir, key = "source") {
  const dir = join(projDir, "docs", "copy");
  const out = [];
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".md")) continue;
    const list = readSourceList(readFileSync(join(dir, f), "utf-8"), key);
    for (const p of list ?? []) out.push({ doc: `docs/copy/${f}`, path: p });
  }
  return out;
}

const matchesSource = (rel, p) => (p.endsWith("/") ? rel.startsWith(p) : rel === p);

function definesTokens(abs) {
  if (!existsSync(abs)) return false;
  const css = readFileSync(abs, "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/:root[^{]*\{([^}]*)\}/g)) if (/--[\w-]+\s*:/.test(m[1])) return true;
  return false;
}

// ── 대조 ───────────────────────────────────────────────────────────────

export function readRecord(root, project, session) {
  const p = join(root, "projects", project, "report", "rows", sessionFileName(session));
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf-8"));
  } catch {
    return null;
  }
}

const EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

/** activity 기록에서 이 세션이 오늘(로컬 날짜) 편집 도구로 고친 파일(레포 기준 경로). */
export function sessionEditedFiles(root, project, session) {
  const dir = join(root, "projects", project, "report");
  const today = localDay(new Date().toISOString());
  const rootNorm = root.replace(/\\/g, "/").replace(/\/$/, "").toLowerCase();
  const out = new Set();
  for (const name of ["activity.jsonl", `activity-${today}.jsonl`]) {
    const p = join(dir, name);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf-8").split(/\r?\n/)) {
      if (!line) continue;
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      if (r.session_id !== session || !EDIT_TOOLS.has(r.tool) || typeof r.target !== "string") continue;
      if (!r.at || localDay(r.at) !== today) continue;
      let t = r.target.replace(/\\/g, "/");
      if (t.toLowerCase().startsWith(`${rootNorm}/`)) t = t.slice(rootNorm.length + 1);
      else if (/^([A-Za-z]:)?\//.test(t)) continue; // 레포 밖
      out.add(posix.normalize(t));
    }
  }
  return out;
}

/** 고친 파일(프로젝트 기준 경로)과 참고 줄. 기록이 없으면 이 세션이 편집 도구로 고친 파일만 본다. */
export function changedFiles(root, project, rec, session) {
  const notes = [];
  const all = rec ? new Set(statusFiles(root)) : sessionEditedFiles(root, project, session);
  if (rec?.head) {
    try {
      for (const f of git(root, ["diff", "--name-only", rec.head, "HEAD"]).split(/\r?\n/)) if (f) all.add(f);
    } catch {
      notes.push(`기록의 기준 커밋(${rec.head.slice(0, 8)})을 못 읽어 커밋된 변경은 보지 못했다`);
    }
  }
  for (const f of rec?.excluded ?? []) all.delete(f);
  const prefix = `projects/${project}/`;
  const files = [...all]
    .filter((f) => f.startsWith(prefix))
    .map((f) => f.slice(prefix.length))
    .filter((f) => !f.startsWith("report/"))
    .sort();
  return { files, notes };
}

export function run({ root = ROOT, project, session }) {
  const t0 = performance.now();
  const problems = [];
  const notes = [];
  const projDir = join(root, "projects", project);
  const rowNames = existsSync(join(root, "CLAUDE.md")) ? readRowNames(readFileSync(join(root, "CLAUDE.md"), "utf-8")) : [];
  if (!rowNames.includes(THIN_ROW)) problems.push(`CLAUDE.md 표에서 「${THIN_ROW}」 행을 못 찾았다 — 표가 바뀌었으면 이 검사도 고쳐야 한다`);

  const sources = readCopySources(projDir);
  for (const s of sources) {
    if (!existsSync(join(projDir, s.path))) problems.push(`목록 경로 없음: ${s.path} (${s.doc} 의 source)`);
  }
  for (const s of readCopySources(projDir, "not_payment")) {
    if (!existsSync(join(projDir, s.path))) problems.push(`목록 경로 없음: ${s.path} (${s.doc} 의 not_payment)`);
  }

  const rec = readRecord(root, project, session);
  const { files, notes: cn } = changedFiles(root, project, rec, session);
  notes.push(...cn);
  const screens = files.filter(isScreenFile);

  if (!rec) {
    notes.push(`행 기록 없음(세션 ${session}) · 고친 파일 ${files.length}개 · 화면 파일 ${screens.length}개`);
    if (screens.length > 0) problems.push(`행을 적지 않았다 — 화면 파일이 바뀌었다: ${screens.join(", ")} (node scripts/report-note.mjs --row "<행 이름>")`);
  } else {
    notes.push(`적은 행: ${rec.row} · 고친 파일 ${files.length}개 · 대조에서 뺀 파일 ${rec.excluded?.length ?? 0}개`);
    if (!rowNames.includes(rec.row)) problems.push(`기록한 행이 지금 표에 없다: ${rec.row}`);
    if (rec.row === THIN_ROW) {
      const graph = screens.length > 0 ? buildGraph(projDir) : null;
      for (const f of files) {
        if (f.endsWith(".css") && definesTokens(join(projDir, f))) problems.push(`얇은 수정 범위 밖 — 토큰 파일: ${f}`);
        if (graph && isScreenFile(f) && existsSync(join(projDir, f))) {
          const { pages, layout } = graph.screensOf(f);
          if (layout || isLayout(f) || pages.length >= 2) {
            const why = layout || isLayout(f) ? "layout 이 쓴다" : `화면 ${pages.length}개가 쓴다`;
            problems.push(`얇은 수정 범위 밖 — 둘 이상 화면이 쓰는 파일(${why}): ${f}`);
          }
          const pay = graph.paymentOf(f);
          if (pay) problems.push(`얇은 수정 범위 밖 — 결제·금액 화면: ${f}${pay === f ? "" : ` (→ ${pay})`}`);
        }
        const src = sources.find((s) => matchesSource(f, s.path));
        if (src) problems.push(`얇은 수정 범위 밖 — 약관·개인정보처리방침·메일·알림톡: ${f} (${src.doc})`);
      }
    }
  }
  return { problems, notes, ms: Math.round(performance.now() - t0) };
}

// ── 하루치 모아 보기 ──────────────────────────────────────────────────────

function localDay(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayReport(root, project, day) {
  return [...rowLogReport(root, project, day), ...skipReport(root, project, day)];
}

/** 턴 끝 연결부(graph-stop)가 검사를 건너뛴 기록 — 스크립트가 없거나 돌지 못한 턴. */
function skipReport(root, project, day) {
  const p = join(root, "projects", project, "report", "row-check-skips.jsonl");
  if (!existsSync(p)) return [`${day}: 행 대조를 건너뛴 턴 없음`];
  const rows = readFileSync(p, "utf-8").split(/\r?\n/).filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter((r) => r && localDay(r.at) === day);
  if (rows.length === 0) return [`${day}: 행 대조를 건너뛴 턴 없음`];
  return [`${day}: 행 대조를 건너뛴 턴 ${rows.length}건`, ...rows.map((r) => `- ${new Date(r.at).toTimeString().slice(0, 5)} ${r.why}`)];
}

function rowLogReport(root, project, day) {
  const p = join(root, "projects", project, "report", "row-log.jsonl");
  const lines = [];
  if (!existsSync(p)) return [`${day}: 기록 없음 (${p} 이 없다)`];
  const rows = readFileSync(p, "utf-8").split(/\r?\n/).filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter((r) => r && localDay(r.at) === day);
  if (rows.length === 0) return [`${day}: 기준을 옮긴 기록 없음`];
  const union = new Set();
  lines.push(`${day}: 기준을 옮긴 기록 ${rows.length}건`);
  for (const r of rows) {
    const t = new Date(r.at).toTimeString().slice(0, 5);
    lines.push(`- ${t} 세션 ${r.session} · 행 「${r.row}」 · 기준 ${r.head ? r.head.slice(0, 8) : "(없음)"} · 뺀 파일 ${r.excluded.length}개`);
    for (const f of r.excluded) union.add(f);
  }
  lines.push(`그날 대조에서 뺀 파일(중복 제거) ${union.size}개:`);
  for (const f of [...union].sort()) lines.push(`  ${f}`);
  return lines;
}

// ── 자체 시험 ────────────────────────────────────────────────────────────

export function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), "row-vs-diff-"));
  const results = [];
  const g = (...a) => git(dir, a);
  const put = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const P = "projects/p";
  try {
    put("CLAUDE.md", [
      "| 이번 diff가 닿는 것 | 붙는 절차 | 왜 |",
      "|---|---|---|",
      `| **${SHARED_ROW}** — 설명 | a | b |`,
      `| **${THIN_ROW}** — 설명 | a | b |`,
      "",
    ].join("\n"));
    put(`${P}/src/app/layout.tsx`, 'import "@/shared/ui/tokens.css";\nexport default function L() { return null; }\n');
    put(`${P}/src/shared/ui/tokens.css`, ":root {\n  --c-ink: #111;\n}\n");
    put(`${P}/src/shared/ui/btn.module.css`, ".b { color: red; }\n");
    put(`${P}/src/shared/ui/btn.tsx`, 'import s from "./btn.module.css";\nexport const Btn = () => s.b;\n');
    put(`${P}/src/widgets/one/one.tsx`, "export const One = () => 1;\n");
    put(`${P}/src/app/a/page.tsx`, 'import { Btn } from "@/shared/ui/btn";\nimport { One } from "../../widgets/one/one";\nexport default () => [Btn, One];\n');
    put(`${P}/src/app/b/page.tsx`, 'import { Btn } from "@/shared/ui/btn";\nexport default () => Btn;\n');
    put(`${P}/src/entities/payment/model/price.ts`, "export const PRICE = 5900;\n");
    put(`${P}/src/app/c/page.tsx`, 'import { PRICE } from "@/entities/payment/model/price";\nexport default () => PRICE;\n');
    put(`${P}/src/widgets/legal/terms-doc.ts`, "export const TERMS = '약관';\n");
    put(`${P}/src/features/mail/lib/welcome-mail.ts`, "export const MAIL = '환영';\n");
    put(`${P}/src/entities/payment/config/deadline.ts`, "export const DAYS = 7;\n");
    put(`${P}/src/app/d/page.tsx`, 'import { DAYS } from "@/entities/payment/config/deadline";\nexport default () => DAYS;\n');
    put(`${P}/docs/copy/legal.md`, "---\nsource:\n  - src/widgets/legal/terms-doc.ts\n  - src/features/mail/lib/\nnot_payment:\n  - src/entities/payment/config/deadline.ts\n---\n# 정본\n");
    put(`${P}/docs/notes.md`, "메모\n");
    g("init", "-q");
    g("-c", "user.email=t@t", "-c", "user.name=t", "add", "-A");
    g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "base");

    const reset = () => {
      g("reset", "-q", "--hard", "HEAD");
      g("clean", "-qfdx");
    };
    const touch = (rel) => writeFileSync(join(dir, P, rel), `${readFileSync(join(dir, P, rel), "utf-8")}// 수정\n`);
    // activity.jsonl 한 줄 — 실제 훅이 남기는 모양 그대로(절대경로·역슬래시)
    const logEdit = (session, rel) => {
      const target = join(dir, P, rel).replace(/\//g, "\\");
      put(`${P}/report/activity.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), tool: "Edit", target, session_id: session })}\n`);
    };
    const scenario = (name, { row, edit, before, logAs, expectFail, expectText }) => {
      reset();
      if (before) touch(before);
      if (row) recordRow(dir, "p", "s1", row);
      if (typeof edit === "function") edit();
      else if (edit) touch(edit);
      if (logAs && typeof edit === "string") logEdit(logAs, edit);
      const r = run({ root: dir, project: "p", session: "s1" });
      const failed = r.problems.length > 0;
      const textOk = !expectText || r.problems.some((p) => p.includes(expectText));
      results.push({ name, ok: failed === expectFail && textOk, detail: r.problems.join(" / ") || "문제 없음" });
    };

    scenario("화면 둘이 쓰는 컴포넌트 수정 → 실패", { row: THIN_ROW, edit: "src/shared/ui/btn.tsx", expectFail: true, expectText: "둘 이상 화면" });
    scenario("토큰 CSS 수정 → 실패", { row: THIN_ROW, edit: "src/shared/ui/tokens.css", expectFail: true, expectText: "토큰 파일" });
    scenario("결제 모듈을 쓰는 화면 수정 → 실패", { row: THIN_ROW, edit: "src/app/c/page.tsx", expectFail: true, expectText: "결제·금액" });
    scenario("결제 폴더지만 not_payment 에 적힌 값에만 닿는 화면 수정 → 통과", { row: THIN_ROW, edit: "src/app/d/page.tsx", expectFail: false });
    scenario("not_payment 에 없는 경로 적음 → 실패", {
      row: THIN_ROW,
      edit: () => put(`${P}/docs/copy/legal.md`, "---\nsource: [src/widgets/legal/terms-doc.ts]\nnot_payment: [src/no/such.ts]\n---\n"),
      expectFail: true,
      expectText: "not_payment",
    });
    scenario("source 에 적힌 약관 파일 수정 → 실패", { row: THIN_ROW, edit: "src/widgets/legal/terms-doc.ts", expectFail: true, expectText: "약관" });
    scenario("메일 템플릿 폴더 안 파일 수정 → 실패", { row: THIN_ROW, edit: "src/features/mail/lib/welcome-mail.ts", expectFail: true, expectText: "메일" });
    scenario("source 에 없는 경로 적음 → 실패", {
      row: THIN_ROW,
      edit: () => put(`${P}/docs/copy/legal.md`, "---\nsource: [src/widgets/legal/terms-doc.ts, src/no/such/]\n---\n"),
      expectFail: true,
      expectText: "목록 경로 없음",
    });
    scenario("한 화면만 쓰는 컴포넌트 → 통과", { row: THIN_ROW, edit: "src/widgets/one/one.tsx", expectFail: false });
    scenario(`같은 변경을 「${SHARED_ROW}」로 적음 → 통과`, { row: SHARED_ROW, edit: "src/shared/ui/btn.tsx", expectFail: false });
    scenario("기록 없이 화면 파일 수정 → 실패", { edit: "src/widgets/one/one.tsx", logAs: "s1", expectFail: true, expectText: "행을 적지 않았다" });
    scenario("기록 없이 문서만 수정 → 통과", { edit: "docs/notes.md", logAs: "s1", expectFail: false });
    scenario("기록 없음 + 다른 세션이 Edit 한 화면 파일(git status 에 있음) → 통과", { edit: "src/shared/ui/btn.tsx", logAs: "other", expectFail: false });
    scenario("기록 없음 + 이 세션이 Edit 한 같은 화면 파일 → 실패", { edit: "src/shared/ui/btn.tsx", logAs: "s1", expectFail: true, expectText: "행을 적지 않았다" });
    scenario("기록 전부터 바뀌어 있던 파일 → 대조에서 빠져 통과", { row: THIN_ROW, before: "src/shared/ui/btn.tsx", expectFail: false });
    // 커밋된 변경도 대조에 들어가는지(head..HEAD)
    scenario("기록 뒤 커밋한 공용 컴포넌트 → 실패", {
      row: THIN_ROW,
      edit: () => {
        touch("src/shared/ui/btn.tsx");
        g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qam", "x");
      },
      expectFail: true,
      expectText: "둘 이상 화면",
    });
    // 표에 없는 행은 기록 단계에서 거부된다
    reset();
    let refused = false;
    try {
      recordRow(dir, "p", "s1", "없는 행");
    } catch (e) {
      refused = Array.isArray(e.allowed) && e.allowed.includes(THIN_ROW);
    }
    results.push({ name: "표에 없는 행 기록 → 거부", ok: refused, detail: refused ? "거부됨" : "거부되지 않음" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

// ── CLI ────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const argValue = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  if (process.argv.includes("--self-test")) {
    const t0 = performance.now();
    const results = selfTest();
    for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}${r.ok ? "" : ` (${r.detail})`}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
    console.log(`걸린 시간 ${Math.round(performance.now() - t0)}ms`);
    process.exit(failed === 0 ? 0 : 1);
  }
  const project = (argValue("project") ?? (existsSync(join(ROOT, "ACTIVE")) ? readFileSync(join(ROOT, "ACTIVE"), "utf-8") : "")).trim();
  if (!project || !existsSync(join(ROOT, "projects", project))) {
    console.error(`프로젝트를 못 찾았다: ${project || "(ACTIVE 비어 있음)"}`);
    process.exit(2);
  }
  const day = argValue("day");
  if (day) {
    for (const l of dayReport(ROOT, project, day)) console.log(l);
    process.exit(0);
  }
  const session = argValue("session") ?? sessionIdFromEnv();
  const { problems, notes, ms } = run({ project, session });
  for (const n of notes) console.log(n);
  for (const p of problems) console.error(`✗ ${p}`);
  console.log(problems.length === 0 ? "행과 고친 파일이 맞는다" : `[row-vs-diff/FAIL] 행 대조 실패 ${problems.length}건`);
  console.log(`걸린 시간 ${ms}ms`);
  process.exit(problems.length === 0 ? 0 : 1);
}
