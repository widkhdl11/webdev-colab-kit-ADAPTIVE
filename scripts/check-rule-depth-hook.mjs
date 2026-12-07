#!/usr/bin/env node
// @check-role: manual
// @check-why-manual: 보호 파일(settings.json) 패치를 붙이기 전후에 사람이 판정할 때 쓴다 — 붙인 뒤에는 훅 자체가 매번 돈다
//
// check-rule-depth-hook.mjs — 「적용 깊이」 편집 훅이 settings.json 에 붙었는지, 붙은 명령이 실제로
// 위반을 잡는지 본다. 패치 docs/references/pending-patches/2026-12-07-rule-depth-hook.md 의 판정용.
// 붙이기 전에는 실패하고, 붙인 뒤에는 통과해야 한다.
//
// settings.json 에 적힌 명령을 **그대로** 실행한다 — 등록만 보고 통과시키면 경로가 틀린 훅도 통과한다.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const expect = (name, ok, detail = "") => results.push({ name, ok, detail });

const settings = JSON.parse(readFileSync(join(ROOT, ".claude", "settings.json"), "utf-8"));
const groups = settings?.hooks?.PostToolUse ?? [];
let command = null;
let matcher = "";
for (const g of groups) {
  for (const h of g.hooks ?? []) {
    if (typeof h.command === "string" && h.command.includes("check-rule-depth-on-edit.mjs")) {
      command = h.command;
      matcher = g.matcher ?? "";
    }
  }
}
expect("H1 settings.json 의 편집 뒤 훅에 적용 깊이 검사가 있다", command !== null);
const covers = (tool) => new RegExp(`^(?:${matcher})$`).test(tool);
expect("H2 그 훅이 Write 와 Edit 둘 다에 걸린다", command !== null && covers("Write") && covers("Edit"), `matcher: ${matcher}`);

const dir = mkdtempSync(join(tmpdir(), "rule-depth-hook-"));
try {
  const mem = join(dir, "memory");
  mkdirSync(mem);
  const memo = (body) => `---\nname: x\nmetadata:\n  type: feedback\n---\n\n${body}\n`;
  const bad = join(mem, "planted-no-depth.md");
  const good = join(mem, "planted-good.md");
  writeFileSync(bad, memo("깊이 줄을 일부러 뺀 메모"));
  writeFileSync(good, memo("적용 깊이: 전부\n늘리는 절차: 없음"));
  const fire = (file) =>
    command === null
      ? null
      : spawnSync(command, {
          shell: true,
          cwd: ROOT,
          input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: file } }),
          env: { ...process.env, RULE_DEPTH_MEMORY_DIR: mem },
          encoding: "utf-8",
        });
  const r1 = fire(bad);
  expect(
    "H3 깊이 줄을 뺀 메모를 심으면 훅이 exit 2 로 잡는다",
    r1 !== null && r1.status === 2 && r1.stderr.includes("planted-no-depth.md"),
    r1 ? `exit ${r1.status}` : "훅 없음",
  );
  const r2 = fire(good);
  expect("H4 깊이 줄이 맞는 메모는 통과한다", r2 !== null && r2.status === 0, r2 ? `exit ${r2.status}` : "훅 없음");
  const r3 = fire(join(ROOT, "README.md"));
  expect("H5 규칙·메모가 아닌 파일은 조용히 통과한다", r3 !== null && r3.status === 0 && r3.stderr.trim() === "", r3 ? `exit ${r3.status}` : "훅 없음");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

for (const r of results) console.log(`${r.ok ? "통과" : "실패"} — ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? `\n전부 통과 (${results.length}개)` : `\n실패 ${failed}건`);
process.exit(failed === 0 ? 0 : 1);
