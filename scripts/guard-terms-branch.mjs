#!/usr/bin/env node
//
// guard-terms-branch.mjs — 시행일 전 약관 브랜치(fankkuk-terms-*)의 커밋이 다른 브랜치에 딸려 가지 않게 막는다.
//
// 왜: 약관 개정은 공지 7일 뒤 시행이라, 개정 코드는 시행일까지 브랜치에만 둔다(fankkuk DECISIONS 2026-12-04,
// 카드 fankkuk-20261204-4-d1 「시행일에 합쳐」). 사이트에는 날짜로 판을 바꾸는 기능이 없어서, 그 커밋이
// main 에 들어가 push 되는 순간 공지 전에 새 약관이 보인다. 세션 여럿이 같은 레포를 쓰므로 사람의 주의로는 못 막는다.
//
// 쓰임 (.git/hooks 에서 부른다 — 설치: node scripts/guard-terms-branch.mjs --install):
//   pre-push   : node scripts/guard-terms-branch.mjs --pre-push   (stdin = git 이 주는 「로컬ref 로컬sha 원격ref 원격sha」 줄)
//                약관 브랜치가 아닌 곳으로 보내는 커밋에 「아직 main 에 없는 약관 커밋」이 들어 있으면 거부(종료 1).
//   post-merge : node scripts/guard-terms-branch.mjs --post-merge (지금 HEAD 를 본다, 막지는 못하고 크게 경고)
// 시행일에 일부러 합칠 때만: FANKKUK_TERMS_MERGE=1 git push ...
// 약관 커밋이 main 에 들어가고 나면 「아직 main 에 없는 약관 커밋」이 0개가 되어 이 검사는 저절로 아무것도 안 한다.
// 못 잡는 것: cherry-pick(커밋 해시가 새로 생긴다).

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const tryGit = (...args) => {
  try {
    return { ok: true, out: git(...args) };
  } catch {
    return { ok: false, out: "" };
  }
};

const TERMS_PREFIX = "fankkuk-terms-";
const MAIN = "refs/remotes/origin/main";

export function pendingTermsCommits() {
  const refs = tryGit("for-each-ref", "--format=%(refname)", `refs/heads/${TERMS_PREFIX}*`, `refs/remotes/origin/${TERMS_PREFIX}*`).out
    .split("\n")
    .filter(Boolean);
  const base = tryGit("rev-parse", "--verify", "-q", MAIN).ok ? MAIN : "refs/heads/main";
  const set = new Set();
  for (const r of refs) for (const c of tryGit("rev-list", r, `^${base}`).out.split("\n").filter(Boolean)) set.add(c);
  return [...set];
}

export function leakedInto(sha, pending) {
  return pending.filter((c) => c !== sha ? tryGit("merge-base", "--is-ancestor", c, sha).ok : true);
}

const isTermsRef = (ref) => ref.replace(/^refs\/heads\//, "").startsWith(TERMS_PREFIX);
const ZERO = /^0+$/;
const short = (cs) => cs.map((c) => `  ${tryGit("log", "-1", "--format=%h %s", c).out}`).join("\n");

function prePush(stdin) {
  if (process.env.FANKKUK_TERMS_MERGE === "1") {
    console.error("[guard-terms-branch] FANKKUK_TERMS_MERGE=1 — 약관 브랜치 커밋이 섞인 push 를 허용한다(시행일 병합).");
    return 0;
  }
  const pending = pendingTermsCommits();
  if (pending.length === 0) return 0;
  let bad = 0;
  for (const line of stdin.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [, localSha, remoteRef] = line.split(/\s+/);
    if (!localSha || ZERO.test(localSha) || !remoteRef || isTermsRef(remoteRef)) continue;
    const leaked = leakedInto(localSha, pending);
    if (leaked.length > 0) {
      bad++;
      console.error(
        `[guard-terms-branch] push 거부 — ${remoteRef} 에 시행일 전 약관 브랜치 커밋 ${leaked.length}개가 들어 있다:\n${short(leaked)}\n` +
          "  약관 개정은 시행일에만 main 에 합친다(fankkuk DECISIONS 2026-12-04). 이 브랜치에서 그 커밋을 빼고 다시 push 한다.\n" +
          "  시행일에 일부러 합치는 경우에만: FANKKUK_TERMS_MERGE=1 git push ...",
      );
    }
  }
  return bad > 0 ? 1 : 0;
}

function postMerge() {
  const head = tryGit("symbolic-ref", "-q", "--short", "HEAD").out;
  if (head && head.startsWith(TERMS_PREFIX)) return 0;
  const sha = tryGit("rev-parse", "HEAD").out;
  const leaked = leakedInto(sha, pendingTermsCommits());
  if (leaked.length > 0) {
    console.error(
      `\n[guard-terms-branch] 경고 — 방금 합친 결과(${head || "HEAD"})에 시행일 전 약관 브랜치 커밋 ${leaked.length}개가 들어왔다:\n${short(leaked)}\n` +
        "  이대로는 push 가 거부된다. 합치기를 되돌린다: git reset --hard ORIG_HEAD (남의 미커밋 변경이 없는지 먼저 git status)\n",
    );
  }
  return 0;
}

function install() {
  const dir = git("rev-parse", "--git-path", "hooks");
  // 훅은 작업 폴더(worktree) 모두가 같이 쓴다. 스크립트는 레포 본 폴더(.git 이 있는 곳)에서 찾는다 —
  // 다른 작업 폴더는 이 파일이 없는 옛 커밋에 있을 수 있다(약관 브랜치 폴더가 그렇다).
  // 스크립트가 없으면 검사를 건너뛰고 알린다 — 관계없는 push 를 전부 막지 않는다.
  const find = 'G="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/scripts/guard-terms-branch.mjs"; ';
  const lines = {
    "pre-push": `${find}if [ -f "$G" ]; then node "$G" --pre-push || exit 1; else echo "[guard-terms-branch] 검사 스크립트 없음 — 건너뜀: $G" >&2; fi`,
    "post-merge": `${find}if [ -f "$G" ]; then node "$G" --post-merge; fi`,
  };
  for (const [name, line] of Object.entries(lines)) {
    const p = join(dir, name);
    const prev = existsSync(p) ? readFileSync(p, "utf8") : "#!/bin/sh\n";
    const kept = prev.split("\n").filter((l) => !l.includes("guard-terms-branch")).join("\n");
    writeFileSync(p, `${kept.replace(/\s*$/, "\n")}${line}\n`);
    try {
      chmodSync(p, 0o755);
    } catch {}
    console.log(`설치: ${p}`);
  }
  return 0;
}

const mode = process.argv[2];
if (mode === "--pre-push") process.exit(prePush(readFileSync(0, "utf8")));
else if (mode === "--post-merge") process.exit(postMerge());
else if (mode === "--install") process.exit(install());
else if (mode === "--list") {
  console.log(short(pendingTermsCommits()) || "(main 에 없는 약관 커밋 없음)");
} else {
  console.error("사용: --install | --pre-push | --post-merge | --list");
  process.exit(2);
}
