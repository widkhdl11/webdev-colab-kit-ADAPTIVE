#!/usr/bin/env node
// @check-role: standing
//
// check-rule-depth.mjs — 규칙마다 「적용 깊이」 줄이 있고, 그 값이 CLAUDE.md 표의 행 이름인지 본다.
//
// 왜 (2026-12-07): 사고 뒤에 붙은 디자인 규칙 18건 중 7건이 어느 깊이의 작업에 걸리는지 적혀 있지
// 않아, 큰 재배치용 절차(전 상태 캡처·검토 60여 항목 등)가 문구 하나 고치는 작업에도 걸렸다.
// 사용자 「단순 디자인만 바꾸는것도 왜 이렇게 오래 걸려?」. 그래서 규칙을 추가할 때 적용 깊이를
// 같이 적고, 없으면 추가하지 않기로 했다.
//
// 행 이름은 이 파일에 적지 않는다 — CLAUDE.md 「표면별 판단」 표 첫 칸의 굵은 글씨를 읽는다.
// 표의 행이 바뀌면 이 검사도 같이 바뀐다. 표 밖의 낱말은 `전부`(모든 작업) 하나뿐이다.
//
// 대상: `.claude/rules/*.md` 전부, 그리고 메모리 폴더의 `type: feedback` 메모.
// 메모리 폴더는 레포 밖이다(~/.claude/projects/<레포 경로를 - 로 이은 이름>/memory).
// 없으면 그 사실을 말하고 규칙 파일만 본다 — 다른 컴퓨터에서 레포만 받은 경우.
//
// 사용:
//   node scripts/check-rule-depth.mjs                 전부 검사
//   node scripts/check-rule-depth.mjs --file <경로>   파일 하나만(대상이 아니면 통과)
//   node scripts/check-rule-depth.mjs --self-test     위반을 심은 임시 폴더로 검사가 실제로 잡는지 본다
//   --memory-dir <경로> 로 메모리 폴더를 바꿀 수 있다.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVERY = "전부";
const TABLE_HEADER = /^\|\s*이번 diff가 닿는 것\s*\|/;
const DEPTH_LINE = /^적용 깊이:\s*(.+)$/m;

/** CLAUDE.md 의 표면별 판단 표에서 행 이름(첫 칸의 굵은 글씨)을 읽는다. */
export function readRowNames(claudeMdText) {
  const lines = claudeMdText.split(/\r?\n/);
  const start = lines.findIndex((l) => TABLE_HEADER.test(l));
  if (start < 0) return [];
  const names = [];
  for (let i = start + 2; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("|")) break;
    const firstCell = line.split("|")[1] ?? "";
    const bold = firstCell.match(/\*\*(.+?)\*\*/);
    if (bold) names.push(bold[1].trim());
  }
  return names;
}

/** 메모리 폴더 기본 위치: 레포 절대경로의 : \ / 를 - 로 바꾼 이름. */
export function defaultMemoryDir(root = ROOT) {
  const slug = root.replace(/[:\\/]/g, "-");
  return join(homedir(), ".claude", "projects", slug, "memory");
}

function isFeedbackMemo(text) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return Boolean(fm && /^\s*type:\s*feedback\s*$/m.test(fm[1]));
}

// 절차를 늘리는 규칙이 「전부」에 걸리면 사용자 확인(결정 카드)이 있어야 한다 (2026-12-07 사용자 결정, 카드 d2).
// 낱말로만 가르면 오탐이 많아(「절차를 줄이자」 메모도 「돌려」에 걸림) 쓰는 쪽이 `늘리는 절차:` 로 밝히고,
// 낱말 검사는 「없음」이라 적었는데 절차 낱말이 있을 때 경고만 낸다.
const PROC_LINE = /^늘리는 절차:\s*(.+)$/m;
const CONFIRM_LINE = /^확인:\s*(\S+)/m;
const PROC_WORDS = /캡처|스크린샷|찍(는다|어)|시안을? (만들|뽑)|리뷰어|reviewer|검색(한다|해서)|찾는다|돌린다|돌려|Playwright|확인받/g;
const NONE = "없음";

