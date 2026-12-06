import { BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX } from "@/entities/revgift-box/model/box-rules";
import { charCount } from "@/shared/lib/validation/char-count";
import { HIDDEN_CHAR, LINE_BREAK } from "@/shared/lib/validation/hidden-char";

// 선물함 만들기 입력 검사(revgift-box INV-GB3 · design-prompt 17-3 4)·17-5 2)).
// 화면(한 화면 폼, 제출할 때 칸 아래 안내)과 서버 라우트(box-manage.ts)가 같은 함수를 쓴다 — 한쪽만 고쳐 어긋나지 않게.
// 판정은 DB 가 규칙 함수로 한 번 더 한다(금칙어·전화번호 등은 DB 만 본다).
// 단계 방식(2026-12-06 전)에서 「다음」마다 하던 검사 셋을 그대로 옮겼다: 이름 비어 있음 · 설명 한도·줄바꿈·보이지 않는 글자 · 인원 범위.

/** 빠른 선택 칩 — 흔히 쓰는 인원. 한도를 넘는 값은 보이지 않는다 */
export const BOX_CAPACITY_QUICK: readonly number[] = [10, 30, 50, 100].filter((n) => n <= BOX_CAPACITY_MAX);
/** 받을 인원 칸이 받는 글자 수 — 한도(100)의 자릿수 */
export const BOX_CAPACITY_DIGITS = String(BOX_CAPACITY_MAX).length;

export const BOX_NAME_REQUIRED = "선물함 이름을 입력해 주세요.";
export const BOX_DESCRIPTION_INVALID = `간단한 설명은 한 줄로 ${BOX_DESCRIPTION_MAX}자까지 입력할 수 있습니다.`;
export const BOX_CAPACITY_INVALID = `받을 인원을 1~${BOX_CAPACITY_MAX}명으로 입력해 주세요.`;

export type BoxCreateField = "name" | "description" | "capacity";
export type BoxCreateErrors = Partial<Record<BoxCreateField, string>>;
export type BoxCreatePayload = { name: string; description: string | null; capacity: number };

/** 제출 순서 = 화면 위에서 아래 순서. 첫 오류 칸으로 초점을 옮길 때 쓴다 */
export const BOX_CREATE_FIELDS: readonly BoxCreateField[] = ["name", "description", "capacity"];

/** 간단한 설명 — 앞뒤 공백을 뺀 값을 받는다. 빈 값은 null, 줄바꿈·보이지 않는 글자·한도 초과는 거부(undefined) */
export function normalizeBoxDescription(raw: string | null | undefined): string | null | undefined {
  const s = raw ?? "";
  if (s === "") return null;
  if (charCount(s) > BOX_DESCRIPTION_MAX || HIDDEN_CHAR.test(s) || LINE_BREAK.test(s)) return undefined;
  return s;
}

/** 받을 인원 칸에 들어갈 글자 — 숫자만 남기고 한도 자릿수에서 자른다(붙여 넣은 「1,000」이 「10」이 되지 않게 숫자를 먼저 고른다) */
export function capacityDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, BOX_CAPACITY_DIGITS);
}

/** 받을 인원 칸의 글자 → 정수. 비었거나 숫자가 아니면 null */
export function parseCapacity(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d+$/.test(t)) return null;
  return Number(t);
}

export function isCapacityInRange(n: number | null): n is number {
  return n !== null && Number.isInteger(n) && n >= 1 && n <= BOX_CAPACITY_MAX;
}

/** 범위 밖 값은 범위 안으로 맞추고(17-5 2)) 「007」은 「7」로 쓴다. 비었거나 숫자가 아니면 그대로 둔다 — 제출할 때 오류로 알린다 */
export function clampCapacity(raw: string): string {
  const n = parseCapacity(raw);
  if (n === null) return raw;
  return String(Math.min(BOX_CAPACITY_MAX, Math.max(1, n)));
}

/** − / + — 빈 칸이면 1 에서 시작하고, 범위 끝에서 멈춘다 */
export function stepCapacity(raw: string, delta: 1 | -1): string {
  const n = parseCapacity(raw);
  if (n === null) return "1";
  return String(Math.min(BOX_CAPACITY_MAX, Math.max(1, n + delta)));
}

/** 제출할 때 한 번 — 칸별 안내, 또는 보낼 값(이름·설명 앞뒤 공백 제거, 빈 설명은 null) */
export function validateBoxCreateInput(input: {
  name: string;
  description: string;
  capacity: string;
}): { ok: true; payload: BoxCreatePayload } | { ok: false; errors: BoxCreateErrors } {
  const errors: BoxCreateErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = BOX_NAME_REQUIRED;
  const description = normalizeBoxDescription(input.description.trim());
  if (description === undefined) errors.description = BOX_DESCRIPTION_INVALID;
  const capacity = parseCapacity(input.capacity);
  if (!isCapacityInRange(capacity)) errors.capacity = BOX_CAPACITY_INVALID;
  if (Object.keys(errors).length > 0 || description === undefined || !isCapacityInRange(capacity)) return { ok: false, errors };
  return { ok: true, payload: { name, description, capacity } };
}

/** 첫 오류 칸 — 없으면 null */
export function firstErrorField(errors: BoxCreateErrors): BoxCreateField | null {
  return BOX_CREATE_FIELDS.find((f) => errors[f]) ?? null;
}
