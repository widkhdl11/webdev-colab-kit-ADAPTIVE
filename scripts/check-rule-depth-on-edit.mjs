#!/usr/bin/env node
// @check-role: standing
// 위반 심기: scripts/check-rule-depth-hook.mjs 가 깊이 줄을 뺀 메모를 심어 이 훅이 exit 2 로 잡는지 본다(판정 본체는 check-rule-depth.mjs --self-test).
//
// check-rule-depth-on-edit.mjs — 편집 훅(PostToolUse)이 부르는 쪽. 고친 파일이 규칙 파일이나
// feedback 메모면 「적용 깊이」 줄을 바로 검사한다. 검사 본체는 check-rule-depth.mjs 다.
//
// 따로 있는 이유: 훅은 페이로드를 stdin 으로 받고, check-rule-depth.mjs 는 사람이 손으로도 부른다.
// 한 파일이 두 호출 규약을 들면 어느 쪽으로 불렸는지에 따라 동작이 갈린다(check-hooks-on-edit 와 같은 이유).
//
// 실패 방향: 입력을 못 읽거나 대상 밖 파일이면 아무 말 없이 통과한다. 검사가 실제로 실패했으면
// exit 2 로 올려 모델이 바로 고치게 한다 — 편집은 이미 끝났으므로 막는 것이 아니라 알리는 것이다.
//
// 시험용: RULE_DEPTH_MEMORY_DIR 로 메모리 폴더를 바꿀 수 있다(check-rule-depth-hook.mjs 가 쓴다).
import { readFileSync } from "node:fs";
import { defaultMemoryDir, run } from "./check-rule-depth.mjs";

function readPayload() {
  try {
    return JSON.parse(readFileSync(0, "utf-8"));
  } catch {
    return null;
  }
}

const payload = readPayload();
const file = payload?.tool_input?.file_path ?? payload?.tool_input?.path;
if (typeof file !== "string" || file.trim() === "") process.exit(0);

const memoryDir = process.env.RULE_DEPTH_MEMORY_DIR || defaultMemoryDir();
const { problems, rowNames } = run({ memoryDir, file });
if (problems.length === 0) process.exit(0);

console.error("[rule-depth] 규칙에 적용 깊이가 없거나 틀렸다 — 적용 깊이가 없는 규칙은 추가하지 않는다 (CLAUDE.md 표면별 판단 표 아래).");
for (const p of problems) console.error(`- ${p}`);
console.error(`「적용 깊이: <값>」 줄을 넣는다. 쓸 수 있는 값: ${[...rowNames, "전부"].join(", ")}`);
process.exit(2);
