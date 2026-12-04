#!/usr/bin/env node
// 결정론 게이트. 위반 시 exit 2 (stderr가 모델에 주입됨)
// 사용: node gates/run-gates.mjs [--quick] [--tsc-test-skip=<이름,이름>]
//   --quick: tsc/테스트/스펙커버리지 생략
//   --tsc-test-skip: 이 프로젝트들의 tsc·테스트만 건너뛴다(나머지 검사는 그대로 전부 돈다).
//     graph-stop 이 「직전 통과 뒤 파일이 그대로인 프로젝트」를 뺄 때 쓴다. 사람이 옵션 없이 부르면 언제나 전부 돈다.
//     빼는 목록으로 받는 이유: 돌릴 목록으로 받으면 부르는 쪽이 모르는 새 프로젝트가 검사에서 빠진다.
// 프로젝트는 projects/<이름>/ 에 산다. projects/*/src 를 모두 스캔한다.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { readSpec } from "./lib/read-spec.mjs";
import { fileURLToPath } from "node:url";

const ROOT = process.cwd();
const PROJECTS = join(ROOT, "projects");
const QUICK = process.argv.includes("--quick");
const TSC_TEST_SKIP = new Set(
  (process.argv.find((a) => a.startsWith("--tsc-test-skip=")) ?? "")
    .slice("--tsc-test-skip=".length)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const LAYERS = ["app", "pages", "widgets", "features", "entities", "shared"];
const rank = new Map(LAYERS.map((l, i) => [l, i]));
// FSD 정의상 app 과 shared 는 슬라이스가 없고 세그먼트만 있다. 이 두 레이어 안에서는
// 폴더를 가로지르는 import 가 정상이므로 CROSS_SLICE 를 적용하지 않는다.
// (UPWARD_IMPORT 는 그대로 적용된다 — 레이어 사이 방향 규칙은 별개다.)
const SLICELESS_LAYERS = new Set(["app", "shared"]);

// 전제 검사: projects/<이름>/src 가 아직 없으면 '검사 대상 없음' → 실패가 아니라 skip(통과).
// 스캐폴드 이전 빈 레포에서 매 Stop 훅마다 실패가 재주입되는 루프를 방지한다.
function findProjectDirs() {
  if (!existsSync(PROJECTS)) return [];
  return readdirSync(PROJECTS)
    .map((n) => join(PROJECTS, n))
    .filter((p) => {
      try {
        return statSync(p).isDirectory() && existsSync(join(p, "src"));
      } catch {
        return false;
      }
    });
}
const projectDirs = findProjectDirs();
if (projectDirs.length === 0) {
  console.log(
    "게이트 skip: projects/<이름>/src 아직 없음 (스캐폴드 전). 구조 생성: node scripts/scaffold.mjs <프로젝트명>",
  );
  process.exit(0);
}

const SECURITY_RULES = [
  {
    rule: "NO_EVAL",
    re: /\beval\s*\(|new\s+Function\s*\(/,
    msg: "eval / new Function 금지 — 임의 코드 실행 벡터",
  },
  {
    rule: "NO_INNERHTML",
    re: /\.innerHTML\s*=|dangerouslySetInnerHTML/,
    msg: "innerHTML 할당 금지 — XSS 벡터",
  },
  {
    rule: "NO_HARDCODED_SECRET",
    re: /(sk-[A-Za-z0-9]{16,}|service_role|SUPABASE_SERVICE_ROLE|(?:api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{8,}['"])/i,
    msg: "하드코딩된 시크릿 — 환경변수로 분리",
  },
  {
    rule: "NO_DOCUMENT_WRITE",
    re: /document\.write\s*\(/,
    msg: "document.write 금지",
  },
];

function walk(dir) {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else out.push(p);
  }
  return out;
}
const layerOf = (rel) => {
  const f = rel.split(sep)[0];
  return LAYERS.includes(f) ? f : null;
};
const sliceOf = (rel) => {
  const p = rel.split(sep);
  return p.length >= 2 ? `${p[0]}/${p[1]}` : null;
};

const errors = [];
let fileCount = 0;

// 1) 프로젝트별 FSD 레이어 + 보안 패턴 정적 검사
for (const projDir of projectDirs) {
  const SRC = join(projDir, "src");
  const resolveTarget = (spec, fromFile) => {
    if (spec.startsWith("@/")) return join(SRC, spec.slice(2));
    if (spec.startsWith(".")) return resolve(dirname(fromFile), spec);
    return null;
  };
  const files = walk(SRC).filter((f) => /\.(ts|tsx|js|jsx|html)$/.test(f));
  fileCount += files.length;

  for (const file of files) {
    const src = readFileSync(file, "utf-8");
    const rel = relative(ROOT, file);
    const relSrc = relative(SRC, file);
    src.split("\n").forEach((t, i) => {
      for (const { rule, re, msg } of SECURITY_RULES) {
        if (re.test(t))
          errors.push(`[security/${rule}] ${rel}:${i + 1} — ${msg}`);
      }
    });

    const fromLayer = layerOf(relSrc);
    if (fromLayer === null) continue;
    const importRe =
      /(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
    let m;
    while ((m = importRe.exec(src)) !== null) {
      const target = resolveTarget(m[1], file);
      if (!target) continue;
      const toLayer = layerOf(relative(SRC, target));
      if (toLayer === null) continue;
      const line = src.slice(0, m.index).split("\n").length;
      if (rank.get(toLayer) < rank.get(fromLayer))
        errors.push(
          `[fsd/UPWARD_IMPORT] ${rel}:${line} — '${fromLayer}'가 상위 '${toLayer}'를 import ('${m[1]}'). 의존은 아래로만`,
        );
      else if (
        rank.get(toLayer) === rank.get(fromLayer) &&
        !SLICELESS_LAYERS.has(fromLayer) &&
        sliceOf(relSrc) !== sliceOf(relative(SRC, target))
      )
        errors.push(
          `[fsd/CROSS_SLICE] ${rel}:${line} — 같은 레이어의 다른 슬라이스 import ('${m[1]}'). 공유는 아래 레이어로`,
        );
    }
  }
}


// 1''') 클라이언트 번들에 서버 전용 모듈이 딸려 들어가나.
//      판정은 scripts/check-client-server-import.mjs 한 자리에 있다 — 여기서 로직을 베끼지 않고
//      그것을 돌린다. 베끼면 씨앗 목록(next/headers·server-only)이 늘 때 한쪽만 늘고,
//      게이트와 검사가 다른 답을 낸다.
//
//      **--quick 에도 넣는다(전체 실행 전용이 아니다).** 이 위반은 유닛 검사가 전부 초록불이고
//      `npm run build` 에서만 죽는다. 전체 실행에만 달면 지금과 달라지는 게 없다 —
//      study-mate 에서 2026-09-05~06 에 네 번 났고 매번 잡은 것은 빌드 한 번이었다.
//      훑는 데 0.1초라 편집마다 돌아도 된다.
//
//      검사기가 없거나 못 돌면 죽지 않고 ⚠ 로 건너뛴다. 부분 적용 상태가 편집을 막지 않게.
{
  const bundleCheck = join(ROOT, "scripts", "check-client-server-import.mjs");
  if (!existsSync(bundleCheck)) {
    console.error("⚠ [bundle/SKIP] scripts/check-client-server-import.mjs 가 없다 — 클라이언트/서버 경계 검사를 건너뛴다.");
  } else {
    // **--scan 으로 부른다.** 인자 없이 부르면 검사기가 자기 픽스처까지 돌리는데, 그중 하나가
    // run-gates 를 부른다 — 게이트→검사→게이트로 서로를 부르며 끝나지 않는다.
    const br = spawnSync(process.execPath, [bundleCheck, "--scan"], { cwd: ROOT, encoding: "utf-8" });
    const bout = (br.stdout ?? "") + "\n" + (br.stderr ?? "");
    if (br.status === null) {
      console.error("⚠ [bundle/SKIP] 클라이언트/서버 경계 검사가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else if (br.status !== 0) {
      // 검사기가 낸 줄을 그대로 올린다 — 어느 파일 몇 번째 줄인지와 어디를 거쳐 닿았는지가 그 줄에 있다.
      const hits = bout.split("\n").filter((l) => l.trim().startsWith("[bundle/"));
      if (hits.length) for (const line of hits) errors.push(line.trim());
      else errors.push("[bundle/CLIENT_IMPORTS_SERVER] 클라이언트/서버 경계 검사가 실패했는데 이유 줄이 없다 — 'node scripts/check-client-server-import.mjs --scan' 으로 직접 본다");
    }
  }
}

// 1'') SQL 보안: security definer 함수는 search_path 를 빈 문자열('')로 고정해야 pg_temp 섀도잉을 막는다.
//      create or replace 는 마지막 정의가 실제 적용본 → 함수명별 '마지막 정의'만 판정(옛 정의 오탐 방지).
for (const projDir of projectDirs) {
  const sqlFiles = walk(join(projDir, "supabase"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const lastDef = new Map();
  for (const file of sqlFiles) {
    const src = readFileSync(file, "utf-8");
    for (const chunk of src
      .split(/create\s+(?:or\s+replace\s+)?function/i)
      .slice(1)) {
      const decl = chunk.split(/\bas\s*\$/i)[0];
      const m = chunk.match(
        /^\s*(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/i,
      );
      if (!m) continue;
      const name = m[1].toLowerCase();
      if (!/security\s+definer/i.test(decl)) {
        lastDef.delete(name);
        continue;
      }
      lastDef.set(name, {
        safe: /set\s+search_path\s*(?:=|to)\s*''/i.test(decl),
        file: relative(ROOT, file),
      });
    }
  }
  for (const [name, { safe, file }] of lastDef)
    if (!safe)
      errors.push(
        `[security/DEFINER_SEARCH_PATH] ${file} — 함수 ${name}(): security definer 는 set search_path 를 빈 문자열('')로 고정해야 pg_temp 섀도잉을 막는다`,
      );
}

// 1''') SQL 재실행 안전: apply-migrations 는 --all 로 폴더의 .sql 을 전부 다시 적용한다(새 DB·리셋에서 필요).
//       조건(where) 없는 UPDATE/DELETE/TRUNCATE 가 파일에 남아 있으면 그때 데이터가 지워진다.
//       일회성 데이터 정정은 파일이 아니라 손으로 한 번 + 주석으로. (retro 2026-08-10, rules/supabase.md)
//       의도한 전역 변경이면 그 줄이나 바로 윗줄에 `-- gate:allow-unconditional` 을 남긴다.
for (const projDir of projectDirs) {
  for (const file of walk(join(projDir, "supabase")).filter((f) => f.endsWith(".sql"))) {
    const src = readFileSync(file, "utf-8");
    // 주석과 함수 본문($$…$$)은 같은 길이의 공백으로 — 오프셋이 보존돼야 줄번호를 원본에서 찾는다.
    // 함수 본문은 마이그레이션 실행 시점의 문장이 아니라 런타임 문장이라 제외한다.
    const code = src
      .replace(/--[^\n]*/g, (m) => " ".repeat(m.length))
      .replace(/\$\$[\s\S]*?\$\$/g, (m) => " ".repeat(m.length));
    const lines = src.split("\n");
    // 문장 단위로 자른 뒤 '문장이 그 낱말로 시작하는가'만 본다.
    // 낱말만 찾으면 `for update`·`before update on` 같은 절이 걸린다(오탐 3건 실측).
    let at = 0;
    for (const stmt of code.split(";")) {
      const start = at;
      at += stmt.length + 1;
      if (!/^\s*(?:update|delete\s+from|truncate)\b/i.test(stmt)) continue;
      if (/\bwhere\b/i.test(stmt)) continue;
      const line = code.slice(0, start + stmt.search(/\S/)).split("\n").length;
      const near = [lines[line - 2] ?? "", lines[line - 1] ?? ""].join("\n");
      if (/gate:allow-unconditional/i.test(near)) continue;
      errors.push(
        `[security/SQL_UNCONDITIONAL_WRITE] ${relative(ROOT, file)}:${line} — 조건(where) 없는 파괴적 문장. ` +
          `apply-migrations --all 로 다시 적용되면 데이터가 지워진다. 일회성 정정은 파일이 아니라 손으로 한 번 + 주석으로 (rules/supabase.md)`,
      );
    }
  }
}


// 1'''') 위험 표면: 사고가 나는 코드는 스펙 없이 들어오지 않는다.
//   문서의 "위험 기능 구현 전 스펙 먼저"는 지켜지면 좋은 문장일 뿐이라 확률적으로 새어나간다.
//   여기서 기계로 잡는다 — 인증/결제/권한/동시성 패턴이 코드에 등장했는데 그 표면을 커버하는
//   approved 스펙이 없으면 exit 2.
//   커버 판정: projects/<이름>/docs/specs/*.md 중 status: approved 이고 frontmatter 의
//   surfaces: [auth, payment, authz, concurrency] 에 해당 표면이 들어 있는 스펙이 하나라도 있으면 통과.
//   오탐 예외: 파일 어딘가에 `risk-surface-exempt: <표면> <사유>` 주석을 남기면 그 파일의 그 표면은
//   통과하되 stderr 에 warning 을 남긴다(조용히 통과 없음). 사유가 없으면 예외로 인정하지 않는다.
const RISK_SURFACES = {
  auth: {
    label: "인증/세션",
    rules: [
      { rule: "SUPABASE_AUTH", re: /\bauth\.(signIn[A-Za-z]*|signUp|signOut|admin|getUser|getSession|setSession|refreshSession|exchangeCodeForSession|verifyOtp|resetPasswordForEmail|updateUser|onAuthStateChange)\b/, what: "Supabase auth 호출" },
      { rule: "SIGNIN_CALL", re: /\b(signIn[A-Za-z]*|signUp|signOut)\s*\(/, what: "로그인/가입/로그아웃 호출" },
      { rule: "COOKIE", re: /\bdocument\.cookie\b|['"]Set-Cookie['"]|\bcookies\s*\(\s*\)/, what: "쿠키 직접 처리" },
      { rule: "TOKEN", re: /\b(access_token|refresh_token|id_token|session_token|sessionToken|Bearer|bearer)\b|\bjwt\b/i, what: "토큰/세션 값 처리" },
    ],
  },
  payment: {
    label: "결제",
    rules: [
      { rule: "PAYMENT_ID", re: /\b(payments?|checkout|billing|invoice|refunds?|stripe|tosspayments|iamport|portone|paypal|merchant_uid)\b/i, what: "결제 관련 식별자" },
    ],
  },
  authz: {
    label: "권한/인가",
    rules: [
      { rule: "RLS_POLICY", re: /\bcreate\s+policy\b|\brow\s+level\s+security\b|\bauth\.uid\s*\(\s*\)/i, what: "RLS 정책 / auth.uid()" },
      { rule: "GRANT", re: /\bgrant\s+(select|insert|update|delete|all)\b|\brevoke\s+(select|insert|update|delete|all)\b/i, what: "권한 부여/회수" },
      { rule: "ROLE_CHECK", re: /\b(is_?admin|isAdmin|has_?permission|hasPermission|user_?role|userRole|app_metadata|authoriz(?:e|ation)|unauthorized|forbidden)\b/i, what: "역할/인가 판정" },
      { rule: "ROLE_LITERAL", re: /\brole\s*[:=]\s*['"](admin|owner|teacher|staff|member|manager)['"]/i, what: "역할 값 하드코딩" },
    ],
  },
  concurrency: {
    label: "동시성/시변 상태",
    rules: [
      // `for update` 는 두 뜻이다: select 의 행 잠금(위험 표면)과 create policy/trigger 의 대상 지정(아님).
      // 낱말만 찾으면 RLS 정책이 전부 걸린다(실측 5건) — SQL_UNCONDITIONAL_WRITE 가 겪은 것과 같은 오탐.
      { rule: "ROW_LOCK", re: /\bfor\s+update\b(?!\s+(?:to|using|with)\b)|\block\s+table\b|\bisolation\s+level\b|\bserializable\b|\bpg_advisory(?:_xact)?_lock\b/i, not: /\bcreate\s+(?:policy|trigger|rule)\b/i, what: "행/테이블 잠금·격리수준" },
      { rule: "TXN", re: /\bbegin\s*;|\bcommit\s*;|\brollback\s*;/i, what: "명시적 트랜잭션" },
      { rule: "UPSERT", re: /\.upsert\s*\(|\bon\s+conflict\b/i, what: "upsert / on conflict 경합" },
      { rule: "DERIVED_TRIGGER", re: /\bcreate\s+(?:or\s+replace\s+)?trigger\b/i, what: "트리거로 파생 상태 갱신" },
    ],
  },
};
const SURFACE_KEYS = Object.keys(RISK_SURFACES);


// projects/<이름>/docs/specs/*.md (비재귀, '_' 접두 제외) 중 approved 스펙이 커버하는 표면 집합.
// 비재귀인 이유: 그래프의 spec 노드 글롭(docs/specs/*.md)과 같은 범위를 봐야 planned/ 의 보류 스펙이
// 게이트를 열어버리지 않는다.
function approvedSurfaces(projDir) {
  const dir = join(projDir, "docs", "specs");
  const covered = new Map(); // surface -> 스펙 경로
  let entries;
  try { entries = readdirSync(dir); } catch { return covered; }
  for (const name of entries) {
    if (!name.endsWith(".md") || name.startsWith("_")) continue;
    const p = join(dir, name);
    try { if (!statSync(p).isFile()) continue; } catch { continue; }
    const spec = readSpec(p);
    for (const q of spec.problems) riskWarnings.push(`⚠ [spec/VOCAB] ${relative(ROOT, p)} — ${q}`);
    if (spec.status !== "approved") continue;
    for (const s of spec.surfaces) if (!covered.has(s)) covered.set(s, relative(ROOT, p));
  }
  return covered;
}
// 파일 단위 예외 주석: `risk-surface-exempt: <표면> <사유>` (//, --, /* */, <!-- --> 어디든).
function exemptions(src) {
  const out = new Map(); // surface -> 사유
  for (const m of src.matchAll(/risk-surface-exempt:[ \t]*([A-Za-z-]+)[ \t]*([^\n*]*)/g)) {
    const surface = m[1];
    const reason = (m[2] ?? "").replace(/-->|\*\//g, "").trim();
    if (reason) out.set(surface, reason);
  }
  return out;
}
// 주석은 근거가 아니다 — 코드 줄만 본다. (예외 주석 자체가 패턴에 걸리는 것도 여기서 막힌다)
function stripLineComment(line, isSql) {
  return isSql ? line.split("--")[0] : line.split("//")[0].replace(/^\s*\*.*$/, "");
}

// ── 예외의 만료: 전제가 깨지면 예외가 스스로 풀려야 한다 ────────────────
// authz 예외는 대개 "이 프로젝트엔 인가 모델이랄 게 없다"를 근거로 삼는다.
// 그런데 쓰기 정책(insert/update/delete, 또는 for 절 없는 = 전체 허용)이 하나라도 생기면
// 그 순간부터 "누가 무엇을 쓸 수 있는가"라는 인가 규칙이 실제로 존재한다 — 예외의 전제가 거짓이 된다.
// 사람이 주석을 읽고 기억해서 푸는 것은 강제가 아니므로, 이 조건만 기계가 본다.
//   for select                          → 읽기 전용 → 전제 유지
//   for insert/update/delete/all, for 없음 → 쓰기 가능 → authz 예외 무효
function writePolicyIn(projDir) {
  for (const file of walk(join(projDir, "supabase")).filter((f) => f.endsWith(".sql"))) {
    const src = readFileSync(file, "utf-8");
    const lines = src.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const t = stripLineComment(lines[i], true);
      const m = t.match(/\bcreate\s+policy\b(.*)$/i);
      if (!m) continue;
      // `for` 절은 정책 선언 다음 줄에 오기도 한다(줄바꿈 서식). 선언부 몇 줄을 이어 붙여 본다.
      const decl = [m[1], ...lines.slice(i + 1, i + 4).map((l) => stripLineComment(l, true))].join(" ");
      const forClause = decl.match(/\bfor\s+(select|insert|update|delete|all)\b/i);
      if (forClause && forClause[1].toLowerCase() === "select") continue;   // 읽기 전용
      return { rel: relative(ROOT, file).split("\\").join("/"), line: i + 1, kind: forClause ? forClause[1].toLowerCase() : "all(for 절 없음)" };
    }
  }
  return null;
}

// ── 만료 규칙이 선언된 표면 ──────────────────────────────────────
// 값은 "무엇이 생기면 이 예외가 풀리는가"를 사람 말로 적은 것 — 경고 문장에 그대로 들어간다.
// 여기 없는 표면은 만료 검사가 아예 없다는 뜻이고, 경고가 그 사실을 밝힌다.
// (한 군데 두는 이유: scripts/check-exempt-expiry.mjs 가 이 목록을 읽어 경고와 대조한다.
//  베껴 두면 표면이 늘 때 검사에서 조용히 빠진다 — check-hooks 와 같은 이유)
const EXPIRY_RULES = {
  authz: "supabase 마이그레이션에 쓰기 정책(insert·update·delete·for 절 없음)이 생기면",
};

const riskWarnings = [];
// 프로젝트별로 '코드에 실제로 존재하는 위험 표면'을 모은다 — 스펙이 커버했든 예외를 달았든 상관없이.
// 이건 차단용이 아니라 신고용이다: graph-stop 이 review 사인오프에서 "이 표면인데 리뷰어가 없다"를
// 판정하려면 표면 목록이 게이트 밖으로 나가야 한다.
const detectedByProject = new Map();
for (const projDir of projectDirs) {
  const label = relative(ROOT, projDir).split("\\").join("/");
  const covered = approvedSurfaces(projDir);
  // 표면 -> 예외를 무효로 만드는 사실 (있으면 그 표면의 예외 주석은 warning 이 아니라 error)
  const expired = new Map();
  const wp = covered.has("authz") ? null : writePolicyIn(projDir);
  if (wp) expired.set("authz", `쓰기 정책이 존재한다(${wp.rel}:${wp.line} — for ${wp.kind}). ` +
    `"인가 모델이 없다"는 예외의 전제가 깨졌다 — 누가 무엇을 쓸 수 있는지가 이제 규칙이다`);
  const scanFiles = [
    ...walk(join(projDir, "src")).filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f)),
    ...walk(join(projDir, "supabase")).filter((f) => f.endsWith(".sql")),
  ];
  // surface -> [{rel, line, what, rule}]  (예외 처리 후 남은 것만)
  const hits = new Map(SURFACE_KEYS.map((s) => [s, []]));
  const detected = new Map();   // 표면 → 처음 감지된 위치(파일:줄). graph-stop 이 사인오프 안내에 그대로 쓴다
  for (const file of scanFiles) {
    const src = readFileSync(file, "utf-8");
    if (!/risk-surface|auth|payment|role|upsert|conflict|token|cookie|policy|trigger|lock|commit|grant/i.test(src)) continue;
    const rel = relative(ROOT, file).split("\\").join("/");
    const isSql = file.endsWith(".sql");
    const exempt = exemptions(src);
    // \r 를 남기면 JS 정규식의 `.` 이 \r 을 안 먹어 `^\s*\*.*$`(블록 주석 줄) 판정이 빗나간다 —
    // CRLF 파일에서 주석 속 'ON CONFLICT' 가 실제로 걸렸다.
    const lines = src.split(/\r?\n/);
    const seen = new Set(); // 파일당 (표면) 1건만 — 같은 파일에서 수십 줄이 걸려도 신호는 하나다
    for (let i = 0; i < lines.length; i++) {
      const t = stripLineComment(lines[i], isSql);
      if (!t.trim()) continue;
      for (const [surface, def] of Object.entries(RISK_SURFACES)) {
        if (seen.has(surface)) continue;
        for (const { rule, re, not, what } of def.rules) {
          if (!re.test(t) || (not && not.test(t))) continue;
          seen.add(surface);
          if (!detected.has(surface)) detected.set(surface, `${rel}:${i + 1}`);
          if (covered.has(surface)) break;              // 스펙이 커버 → 조용히 통과
          if (exempt.has(surface) && expired.has(surface)) {
            // 예외는 살아 있는데 그 전제가 깨졌다 → 통과시키지 않는다. 이게 "예외의 만료"다.
            errors.push(
              `[risk-surface/EXPIRED_EXEMPT] ${rel}:${i + 1} — ${def.label}(${what})의 예외가 만료됐다. ` +
                `예외 사유: "${exempt.get(surface)}". 그런데 ${expired.get(surface)}. ` +
                `이제 /spec 으로 불변식을 쓰고 스펙 frontmatter 에 surfaces: [${surface}] 를 적는다 — ` +
                `예외 주석을 고쳐 다는 것으로는 통과하지 않는다.`,
            );
            break;
          }
           if (exempt.has(surface)) {
            const expiryRule = EXPIRY_RULES[surface];
            riskWarnings.push(
              `⚠ [risk-surface/EXEMPT] ${rel}:${i + 1} — ${def.label}(${what}) 예외 처리됨: ${exempt.get(surface)}. ` +
                `예외는 스펙을 대신하지 않는다 — 이 판단이 틀리면 사고는 그대로 난다. ` +
                (expiryRule
                  ? `${expiryRule} 이 예외는 자동으로 만료된다.`
                  : `이 표면에는 만료 검사가 없다 — 전제가 깨져도 예외는 그대로 살아 있으니 사람이 지켜봐야 한다.`),
            );
            break;
          }
          hits.get(surface).push({ rel, line: i + 1, what, rule });
          break;
        }
      }
    }
  }
  // [표면, 위치] 쌍으로 넘긴다. 신고 줄의 형식은 아래에서 정한다 — 이름 줄과 위치 줄로 나눠 낸다.
  if (detected.size > 0) detectedByProject.set(label, [...detected]);
  for (const [surface, list] of hits) {
    if (list.length === 0) continue;
    const def = RISK_SURFACES[surface];
    const head = list[0];
    const more = list.slice(1, 3).map((h) => `      · ${h.rel}:${h.line} — ${h.what}`).join("\n");
    errors.push(
      `[risk-surface/${surface.toUpperCase()}] ${head.rel}:${head.line} — ${def.label} 표면 진입(${head.what}). ` +
        `${label}/docs/specs/ 에 이 표면을 커버하는 스펙이 없다(status: approved + frontmatter surfaces 에 '${surface}'). ` +
        `구현 전에 /spec 으로 불변식부터 쓴다. 오탐이면 그 파일에 \`risk-surface-exempt: ${surface} <사유>\` 주석.` +
        (more ? `\n${more}` : "") +
        (list.length > 3 ? `\n      · 외 ${list.length - 3}건` : ""),
    );
  }
}

// ── 1''''') docs 경계: 프로젝트 docs/ 는 하네스를 몰라야 한다 ─────────────────
//   v3.2 목표 — 이전이 projects/<이름>/docs/ 복사 + docs-contract.md 전달로 끝나야 한다.
//   그러려면 docs/ 안에 하네스만 아는 필드도, 하네스 구현을 가리키는 문장도 없어야 한다.
//
//   **이 검사는 하한선이다.** 문자열만 보므로 구현 이름이 없는 하네스 서술("적으면 방벽이
//   그만큼 열린다")은 못 잡는다. 문장 단위 판정은 사람이 한다 — docs-contract.md 참조.
//   반대로 결정의 근거로 쓰인 서술("승인된 스펙은 불변식마다 테스트가 요구된다")은
//   프로젝트 지식이라 일부러 통과시킨다. 금지하는 것은 구현의 '이름'뿐이다.
const SPEC_FM_FIELDS = ["feature", "status", "surfaces"];
const HARNESS_REFS = [
  { re: /\bgates\//, what: "게이트 경로" },
  { re: /\b(run-gates|graph-stop|spec-coverage|propagate|graph)\.mjs\b/, what: "게이트 파일명" },
  { re: /\b(run-gates|graph-stop|spec-coverage)\b/, what: "게이트 이름" },
  { re: /\b(BEFORE_UI|NO_INNERHTML|risk-surface)\b/, what: "게이트 규칙 이름" },
  { re: /(^|[\s(`"'])\.claude\//, what: "하네스 설정 경로" },
  { re: /\bworkspace\//, what: "과정 기록 경로" },
  // 줄 맨 앞 앵커 — 넓게 두면 CSS 의 flex-basis 가 걸린다(mockup 실측 2건).
  { re: /^[ \t]*basis:/, what: "사인오프 해시 필드" },
];

// 시안 폴더(docs/design/mockups)는 훑지 않는다 — 그날 방향을 잡으려고 만든 정적 HTML·CSS·그림과 그때의 메모라
// 현행 기준 문서가 아니고(기준은 design-rules.md), 파일이 많아(2026-12-04 fankkuk 텍스트 1,080개·21MB)
// 편집마다 도는 이 검사 시간의 대부분을 먹었다. 예전 오탐(CSS flex-basis) 2건도 여기서 났다.
// 폴더 안으로 아예 들어가지 않는다(파일마다 stat 하는 시간도 아낀다).
function walkExcept(dir, skipDir) {
  if (dir === skipDir) return [];
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out = out.concat(walkExcept(p, skipDir));
    else out.push(p);
  }
  return out;
}
for (const projDir of projectDirs) {
  const docsDir = join(projDir, "docs");
  if (!existsSync(docsDir)) continue;
  for (const f of walkExcept(docsDir, join(docsDir, "design", "mockups"))) {
    if (!/\.(md|html|css|txt|json|ya?ml)$/i.test(f)) continue;
    const rel = relative(ROOT, f);
    const src = readFileSync(f, "utf-8");

    // 검사 b — 하네스 구현 참조
    src.split("\n").forEach((line, i) => {
      for (const { re, what } of HARNESS_REFS) {
        if (!re.test(line)) continue;
        errors.push(
          `[docs-boundary/HARNESS_REF] ${rel}:${i + 1} — ${what}이 프로젝트 docs 에 있다. ` +
            `docs/ 는 하네스를 바꿔도 그대로 넘어가는 폴더다 — 하네스 사정은 킷(docs/LESSONS.md · ` +
            `docs/references/)으로 옮기고, 결정의 근거로 필요하면 구현 이름 없이 무슨 일이 ` +
            `일어나는지로 적는다.`,
        );
        break;   // 한 줄에 여러 패턴이 걸려도 한 번만 신고한다
      }
    });

    // 검사 a — 스펙 frontmatter 필드 화이트리스트
    if (!/[\\/]docs[\\/]specs[\\/][^\\/]+\.md$/.test(rel)) continue;
    const fm = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) continue;
    for (const line of fm[1].split("\n")) {
      // 줄 맨 앞에서 시작하는 것만 필드다 — 들여쓴 줄과 `#` 주석은 값의 연속이다.
      const m = line.match(/^([A-Za-z_][\w-]*):/);
      if (!m || SPEC_FM_FIELDS.includes(m[1])) continue;
      errors.push(
        `[docs-boundary/FRONTMATTER_FIELD] ${rel} — frontmatter 에 '${m[1]}' 필드가 있다. ` +
          `허용된 것은 ${SPEC_FM_FIELDS.join("·")} 뿐이다(docs/references/docs-contract.md). ` +
          `기계가 읽는 값을 늘리려면 그 문서에 먼저 등재한다.`,
      );
    }
  }
}

function isNextProject(projDir) {
  return ["ts", "js", "mjs"].some((ext) =>
    existsSync(join(projDir, `next.config.${ext}`)),
  );
}

// 1') 디자인 국면 강제 (아티팩트 의존): UI 레이어(pages/widgets) 작업은
//     그 프로젝트의 승인된 design-rules.md(status: approved)를 선행해야 한다.
//     - 트리거: projects/<이름>/src/{pages,widgets} 에 파일이 생김 = 화면 작업 시작
//     - 선행 X: projects/<이름>/docs/design/design-rules.md 존재 + status: approved
//     app/main.ts(부트스트랩)·shared/ui/tokens.css(디자인 산출물)는 트리거 아님 → 안 막음.
//     UI 파일이 없으면 조용히 통과(루프 없음). --quick 에서도 돌아 편집 즉시 차단.
function firstUiFile(projDir) {
  for (const layer of ["pages", "widgets"]) {
    const hit = walk(join(projDir, "src", layer)).find((f) =>
      /\.(ts|tsx|jsx|css|html)$/.test(f),
    );
    if (hit) return relative(ROOT, hit);
  }
  if (!isNextProject(projDir)) return null;

  // Next App Router: 화면이 src/app 에 산다. 단 레이어를 통째로 보면 과차단 —
  // root layout·providers·전역 CSS 는 부트스트랩이지 화면이 아니다.
  // 그래서 라우트 화면(page.*)만 본다.
  const routes = walk(join(projDir, "src", "app")).filter((f) =>
    /(^|[\\/])page\.(tsx|jsx|ts|js)$/.test(f),
  );
  // 예외: 라우트 화면이 딱 1장이면 '워킹 스켈레톤'으로 보고 넘어간다.
  // App Router 는 page.* 없이는 라우트가 404 라, 이 예외가 없으면 배포 검증용
  // 스켈레톤조차 못 만든다(디자인 국면 전에 만드는 게 정상인 물건).
  // 2장째가 생기거나 pages·widgets 에 파일이 생기면 = 화면 작업이 실제로 시작된 것.
  if (routes.length >= 2) return relative(ROOT, routes[0]);
  return null;
}
function designApproved(projDir) {
  // const p = join(projDir, "design-rules.md");
  const p = join(projDir, "docs", "design", "design-rules.md");
  // return existsSync(p) && /^---[\s\S]*?status:\s*approved[\s\S]*?---/.test(readFileSync(p, "utf-8"));
  if (!existsSync(p)) return false;
  const src = readFileSync(p, "utf-8");
  const fm = src.match(/^---\r?\n([\s\S]*?)\r?\n---/); // frontmatter 블록만
  return !!fm && /^\s*status:\s*approved\b/m.test(fm[1]);
}
for (const projDir of projectDirs) {
  const ev = firstUiFile(projDir);
  if (ev && !designApproved(projDir)) {
    // const drPath = relative(ROOT, join(proㅇjDir, "design-rules.md"));
    const drPath = relative(
      ROOT,
      join(projDir, "docs", "design", "design-rules.md"),
    );
    errors.push(
      `[design/BEFORE_UI] ${ev} — UI 레이어 작업이 시작됐는데 ${drPath} 가 없거나 status: approved 아님. ` +
        `UI 구현 전 디자인 국면(design-interview→시안→checkpoint→design-rules 승인) 필요.`,
    );
  }
}

// 검사가 '안 돈 것'과 '통과한 것'은 다르다. 설정이 없으면 tsc·테스트는 조용히 건너뛰어졌고,
// 그러면 그 카테고리 에러가 0건이라 graph-stop 이 implement·qa 를 clean 으로 내려 버린다
// (판정은 '에러가 있나' 하나뿐 — gates/graph-stop.mjs 의 gateBlocked).
// 그래서 안 돈 검사를 전용 카테고리의 에러로 남긴다. 그 노드는 clean 이 안 되고,
// 턴 자체는 GATE_KIND 의 낮춤 규칙이 막지 않게 해 준다(graph.mjs).
let ranTsc = 0;
let ranTest = 0;
const skippedTscTest = [];
if (!QUICK) {
  // 2) 프로젝트별 tsc + 테스트 (각 프로젝트 디렉터리를 cwd로)
  for (const projDir of projectDirs) {
    const label = relative(ROOT, projDir);
    const labelPosix = label.split(sep).join("/");
    if (TSC_TEST_SKIP.has(basename(projDir))) {
      skippedTscTest.push(basename(projDir));
      continue;
    }
    // 프로젝트마다 결과 줄을 따로 찍는다 — 실패 목록은 아래에서 30건까지만 출력되므로, 부르는 쪽이
    // 실패 줄이 없다는 것만 보고 「통과」로 읽으면 잘린 실패를 통과로 저장한다. 통과는 이 줄로만 판정한다.
    const errorsBefore = errors.length;
    if (existsSync(join(projDir, "tsconfig.json"))) {
      ranTsc++;
      const r = spawnSync("npx", ["tsc", "--noEmit", "--pretty", "false"], {
        cwd: projDir,
        encoding: "utf-8",
        timeout: 120000,
        shell: true,
      });
      if (r.error) {
        errors.push(
          `[tsc/SPAWN] ${label}: tsc 실행 실패: ${r.error.code} — Node에서 npx 실행 불가(shell 옵션 확인)`,
        );
      } else if (r.status !== 0) {
        const out = (r.stdout ?? "") + (r.stderr ?? "");
        const re = /^(.+?)\((\d+),\d+\): error (TS\d+): (.+)$/gm;
        let m,
          found = false;
        while ((m = re.exec(out)) !== null) {
          errors.push(`[tsc/${m[3]}] ${label}/${m[1]}:${m[2]} — ${m[4]}`);
          found = true;
        }
        if (!found) errors.push(`[tsc/FAIL] ${label}: ${out.slice(0, 300)}`);
      }
    } else {
      errors.push(
        `[tsc-notrun/NO_TSCONFIG] ${label} — tsconfig.json 이 없어 타입 검사가 아예 돌지 않았다. ` +
          `검사 안 함은 통과가 아니다: tsconfig.json 을 두거나, 타입 검사가 필요 없는 프로젝트면 implement 를 n/a 로 선언해라.`,
      );
    }
    const pkgPath = join(projDir, "package.json");
    let testable = false;
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
      if (pkg.scripts?.test) {
        testable = true;
        ranTest++;
        const t = spawnSync("npm", ["test", "--silent"], {
          cwd: projDir,
          encoding: "utf-8",
          timeout: 300000,
          shell: true,
        });
        if (t.status !== 0)
          errors.push(
            `[test/FAIL] ${label}: npm test 실패:\n${((t.stdout ?? "") + (t.stderr ?? "")).slice(-800)}`,
          );
      }
    }
    if (!testable)
      errors.push(
        `[test-notrun/NO_TEST_SCRIPT] ${label} — package.json 에 scripts.test 가 없어 테스트가 아예 돌지 않았다. ` +
          `검사 안 함은 통과가 아니다: 테스트를 붙이거나, 이번 작업에 qa 가 해당 없으면 n/a 로 선언해라.`,
      );
    console.log(`ℹ [tsc-test/RESULT] ${labelPosix} ${errors.length === errorsBefore ? "pass" : "fail"}`);
  }
  if (skippedTscTest.length)
    console.log(`ℹ [tsc-test/SKIPPED] ${skippedTscTest.join(",")} — 부른 쪽이 빼 달라고 해 tsc·테스트를 돌리지 않았다(--tsc-test-skip)`);
  // 3) 스펙 커버리지: approved 스펙의 모든 INV는 테스트가 참조해야 한다
  const sc = spawnSync("node", [join(ROOT, "gates", "spec-coverage.mjs")], {
    cwd: ROOT,
    encoding: "utf-8",
  });
  if (sc.status !== 0)
    errors.push(...(sc.stderr ?? "").trim().split("\n").filter(Boolean));
}


// 기록 규약: 전환·상태·요청이 규약을 지키는가. (전체 실행 전용)
//    판정은 scripts/check-measurement-gap.mjs 한 자리에 있다.
//    기록은 매 턴의 일이라 여기 있다 — on-change 로 두면 기록이 멈춘 턴에는 아무도 안 본다.
//    --quick 에 넣지 않는다: 편집마다 볼 것이 아니고, 턴 끝에 한 번이면 충분하다.
if (!QUICK) {
  const recordCheck = join(ROOT, "scripts", "check-measurement-gap.mjs");
  if (!existsSync(recordCheck)) {
    console.error("⚠ [record/SKIP] scripts/check-measurement-gap.mjs 가 없다 — 기록 규약 검사를 건너뛴다.");
  } else {
    const rr2 = spawnSync(process.execPath, [recordCheck], { cwd: ROOT, encoding: "utf-8" });
    const rout2 = (rr2.stdout ?? "") + "\n" + (rr2.stderr ?? "");
    if (rr2.status === null) {
      console.error("⚠ [record/SKIP] 기록 규약 검사가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else if (rr2.status !== 0) {
      const bad2 = rout2.split("\n").filter((l) => l.trim().startsWith("[record/")).map((l) => l.trim());
      if (bad2.length) for (const line of bad2) errors.push(line);
      else errors.push("[record/FAIL] 기록 규약 검사가 실패했는데 이유 줄이 없다 — 'node scripts/check-measurement-gap.mjs' 로 직접 본다");
    }
  }
}


// ── 프론트매터를 근거로 판정하는 파일: 모호한 입력과 외래 마커를 거부한다 ────────
//
// 게이트는 프론트매터를 정규식 한 줄로 읽는다. 같은 키가 두 번 나오면 해석이 키마다 갈린다:
//   status   → `/^\s*status:\s*approved\b/m.test()` 라 **한 줄이라도** approved 면 승인으로 읽는다(순서 무관).
//   surfaces → `fmText.match()` 라 **첫 줄만** 읽고 나머지는 버린다.
// 2026-08-31 에 실제로 났다 — ingestion-ranking.md 아래쪽의 `surfaces: [concurrency]` 를
// 위에 넣은 `surfaces: []` 가 덮었고 아무 신호도 없었다. YAML 사양에서도 중복 키는 오류다.
// 판정을 바꾸는 게 아니라 '어느 줄을 읽었는지 모르는 상태'를 통과시키지 않는다.
//
// 사인오프 마커(review·deploy)는 "이 프로젝트의 이 코드를 봤다"는 기록인데 파일 안에 어느
// 프로젝트인지가 없다. 그래서 workspace/ 를 복사하면 남의 사인오프가 그대로 따라온다
// (2026-08-31 signal2: status: passed · basis · reviewers 720줄이 통째로 이사 왔다).
// 대조할 출처는 있다 — 파일이 놓인 경로다. 같은 프로젝트 안에서 지어낸 사인오프는 여전히 못 잡는다.
function frontmatterOf(file) {
  try {
    return readFileSync(file, "utf-8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? null;
  } catch {
    return null;
  }
}
function dupKeys(fmText) {
  const seen = new Map();
  for (const line of fmText.split("\n")) {
    const m = line.match(/^[ \t]*([A-Za-z_][\w-]*):/);
    if (m) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
  }
  return [...seen].filter(([, c]) => c > 1).map(([k, c]) => `${k}(${c}줄)`);
}
for (const projDir of projectDirs) {
  const projName = relative(PROJECTS, projDir);
  const judged = [];
  const specDir = join(projDir, "docs", "specs");
  try {
    for (const f of readdirSync(specDir))
      if (f.endsWith(".md") && !f.startsWith("_") && statSync(join(specDir, f)).isFile())
        judged.push(join(specDir, f));
  } catch {}
  for (const rel of [["docs", "design", "design-rules.md"], ["workspace", "review.md"], ["workspace", "deploy.md"]]) {
    const f = join(projDir, ...rel);
    if (existsSync(f)) judged.push(f);
  }
  for (const f of judged) {
    const fm = frontmatterOf(f);
    if (fm === null) continue; // frontmatter 부재는 여기서 안 본다 — 그래프(graph-stop)가 판정한다
    const dup = dupKeys(fm);
    if (dup.length)
      errors.push(
        `[frontmatter/DUPLICATE_KEY] ${relative(ROOT, f)} — 같은 키가 두 줄 이상이다: ${dup.join(", ")}. ` +
          `게이트는 한 줄만 읽는데 어느 줄인지가 키마다 다르다(status 는 한 줄이라도 approved 면 승인, surfaces 는 첫 줄만). ` +
          `한 줄만 남기고 나머지는 지우거나 frontmatter 밖 이력으로 옮겨라.`,
      );
    if (!/[\\/]workspace[\\/](review|deploy)\.md$/.test(f)) continue;
    const owner = fm.match(/^[ \t]*project:[ \t]*(\S+)/m)?.[1];
    if (owner !== projName)
      errors.push(
        `[signoff/FOREIGN_MARKER] ${relative(ROOT, f)} — ` +
          (owner ? `project: ${owner} 라고 적혀 있는데 ` : "project: 가 없는데 ") +
          `이 마커는 ${projName} 의 것이다. 사인오프는 이 프로젝트의 이 코드를 봤다는 기록이라 ` +
          `다른 프로젝트에서 복사해 오면 안 된다. 여기서 실제로 리뷰/배포했으면 'project: ${projName}' 을 ` +
          `적고, 아니면 파일을 지워라.`,
      );
  }
}
// 위험 표면 예외는 통과시키되 매번 보이게 남긴다 — 예외가 쌓여 아무도 모르게 방벽이 사라지는 걸 막는다.
for (const w of riskWarnings) console.error(w);

// ── INV 인용 경고: 스펙의 INV 를 고치면, 그 번호를 인용하는 다른 스펙·화면 명세의 파일:줄을 알린다. (막지 않음)
//    판정은 scripts/check-inv-citations.mjs 한 자리에 있다 — 여기서 로직을 베끼지 않고 그것을 돌린다.
//    --quick 에서도 돈다. 스펙을 고치는 그 편집에서 보여야 쓸모가 있고, git diff 한 번이라 빠르다.
//    스크립트 위치는 이 게이트 파일 기준으로 찾는다 — 작업 위치(cwd)가 다른 폴더여도 같은 스크립트를 쓴다.
//    검사기가 없거나 못 돌면 ⚠ 로 건너뛴다. 어느 경우에도 errors 에 넣지 않는다.
{
  const citeCheck = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "check-inv-citations.mjs");
  if (!existsSync(citeCheck)) {
    console.error("⚠ [inv-cite/SKIP] scripts/check-inv-citations.mjs 가 없다 — INV 인용 경고를 건너뛴다.");
  } else {
    const cr = spawnSync(process.execPath, [citeCheck, "--root", ROOT], { cwd: ROOT, encoding: "utf-8" });
    if (cr.status === null || cr.status !== 0) {
      console.error("⚠ [inv-cite/SKIP] INV 인용 검사가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else {
      for (const line of (cr.stdout ?? "").split("\n")) if (line.startsWith("⚠ [inv-cite/")) console.error(line);
    }
  }
}


// 감지된 표면 신고(차단 아님). graph-stop 이 review 사인오프 판정에 쓴다.
// 이름 줄과 위치 줄을 따로 낸다. 이름 줄에 위치를 섞으면 그걸 읽는 옛 graph-stop 이 표면 이름을
// "authz@경로:줄" 로 통째로 읽어 require_reviewer 대조에 실패한다 — security-reviewer 요구가
// 조용히 사라진다(2026-08-30 실측). 줄을 나누면 옛 판본은 AT 줄을 그냥 무시한다.
for (const [label, entries] of detectedByProject) {
  console.log(`ℹ [risk-surface/DETECTED] ${label} — ${entries.map(([s]) => s).join(", ")}`);
  console.log(`ℹ [risk-surface/AT] ${label} — ${entries.map(([s, at]) => `${s}@${at}`).join(", ")}`);
}


// ── 보류 항목: `## 열린 항목` 아래의 것을 게이트 실패로 낸다.
//    실행을 막지 않는 것은 graph-stop 이 GATE_KIND 로 낮춰서 하는 일이고, 여기서는 신고만 한다.
//    **graph.mjs 가 먼저 붙어 있어야 한다** — 목록에 없는 카테고리는 무조건 차단이기 때문이다.
//    읽는 것은 줄 맨 앞 `blocks:` 하나뿐이고 나머지 본문은 파싱하지 않는다.
//
//    **projectDirs 를 쓰지 않는다.** 그 목록은 `src/` 가 있는 폴더만 세는데, 킥오프만 끝나고
//    코드가 아직 없는 프로젝트에도 보류 항목은 생긴다. 그때 조용히 건너뛰면 보류가 있는데
//    게이트에는 안 보이는 상태가 된다(dry run 에서 실제로 그랬다).
if (!QUICK) {
  const pendingRoot = join(ROOT, "projects");
  const pendingDirs = existsSync(pendingRoot)
    ? readdirSync(pendingRoot).map((n) => join(pendingRoot, n)).filter((p) => existsSync(join(p, "workspace", "PENDING.md")))
    : [];
  for (const projDir of pendingDirs) {
    const pendingFile = join(projDir, "workspace", "PENDING.md");
    const pendingLabel = relative(ROOT, projDir).split("\\").join("/");
    const openItems = [];
    let inOpen = false, item = null;
    const flushItem = () => { if (item) openItems.push(item); item = null; };
    for (const raw of readFileSync(pendingFile, "utf-8").replace(/\r\n/g, "\n").split("\n")) {
      const head = raw.match(/^##\s+(.*)$/);
      if (head) { flushItem(); inOpen = /열린/.test(head[1]); continue; }
      if (!inOpen) continue;
      const title = raw.match(/^-\s+\*\*(.+?)\*\*/);
      if (title) { flushItem(); item = { title: title[1].trim(), blocks: [] }; continue; }
      const blk = raw.match(/^[ \t]*blocks:[ \t]*(.*)$/);
      if (blk && item) item.blocks.push(...blk[1].split(",").map((x) => x.trim()).filter(Boolean));
    }
    flushItem();
    for (const it of openItems)
      errors.push(
        `[pending/BLOCKED] ${pendingLabel}/workspace/PENDING.md — ${it.title}` +
          (it.blocks.length ? ` (막는 노드: ${it.blocks.join("·")})` : " (막는 노드 없음)"),
      );
  }
}

// ── 결정층: 승격 미처리 · last_applied 미기록 (전체 실행 전용)
//    이 게이트는 쓰지 않는다 — 승격도 사이클 마감도 판단이 필요한 쓰기라 사람과 에이전트가 한다.
//    여기서 하는 일은 "처리 안 된 것이 대장에 남아 있다"를 신고하는 데까지다.
//
//    **lib 이 없거나 던져도 게이트가 죽지 않는다.** 부분 적용 상태에서 여기가 죽으면
//    편집도 턴 종료도 막힌다(2026-09-03 P3 에서 실제로 세션이 갇혔다). 건너뛴 것은 ⚠ 로
//    남기고, 붙었는지 여부는 scripts/check-cycle-policy.mjs 가 판정한다.
if (!QUICK) {
  let cyclePolicy = null;
  try { cyclePolicy = await import("./lib/cycle-policy.mjs"); } catch { /* 미적용 */ }
  if (!cyclePolicy) {
    console.error("⚠ [cycle/SKIP] gates/lib/cycle-policy.mjs 가 없다 — 승격 미처리·last_applied 검사를 건너뛴다.");
  } else {
    try {
      const cycleRoot = join(ROOT, "projects");
      const cycleDirs = existsSync(cycleRoot)
        ? readdirSync(cycleRoot).map((n) => join(cycleRoot, n)).filter((p) => existsSync(join(p, "workspace")))
        : [];
      for (const projDir of cycleDirs) {
        const label = relative(ROOT, projDir).split("\\").join("/");

        // ① 승격 미처리 — 2회 이상 쌓였는데 규칙도 안 되고 no-auto 사유도 없는 항목.
        const ledger = join(projDir, "workspace", "DECISION_CANDIDATES.md");
        if (existsSync(ledger)) {
          const { items } = cyclePolicy.readCandidatesText(readFileSync(ledger, "utf-8"));
          const { mustHandle, unreadable } = cyclePolicy.promotionPending(items);
          for (const it of mustHandle)
            errors.push(
              `[promotion/UNPROCESSED] ${label}/workspace/DECISION_CANDIDATES.md — '${it.title}' 이 ` +
                `${it.seen.length}개 사이클(${it.seen.join(", ")})에서 나왔는데 처리가 안 됐다. ` +
                `규칙으로 올리고 대장에서 빼거나, no-auto 에 사유를 적어라`,
            );
          // 어휘를 못 읽는 항목은 승격 자체가 불가능하다 — 실패시키지 않고 알린다.
          // (실패 방향은 언제나 승격하지 않는 쪽이다)
          for (const it of unreadable)
            console.error(
              `⚠ [promotion/UNREADABLE] ${label}/workspace/DECISION_CANDIDATES.md — '${it.title}' 은 ` +
                `${it.seen.length}회인데 scope 를 못 읽어(${it.badScope.join(", ") || "값 없음"}) 승격 대상이 못 된다.`,
            );
        }

        // ② last_applied 미기록 — 로그가 근거로 인용한 규칙 파일에 그 사이클이 안 적혀 있다.
        //    위생 판정(오래 안 쓰인 규칙 걷어내기)은 이 값이 실제로 쌓여야 만들 수 있다.
        const logDir = join(projDir, "workspace", "logs");
        if (existsSync(logDir)) {
          for (const lf of readdirSync(logDir).filter((n) => /^DECISION_LOG\..+\.md$/.test(n))) {
            const cid = lf.replace(/^DECISION_LOG\./, "").replace(/\.md$/, "");
            for (const id of cyclePolicy.readLogCitations(readFileSync(join(logDir, lf), "utf-8"))) {
              const found = [join(projDir, "docs", "policy", `${id}.md`), join(ROOT, "docs", "references", "policy", `${id}.md`)]
                .find((p) => existsSync(p));
              if (!found) {
                errors.push(`[cycle/LAST_APPLIED] ${label}/workspace/logs/${lf} — 근거로 적힌 규칙 '${id}' 의 파일이 없다`);
                continue;
              }
              const cur = (readFileSync(found, "utf-8").match(/^last_applied:[ \t]*(.*)$/m)?.[1] ?? "").trim();
              if (!cur.split(",").map((x) => x.trim()).includes(cid))
                errors.push(
                  `[cycle/LAST_APPLIED] ${relative(ROOT, found).split("\\").join("/")} — ` +
                    `${lf} 가 이 규칙을 근거로 썼는데 last_applied 에 '${cid}' 가 없다(현재: ${cur || "비어 있음"})`,
                );
            }
          }
        }
      }
    } catch (e) {
      console.error(`⚠ [cycle/SKIP] 결정층 검사가 던졌다 — ${e.message}. 나머지 게이트는 그대로 판정한다.`);
    }
  }
}


// ── 두 벌 동기화: 킷 규칙 문서(CLAUDE.md·스킬)의 Claude 쪽과 Codex 쪽이 어긋났나. (전체 실행 전용)
//    판정은 scripts/check-mirror-sync.mjs 한 자리에 있다 — 여기서 로직을 베끼지 않고 그것을 돌린다.
//    베끼면 치환 사전이 늘 때 한쪽만 늘고, 게이트와 검사가 다른 답을 낸다.
//
//    **--quick 에 넣지 않는다.** 편집마다 돌면 CLAUDE.md 를 고치는 순간 두 벌이 어긋난 상태가
//    되고, 그걸 푸는 유일한 길인 AGENTS.md 편집이 같은 게이트에 막힌다 — 게이트가 막으려던
//    일이 게이트 때문에 일어난다(2026-09-03 에 보류 신고로 같은 함정을 한 번 밟았다).
//
//    검사기가 없거나 못 돌면 죽지 않고 ⚠ 로 건너뛴다. 부분 적용 상태가 편집을 막지 않게.
if (!QUICK) {
  const mirrorCheck = join(ROOT, "scripts", "check-mirror-sync.mjs");
  if (!existsSync(mirrorCheck)) {
    console.error("⚠ [mirror/SKIP] scripts/check-mirror-sync.mjs 가 없다 — 두 벌 동기화 검사를 건너뛴다.");
  } else {
    // **--repo-only 로 부른다.** 그냥 부르면 검사기가 자기 프로브까지 돌리는데, 그중 하나가
    // run-gates 를 부른다 — 게이트→검사→게이트로 서로를 부르며 끝나지 않는다.
    // --repo-only 는 두 벌 대조만 하고 아무것도 실행하지 않는다.
    const mr = spawnSync(process.execPath, [mirrorCheck, "--repo-only"], { cwd: ROOT, encoding: "utf-8" });
    const mout = (mr.stdout ?? "") + "\n" + (mr.stderr ?? "");
    if (mr.status === null) {
      console.error("⚠ [mirror/SKIP] 두 벌 동기화 검사가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else if (mr.status !== 0) {
      // 검사기가 낸 줄을 그대로 올린다 — 어느 파일 몇 번째 줄인지가 그 줄에 있다.
      const drift = mout.split("\n").filter((l) => l.trim().startsWith("[mirror/"));
      if (drift.length) for (const line of drift) errors.push(line.trim());
      else errors.push("[mirror/DRIFT] 두 벌 동기화 검사가 실패했는데 이유 줄이 없다 — 'node scripts/check-mirror-sync.mjs' 로 직접 본다");
    }
  }
}

// ── 훅 배선: 보호 훅이 어느 작업 폴더에서도 도는가. (전체 실행 전용)
//    판정은 scripts/check-hooks.mjs 한 자리에 있다 — 여기서 로직을 베끼지 않고 그것을 돌린다.
//
//    **왜 게이트에 올리나.** 훅 실패는 non-blocking 이라 도구가 그대로 실행된다. 훅 명령이
//    상대 경로면 작업 폴더가 projects/<이름> 으로 옮겨가는 순간(npm 명령 하나면 그렇게 된다)
//    시크릿·보호 파일·위험 명령 차단과 편집 게이트와 Stop 훅이 **한꺼번에 조용히 꺼지는데
//    겉모습이 똑같다.** 2026-09-06 에 실제로 한 세션이 통째로 그 상태였고, 화면에 뜬 오류
//    줄을 사람이 알아봐서 잡혔다 — 그것 말고는 알아차릴 방법이 없었다.
//
//    **--wiring-only 로 부른다.** 그냥 부르면 검사기가 훅 프로세스를 오십 번 넘게 띄운다.
//    느린 게이트는 결국 빠지고, 그러면 이 자리를 다시 아무도 안 보게 된다.
//
//    **--quick 에 넣지 않는다.** 편집마다 돌 필요가 없다 — settings.json 은 보호 파일이라
//    편집으로 바뀌지 않고 사람이 직접 고칠 때만 바뀐다.
//
//    검사기가 없거나 못 돌면 죽지 않고 ⚠ 로 건너뛴다. 부분 적용 상태가 편집을 막지 않게.
if (!QUICK) {
  const hooksCheck = join(ROOT, "scripts", "check-hooks.mjs");
  if (!existsSync(hooksCheck)) {
    console.error("⚠ [hooks/SKIP] scripts/check-hooks.mjs 가 없다 — 훅 배선 검사를 건너뛴다.");
  } else {
    const hr = spawnSync(process.execPath, [hooksCheck, "--wiring-only"], { cwd: ROOT, encoding: "utf-8" });
    const hout = (hr.stdout ?? "") + "\n" + (hr.stderr ?? "");
    if (hr.status === null) {
      console.error("⚠ [hooks/SKIP] 훅 배선 검사가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else if (hr.status !== 0) {
      // 검사기가 낸 실패 줄(✗)을 그대로 올린다 — 무엇이 어떻게 어긋났는지가 그 줄에 있다.
      const bad = hout.split("\n").filter((l) => l.includes("✗")).map((l) => l.trim());
      if (bad.length) for (const line of bad) errors.push(`[hooks/WIRING] ${line.replace(/^✗\s*/, "")}`);
      else errors.push("[hooks/WIRING] 훅 배선 검사가 실패했는데 이유 줄이 없다 — 'node scripts/check-hooks.mjs' 로 직접 본다");
    }
  }
}

// ── 검사 등록부: scripts/check-*.mjs 가 자기 역할을 선언했고, 그 선언이 배선과 맞나. (전체 실행 전용)
//    판정은 scripts/check-registry.mjs 한 자리에 있다 — 여기서 로직을 베끼지 않고 그것을 돌린다.
//
//    **왜 게이트에 올리나.** 2026-09-14 에 검사 스물아홉 개의 호출처를 전부 훑었더니 게이트가
//    매번 부르는 것은 다섯이었다(client-server-import·cycle-policy·exempt-expiry·hooks·mirror-sync).
//    나머지 스물넷은 사람이 손으로 쳐야만 돈다. 그중 무엇이 "매번 돌아야 하는데 안 도는 것"이고
//    무엇이 "한 번 쓰고 끝난 도구"인지 파일만 봐서는 구별되지 않는다 — 그래서 검사를 만들었다는
//    기록(LESSONS.md 열다섯 군데)이 그 검사가 지금도 돈다는 뜻처럼 읽힌다.
//
//    **--changed 로 부른다.** 선언·배선 대조만 하는 게 아니라, 이번에 바뀐 하네스 파일을 지키는
//    on-change 검사까지 실제로 돌린다. 보통 0건이고 gates/ 를 고친 턴에만 한둘이 돈다.
//
//    **--quick 에 넣지 않는다.** 편집마다 하위 프로세스를 띄울 일이 아니다.
//
//    배선 대기(pending) 건수는 오류가 아니라 알림으로 올린다. 전부 오류로 띄우면 상수가 된
//    경고가 되어 아무도 안 본다 — 이 레포가 이미 두 번 겪은 모양이다.
//
//    검사기가 없거나 못 돌면 죽지 않고 ⚠ 로 건너뛴다. 부분 적용 상태가 편집을 막지 않게.
if (!QUICK) {
  const registryCheck = join(ROOT, "scripts", "check-registry.mjs");
  if (!existsSync(registryCheck)) {
    console.error("⚠ [registry/SKIP] scripts/check-registry.mjs 가 없다 — 검사 등록부를 건너뛴다.");
  } else {
    const rr = spawnSync(process.execPath, [registryCheck, "--changed"], { cwd: ROOT, encoding: "utf-8" });
    const rout = (rr.stdout ?? "") + "\n" + (rr.stderr ?? "");
    for (const line of rout.split("\n")) {
      if (line.startsWith("▦") || line.trim().startsWith("· check-")) console.error(line);
    }
    if (rr.status === null) {
      console.error("⚠ [registry/SKIP] 검사 등록부가 실행되지 않았다 — 나머지 게이트는 그대로 판정한다.");
    } else if (rr.status !== 0) {
      // 검사기가 낸 줄을 그대로 올린다 — 어느 파일이 무엇을 어겼는지가 그 줄에 있다.
      const bad = rout.split("\n").filter((l) => l.trim().startsWith("[registry/"));
      if (bad.length) for (const line of bad) errors.push(line.trim());
      else errors.push("[registry/FAIL] 검사 등록부가 실패했는데 이유 줄이 없다 — 'node scripts/check-registry.mjs' 로 직접 본다");
    }
  }
}

if (errors.length > 0) {
  console.error(
    `게이트 실패 ${errors.length}건. 새 기능 추가 금지, 아래 위반만 수정:\n` +
      errors.slice(0, 30).join("\n"),
  );
  process.exit(2);
}
// 무엇을 '돌렸는지'까지 말한다 — 통과 메시지가 검사 범위를 숨기면 안 돌린 것과 구별이 안 된다.
const n = projectDirs.length;
// 스택 판정도 같이 찍는다 — 게이트가 무엇을 가정하고 돌았는지 안 보이면 오판정이 조용히 지나간다.
// 여기 찍히는 건 게이트의 판정(next.config.* 존재) 하나다. scaffold 는 docs/tech-stack.md 의
// architectures/<이름>.md 링크로 따로 판정하므로, 이 줄이 둘의 일치까지 보장하지는 않는다.
const profiles = projectDirs.map((p) => `${relative(PROJECTS, p)}=${isNextProject(p) ? "nextjs-fsd" : "vite-fsd"}`);
console.log(
  `게이트 통과 (${fileCount}개 파일, ${n}개 프로젝트: ${profiles.join(", ")}` +
    (QUICK
      ? ", quick — tsc·test 는 안 돌림"
      : ` · tsc ${ranTsc}/${n} · test ${ranTest}/${n}` +
        (skippedTscTest.length ? ` · 건너뜀 ${skippedTscTest.join(",")}` : "")) +
    `)`,
);