/** 결정 이력에서 승인된 카드 id 집합. 답이 「보류·아니·거부」로 시작하면 승인이 아니다. */
export function loadApprovedCards(root) {
  const approved = new Set();
  const projects = join(root, "projects");
  if (!existsSync(projects)) return approved;
  for (const p of readdirSync(projects)) {
    const f = join(projects, p, "report", "decisions-history.jsonl");
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf-8").split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (o.status === "답변됨" && typeof o.answer === "string" && !/^(보류|아니|거부)/.test(o.answer.trim())) approved.add(o.id);
      } catch {
        /* 깨진 줄은 승인 근거가 아니다 */
      }
    }
  }
  return approved;
}

/** 파일 하나를 본다. 문제가 없으면 null, 있으면 사람이 읽을 한 줄. warnings 배열에 경고를 넣는다. */
export function checkText(text, rowNames, approvedCards = new Set(), warnings = []) {
  const m = text.match(DEPTH_LINE);
  if (!m) return "「적용 깊이:」 줄이 없다";
  const values = m[1]
    .replace(/\([^)]*\)/g, "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v !== "");
  if (values.length === 0) return "「적용 깊이:」 값이 비었다";
  const allowed = new Set([...rowNames, EVERY]);
  const unknown = values.filter((v) => !allowed.has(v));
  if (unknown.length > 0) return `표에 없는 행 이름: ${unknown.join(", ")}`;
  const proc = text.match(PROC_LINE);
  if (!proc) return "「늘리는 절차:」 줄이 없다 — 늘리는 절차가 없으면 「없음」";
  const procValue = proc[1].trim();
  if (procValue === NONE) {
    const body = text.replace(DEPTH_LINE, "").replace(PROC_LINE, "");
    const words = [...new Set(body.match(PROC_WORDS) ?? [])];
    if (words.length > 0) warnings.push(`「늘리는 절차: 없음」인데 절차 낱말이 있다: ${words.join(", ")} — 맞는지 한 번 본다`);
    return null;
  }
  if (values.includes(EVERY)) {
    const c = text.match(CONFIRM_LINE);
    if (!c) return `절차를 늘리는 규칙(「${procValue}」)이 「전부」에 걸려 있는데 「확인: <결정 카드 번호>」 줄이 없다`;
    if (!approvedCards.has(c[1])) return `「확인: ${c[1]}」 — 그 결정 카드가 이력에 없거나 승인되지 않았다`;
  }
  return null;
}

/** 검사 대상 파일 목록. */
export function listTargets(root, memoryDir) {
  const out = [];
  const rulesDir = join(root, ".claude", "rules");
  if (existsSync(rulesDir)) {
    for (const f of readdirSync(rulesDir)) if (f.endsWith(".md")) out.push(join(rulesDir, f));
  }
  if (memoryDir && existsSync(memoryDir)) {
    for (const f of readdirSync(memoryDir)) {
      if (!f.endsWith(".md") || f === "MEMORY.md") continue;
      const p = join(memoryDir, f);
      if (isFeedbackMemo(readFileSync(p, "utf-8"))) out.push(p);
    }
  }
  return out;
}

/** 이 파일이 검사 대상인가(규칙 폴더의 md 이거나, 메모리 폴더의 feedback 메모). */
export function isTarget(filePath, root, memoryDir) {
  const abs = resolve(filePath);
  if (!abs.endsWith(".md") || !existsSync(abs)) return false;
  const rel = relative(join(root, ".claude", "rules"), abs);
  if (!rel.startsWith("..") && !rel.includes("\\") && !rel.includes("/")) return true;
  if (memoryDir) {
    const relMem = relative(memoryDir, abs);
    if (!relMem.startsWith("..") && basename(abs) !== "MEMORY.md") {
      return isFeedbackMemo(readFileSync(abs, "utf-8"));
    }
  }
  return false;
}

