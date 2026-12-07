#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: .git/hooks/pre-push 에서 부른다(레포에 저장되지 않는 훅이라 배선 대조가 볼 수 없다). 2026-12-07 설치 — 훅이 지워졌으면 --install 로 다시 넣는다
//
// check-push-signoff.mjs — main 에 push 되는 커밋에 사인오프 안 된 배포 프로젝트 코드가 섞였으면 push 를 막는다.
//
// 왜 (2026-12-07): main 에 push 하면 Vercel 이 fankkuk·signal 을 바로 운영에 배포한다. 「사인오프는 모아도
// 되지만 운영 배포 전에는 반드시」가 규칙인데, 그것을 보는 검사가 없었다. 그래프의 「review 가 dirty 면
// deploy 차단」은 표시일 뿐 push 를 막지 않는다.
//
// 판정 — push 되는 범위(원격 sha..로컬 sha)에서 `projects/<p>/src/` 가 바뀐 배포 프로젝트마다:
//   그 커밋의 `projects/<p>/src/**` 로 사인오프 해시를 다시 떠서(graph-stop 의 hashNode 와 같은 방식:
//   경로 정렬, 경로+NUL+내용, 텍스트는 CRLF→LF, 이름이 _ 로 시작하는 파일 제외, sha256 앞 12자)
//   그 커밋의 `projects/<p>/workspace/review.md` 의 status: passed · basis 와 맞는지 본다.
//   - 작업 폴더가 아니라 **커밋 내용**으로 계산한다 — push 되는 것은 커밋이다. 커밋 안 된 파일로 사인오프를
//     적었으면 여기서 어긋나 막힌다(2026-12-06 「다른 세션의 미커밋 변경까지 통과로 찍힌다」를 기계가 잡는다).
//   - src 가 안 바뀐 프로젝트는 보지 않는다 — signal 만 고친 push 가 fankkuk 사인오프 때문에 막히지 않는다.
//   - 배포 프로젝트 = `projects/<p>/vercel.json` 이 있는 프로젝트.
//   - main 이 아닌 브랜치 push 는 보지 않는다.
//
// 사용:
//   pre-push:  node scripts/check-push-signoff.mjs --pre-push   (stdin 에 git 이 주는 ref 줄)
//   손으로:    node scripts/check-push-signoff.mjs --range <원격sha> <로컬sha>
//   시험:      node scripts/check-push-signoff.mjs --self-test
//   설치:      node scripts/check-push-signoff.mjs --install   (.git/hooks/pre-push 에 두 줄 — 아래 「설치」 절)
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ZERO = /^0+$/;

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf-8", maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "pipe"] });
}

/** cat-file --batch 로 여러 blob 을 한 번에 읽는다(파일마다 프로세스를 띄우면 1,600개에 28초). */
function readBlobs(cwd, specs) {
  return new Promise((res, rej) => {
    const p = spawn("git", ["cat-file", "--batch"], { cwd });
    const chunks = [];
    p.stdout.on("data", (c) => chunks.push(c));
    p.on("error", rej);
    p.on("close", () => {
      const buf = Buffer.concat(chunks);
      const out = [];
      let pos = 0;
      for (let i = 0; i < specs.length; i++) {
        const nl = buf.indexOf(0x0a, pos);
        const header = buf.subarray(pos, nl).toString();
        const size = Number(header.split(" ")[2]);
        if (header.endsWith("missing") || Number.isNaN(size)) return rej(new Error(`읽기 실패: ${specs[i]}`));
        out.push(buf.subarray(nl + 1, nl + 1 + size));
        pos = nl + 1 + size + 1;
      }
      res(out);
    });
    p.stdin.end(specs.join("\n") + "\n");
  });
}

const normalize = (buf) => (buf.subarray(0, 8000).includes(0) ? buf : Buffer.from(buf.toString("utf-8").split("\r\n").join("\n"), "utf-8"));

/** 커밋 sha 의 projects/<p>/src/** 사인오프 해시. */
export async function commitSrcHash(cwd, sha, proj) {
  const prefix = `projects/${proj}/`;
  const rels = git(cwd, ["ls-tree", "-r", "--name-only", sha, "--", `${prefix}src`])
    .split("\n")
    .filter(Boolean)
    .map((f) => f.slice(prefix.length))
    .filter((rel) => !rel.split("/").pop().startsWith("_"))
    .sort();
  if (rels.length === 0) return null;
  const blobs = await readBlobs(cwd, rels.map((rel) => `${sha}:${prefix}${rel}`));
  const h = createHash("sha256");
  rels.forEach((rel, i) => {
    h.update(rel + "\0");
    h.update(normalize(blobs[i]));
  });
  return h.digest("hex").slice(0, 12);
}

function deployProjects(cwd, sha) {
  return git(cwd, ["ls-tree", "--name-only", sha, "projects/"])
    .split("\n")
    .filter(Boolean)
    .map((p) => p.replace(/^projects\//, ""))
    .filter((p) => {
      try {
        git(cwd, ["cat-file", "-e", `${sha}:projects/${p}/vercel.json`]);
        return true;
      } catch {
        return false;
      }
    });
}

/** 범위를 검사해 문제 목록을 돌려준다. base 가 없으면(새 브랜치) 로컬 커밋 전체를 본다. */
export async function checkRange(cwd, base, head) {
  const problems = [];
  const notes = [];
  for (const p of deployProjects(cwd, head)) {
    const changed = base
      ? git(cwd, ["diff", "--name-only", base, head, "--", `projects/${p}/src`]).trim()
      : "(원격에 없는 브랜치 — 전부 본다)";
    if (!changed) {
      notes.push(`${p}: src 안 바뀜 — 건너뜀`);
      continue;
    }
    let review = "";
    try {
      review = git(cwd, ["show", `${head}:projects/${p}/workspace/review.md`]);
    } catch {
      problems.push(`${p}: 커밋에 workspace/review.md 가 없다`);
      continue;
    }
    const fm = review.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
    const status = fm.match(/^status:\s*(\S+)/m)?.[1];
    const basis = fm.match(/^basis:\s*(\w+)/m)?.[1];
    const hash = await commitSrcHash(cwd, head, p);
    if (status !== "passed") problems.push(`${p}: review.md status 가 passed 가 아니다 (${status ?? "없음"})`);
    else if (basis !== hash) problems.push(`${p}: 사인오프 basis ${basis ?? "없음"} ≠ push 되는 코드 ${hash} — 사인오프 뒤에 코드가 바뀌었거나, 커밋 안 된 파일로 사인오프를 적었다`);
    else notes.push(`${p}: 사인오프 일치 (${hash})`);
  }
  return { problems, notes };
}

async function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), "push-signoff-"));
  const results = [];
  const expect = (name, ok) => results.push({ name, ok });
  const g = (...a) => git(dir, a);
  const write = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const signoff = async (p) => {
    g("add", "-A");
    g("commit", "-q", "-m", "wip", "--allow-empty");
    const h = await commitSrcHash(dir, g("rev-parse", "HEAD").trim(), p);
    write(`projects/${p}/workspace/review.md`, `---\nproject: ${p}\nstatus: passed\nbasis: ${h}\nreviewers: [x]\n---\n`);
    g("add", "-A");
    g("commit", "-q", "-m", `signoff ${p}`);
    return g("rev-parse", "HEAD").trim();
  };
  try {
    g("init", "-q");
    g("config", "user.email", "t@t");
    g("config", "user.name", "t");
    g("config", "core.autocrlf", "false");
    for (const p of ["fa", "sg"]) {
      write(`projects/${p}/vercel.json`, "{}");
      write(`projects/${p}/src/a.ts`, "export const a = 1;\r\n");
      write(`projects/${p}/src/_skip.ts`, "무시");
    }
    write("projects/lib/src/x.ts", "배포 안 하는 프로젝트");
    await signoff("fa");
    const base = await signoff("sg");

    write("projects/fa/src/a.ts", "export const a = 2;\n");
    g("add", "-A");
    g("commit", "-q", "-m", "fa 코드만, 사인오프 없음");
    const unsigned = g("rev-parse", "HEAD").trim();
    let r = await checkRange(dir, base, unsigned);
    expect("사인오프 없는 fa 코드 변경을 막는다", r.problems.length === 1 && r.problems[0].startsWith("fa:"));

    const signed = await signoff("fa");
    r = await checkRange(dir, base, signed);
    expect("사인오프를 다시 적으면 통과한다", r.problems.length === 0);

    write("projects/fa/src/a.ts", "export const a = 3;\n");
    g("add", "-A");
    g("commit", "-q", "-m", "fa 다시 바꿈, 사인오프 없음");
    const faDirty = g("rev-parse", "HEAD").trim();
    write("projects/sg/src/a.ts", "export const a = 9;\n");
    g("add", "-A");
    g("commit", "-q", "-m", "sg 변경");
    const sgSigned = await signoff("sg");
    r = await checkRange(dir, faDirty, sgSigned);
    expect("signal 만 바뀐 push 는 fankkuk 사인오프와 무관하게 통과한다", r.problems.length === 0 && r.notes.some((n) => n.startsWith("fa: src 안 바뀜")));

    write("projects/fa/README.md", "문서만");
    g("add", "-A");
    g("commit", "-q", "-m", "문서만");
    r = await checkRange(dir, sgSigned, g("rev-parse", "HEAD").trim());
    expect("문서만 바뀐 push 는 통과한다", r.problems.length === 0);

    write("projects/fa/src/_skip.ts", "바뀜");
    g("add", "-A");
    g("commit", "-q", "-m", "_ 파일만");
    r = await checkRange(dir, faDirty, g("rev-parse", "HEAD").trim());
    expect("이름이 _ 로 시작하는 파일은 해시에서 빠진다(graph-stop 과 같다) — 단 fa 는 a=3 사인오프 없음이라 막힘", r.problems.length === 1);

    write("projects/lib/src/x.ts", "바뀜");
    g("add", "-A");
    g("commit", "-q", "-m", "배포 안 하는 프로젝트");
    const libOnly = g("rev-parse", "HEAD").trim();
    r = await checkRange(dir, g("rev-parse", "HEAD~1").trim(), libOnly);
    expect("vercel.json 없는 프로젝트는 보지 않는다", r.problems.length === 0);

    const crlf = await commitSrcHash(dir, base, "fa");
    expect("CRLF 로 저장된 파일도 LF 로 고쳐 계산한다(해시가 비어 있지 않다)", typeof crlf === "string" && crlf.length === 12);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

// ── 설치 ────────────────────────────────────────────────────────────────────
// 훅 파일(.git/hooks/pre-push)은 레포에 저장되지 않고, 모든 작업 폴더(worktree)·세션·Codex 가 같이 쓴다.
// 같은 훅에 guard-terms-branch 도 있다. 둘 다 git 이 주는 ref 줄을 표준 입력으로 읽는데, 표준 입력은 한 번 읽으면
// 끝이라 앞 검사가 다 읽으면 뒤 검사는 빈 입력을 받고 **조용히 통과**한다. 그래서:
//   ① 맨 앞에서 입력을 임시 파일에 받고 표준 입력을 그 파일로 바꾼다(exec <)
//   ② 이 검사는 그 파일을 따로 열어 읽는다(< "$PS_IN") — 표준 입력의 읽은 위치를 움직이지 않는다
//   ③ 뒤의 다른 검사는 표준 입력을 처음부터 그대로 읽는다
// 두 줄 다 「push-signoff」 표지를 달아, 다시 설치하면 지우고 새로 넣는다(중복 없음). 다른 줄은 손대지 않는다.
// 스크립트가 없는 작업 폴더(옛 커밋)에서는 건너뛰고 알린다 — guard-terms-branch 와 같은 처리.
export const HOOK_LINES = [
  `PS_IN="$(mktemp)"; trap 'rm -f "$PS_IN"' EXIT; cat > "$PS_IN"; exec < "$PS_IN"  # push-signoff: 입력을 받아 둔다`,
  `S="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/scripts/check-push-signoff.mjs"; if [ -f "$S" ]; then node "$S" --pre-push < "$PS_IN" || exit 1; else echo "[push-signoff] 검사 스크립트 없음 — 건너뜀: $S" >&2; fi  # push-signoff`,
];

export function install(repoDir) {
  const p = join(git(repoDir, ["rev-parse", "--path-format=absolute", "--git-path", "hooks"]).trim(), "pre-push");
  const prev = existsSync(p) ? readFileSync(p, "utf-8").replace(/\r\n/g, "\n") : "#!/bin/sh\n";
  const lines = prev.split("\n").filter((l) => !l.includes("push-signoff"));
  const shebang = lines[0]?.startsWith("#!") ? lines.shift() : "#!/bin/sh";
  const rest = lines.join("\n").replace(/^\s+|\s+$/g, "");
  writeFileSync(p, `${shebang}\n${HOOK_LINES.join("\n")}\n${rest ? `${rest}\n` : ""}`);
  try {
    chmodSync(p, 0o755);
  } catch {
    /* 윈도우 */
  }
  return p;
}

/** 설치 시험: 임시 레포에 가짜 검사 둘을 두고, 설치한 훅을 실제로 sh 로 돌려 둘 다 같은 입력을 받는지 본다. */
export function installTest() {
  const results = [];
  const expect = (name, ok, detail = "") => results.push({ name, ok, detail });
  const dir = mkdtempSync(join(tmpdir(), "push-install-"));
  try {
    git(dir, ["init", "-q"]);
    mkdirSync(join(dir, "scripts"), { recursive: true });
    const recorder = (name, exitCode) =>
      `import { readFileSync, writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(join(dir, `${name}.txt`))}, readFileSync(0, "utf-8"));\nprocess.exit(${exitCode});\n`;
    writeFileSync(join(dir, "scripts", "guard-terms-branch.mjs"), recorder("guard", 0));
    const hookPath = join(git(dir, ["rev-parse", "--path-format=absolute", "--git-path", "hooks"]).trim(), "pre-push");
    mkdirSync(dirname(hookPath), { recursive: true });
    // 지금 레포와 같은 모양: 약관 검사 줄이 먼저 있다
    writeFileSync(hookPath, `#!/bin/sh\nG="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/scripts/guard-terms-branch.mjs"; if [ -f "$G" ]; then node "$G" --pre-push || exit 1; fi\n`);
    const input = "refs/heads/main aaa refs/heads/main bbb\n";
    const fire = () => spawnSync("sh", [hookPath], { cwd: dir, input, encoding: "utf-8" });
    const read = (n) => (existsSync(join(dir, `${n}.txt`)) ? readFileSync(join(dir, `${n}.txt`), "utf-8") : null);
    const clear = () => { for (const n of ["guard", "signoff"]) rmSync(join(dir, `${n}.txt`), { force: true }); };

    writeFileSync(join(dir, "scripts", "check-push-signoff.mjs"), recorder("signoff", 0));
    install(dir);
    install(dir); // 두 번 설치해도 한 벌
    const text = readFileSync(hookPath, "utf-8");
    expect("I1 다시 설치해도 줄이 겹치지 않는다", text.split("\n").filter((l) => l.includes("push-signoff")).length === 2);
    expect("I2 약관 검사 줄은 그대로 남는다", text.includes("guard-terms-branch.mjs"));
    clear();
    const r1 = fire();
    expect("I3 두 검사가 같은 입력을 받는다(뒤 검사가 빈 입력을 받지 않는다)", read("signoff") === input && read("guard") === input, `signoff=${JSON.stringify(read("signoff"))} guard=${JSON.stringify(read("guard"))}`);
    expect("I4 둘 다 통과하면 push 진행(exit 0)", r1.status === 0, `exit ${r1.status}`);

    writeFileSync(join(dir, "scripts", "check-push-signoff.mjs"), recorder("signoff", 1));
    clear();
    const r2 = fire();
    expect("I5 사인오프 검사가 거부하면 push 거부(exit 1)", r2.status === 1, `exit ${r2.status}`);

    rmSync(join(dir, "scripts", "check-push-signoff.mjs"));
    clear();
    const r3 = fire();
    expect("I6 스크립트가 없는 작업 폴더면 알리고 건너뛴다 — 약관 검사는 그대로 돈다", r3.status === 0 && r3.stderr.includes("검사 스크립트 없음") && read("guard") === input, `exit ${r3.status}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const cwd = git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
  const t0 = performance.now();
  const ms = () => `${Math.round(performance.now() - t0)}ms`;
  if (process.argv.includes("--install")) {
    console.log(`설치: ${install(cwd)}`);
    process.exit(0);
  }
  if (process.argv.includes("--self-test")) {
    const results = [...(await selfTest()), ...installTest()];
    for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
    process.exit(failed === 0 ? 0 : 1);
  }
  let ranges = [];
  if (process.argv.includes("--range")) {
    const i = process.argv.indexOf("--range");
    ranges.push({ base: process.argv[i + 1], head: process.argv[i + 2] });
  } else if (process.argv.includes("--pre-push")) {
    const input = readFileSync(0, "utf-8");
    for (const line of input.split("\n").filter(Boolean)) {
      const [, localSha, remoteRef, remoteSha] = line.trim().split(/\s+/);
      if (remoteRef !== "refs/heads/main" || ZERO.test(localSha)) continue;
      ranges.push({ base: ZERO.test(remoteSha) ? null : remoteSha, head: localSha });
    }
  } else {
    console.error("사용: --pre-push | --range <원격sha> <로컬sha> | --self-test");
    process.exit(2);
  }
  let failed = false;
  for (const { base, head } of ranges) {
    const { problems, notes } = await checkRange(cwd, base, head);
    for (const n of notes) console.error(`[push-signoff] ${n}`);
    for (const p of problems) console.error(`[push-signoff] 막음 — ${p}`);
    if (problems.length) failed = true;
  }
  console.error(`[push-signoff] ${failed ? "push 거부" : "통과"} (${ms()})`);
  process.exit(failed ? 1 : 0);
}