/** 전체 또는 파일 하나를 검사해 문제 목록을 돌려준다. */
export function run({ root = ROOT, memoryDir = defaultMemoryDir(root), file } = {}) {
  const claudeMd = join(root, "CLAUDE.md");
  const rowNames = existsSync(claudeMd) ? readRowNames(readFileSync(claudeMd, "utf-8")) : [];
  const notes = [];
  if (rowNames.length === 0) {
    return { problems: [`CLAUDE.md 에서 「이번 diff가 닿는 것」 표의 행 이름을 못 읽었다`], rowNames, checked: 0, notes };
  }
  let targets;
  if (file) {
    targets = isTarget(file, root, memoryDir) ? [resolve(file)] : [];
  } else {
    if (!existsSync(memoryDir)) notes.push(`메모리 폴더가 없어 규칙 파일만 봤다: ${memoryDir}`);
    targets = listTargets(root, memoryDir);
  }
  const problems = [];
  const approved = loadApprovedCards(root);
  for (const p of targets) {
    const warnings = [];
    const why = checkText(readFileSync(p, "utf-8"), rowNames, approved, warnings);
    if (why) problems.push(`${p} — ${why}`);
    for (const w of warnings) notes.push(`경고: ${p} — ${w}`);
  }
  return { problems, rowNames, checked: targets.length, notes };
}

/** 위반을 심은 임시 폴더로, 검사가 실제로 잡는지와 정상 파일을 통과시키는지 본다. */
export function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), "rule-depth-"));
  const results = [];
  const expect = (name, ok) => results.push({ name, ok });
  try {
    const mem = join(dir, "memory");
    mkdirSync(join(dir, ".claude", "rules"), { recursive: true });
    mkdirSync(mem);
    writeFileSync(
      join(dir, "CLAUDE.md"),
      [
        "| 이번 diff가 닿는 것 | 붙는 절차 | 왜 |",
        "|---|---|---|",
        "| **가벼운 행** — 설명 | a | b |",
        "| **무거운 행** — 설명 | a | b |",
        "",
      ].join("\n"),
    );
    const memo = (body) => `---\nname: x\nmetadata:\n  type: feedback\n---\n\n${body}\n`;
    const hist = join(dir, "projects", "p", "report");
    mkdirSync(hist, { recursive: true });
    writeFileSync(
      join(hist, "decisions-history.jsonl"),
      [
        JSON.stringify({ id: "card-ok", status: "답변됨", answer: "추천대로" }),
        JSON.stringify({ id: "card-held", status: "답변됨", answer: "보류" }),
      ].join("\n") + "\n",
    );
    const N = "\n늘리는 절차: 없음";
    writeFileSync(join(dir, ".claude", "rules", "good.md"), `규칙\n\n적용 깊이: 무거운 행${N}\n`);
    writeFileSync(join(dir, ".claude", "rules", "missing.md"), "규칙인데 깊이 줄이 없다\n");
    writeFileSync(join(mem, "good.md"), memo(`적용 깊이: 가벼운 행, 무거운 행(설명은 괄호 안)${N}`));
    writeFileSync(join(mem, "every.md"), memo(`적용 깊이: 전부${N}`));
    writeFileSync(join(mem, "unknown.md"), memo(`적용 깊이: 없는 행${N}`));
    writeFileSync(join(mem, "no-proc-line.md"), memo("적용 깊이: 전부"));
    writeFileSync(join(mem, "proc-every-noconfirm.md"), memo("적용 깊이: 전부\n늘리는 절차: 매번 캡처"));
    writeFileSync(join(mem, "proc-every-ok.md"), memo("적용 깊이: 전부\n늘리는 절차: 매번 캡처\n확인: card-ok"));
    writeFileSync(join(mem, "proc-every-held.md"), memo("적용 깊이: 전부\n늘리는 절차: 매번 캡처\n확인: card-held"));
    writeFileSync(join(mem, "proc-every-ghost.md"), memo("적용 깊이: 전부\n늘리는 절차: 매번 캡처\n확인: card-none"));
    writeFileSync(join(mem, "proc-row.md"), memo("적용 깊이: 무거운 행\n늘리는 절차: 매번 캡처"));
    writeFileSync(join(mem, "none-but-word.md"), memo(`화면을 캡처한다\n적용 깊이: 전부${N}`));
    writeFileSync(join(mem, "MEMORY.md"), "- 색인\n");
    writeFileSync(join(mem, "user-note.md"), "---\nname: y\nmetadata:\n  type: user\n---\n깊이 줄 없음\n");

    const all = run({ root: dir, memoryDir: mem });
    const flagged = (name) => all.problems.some((p) => p.includes(name));
    expect("표에서 행 이름 둘을 읽는다", all.rowNames.join("|") === "가벼운 행|무거운 행");
    expect("깊이 줄이 없는 규칙을 잡는다", flagged("missing.md"));
    expect("표에 없는 행 이름을 잡는다", flagged("unknown.md"));
    expect("정상 규칙·메모·「전부」+없음은 통과", !flagged("good.md") && !flagged("every.md"));
    expect("색인(MEMORY.md)과 feedback 아닌 메모는 보지 않는다", !flagged("MEMORY.md") && !flagged("user-note.md"));
    expect("「늘리는 절차:」 줄이 없으면 잡는다", flagged("no-proc-line.md"));
    expect("절차를 늘리는 「전부」 규칙에 확인이 없으면 잡는다", flagged("proc-every-noconfirm.md"));
    expect("승인된 카드로 확인하면 통과", !flagged("proc-every-ok.md"));
    expect("보류된 카드로는 통과하지 못한다", flagged("proc-every-held.md"));
    expect("이력에 없는 카드 번호로는 통과하지 못한다", flagged("proc-every-ghost.md"));
    expect("특정 행에만 걸린 절차 규칙은 확인 없이 통과", !flagged("proc-row.md"));
    expect("「없음」인데 절차 낱말이 있으면 실패 대신 경고", !flagged("none-but-word.md") && all.notes.some((n) => n.includes("none-but-word.md")));
    expect("문제는 정확히 여섯(깊이 줄 없음·없는 행·절차 줄 없음·확인 없음·보류 카드·없는 카드)", all.problems.length === 6);

    const one = run({ root: dir, memoryDir: mem, file: join(mem, "unknown.md") });
    expect("--file 로 위반 메모 하나를 잡는다", one.problems.length === 1);
    const outside = run({ root: dir, memoryDir: mem, file: join(dir, "CLAUDE.md") });
    expect("대상 밖 파일은 검사하지 않는다", outside.checked === 0 && outside.problems.length === 0);

    writeFileSync(join(dir, "CLAUDE.md"), "표가 없다\n");
    const noTable = run({ root: dir, memoryDir: mem });
    expect("표를 못 읽으면 실패한다(조용히 통과하지 않는다)", noTable.problems.length === 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const argValue = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  if (process.argv.includes("--self-test")) {
    const results = selfTest();
    for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
    process.exit(failed === 0 ? 0 : 1);
  }
  const memoryDir = argValue("memory-dir") ?? defaultMemoryDir();
  const { problems, rowNames, checked, notes } = run({ memoryDir, file: argValue("file") });
  for (const n of notes) console.log(n);
  if (problems.length > 0) {
    console.error(`적용 깊이 검사 실패 ${problems.length}건 (본 파일 ${checked}개)`);
    for (const p of problems) console.error(`- ${p}`);
    console.error(`쓸 수 있는 값: ${[...rowNames, EVERY].join(", ")}`);
    process.exit(1);
  }
  console.log(`적용 깊이 검사 통과 — 본 파일 ${checked}개`);
}
