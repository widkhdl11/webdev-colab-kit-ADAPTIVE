// 선물함 만들기 입력의 한도(revgift-box INV-GB3, 정할 것 Q3). 판정은 DB 가 규칙 함수(revgift_box_rules)로 다시 한다 —
// 여기 값은 입력 칸의 최대 길이·범위 표시용이다. 통합 시험이 두 값이 같은지 본다.
export const BOX_NAME_MAX = 14;
export const BOX_CAPACITY_MAX = 100;
/** 간단한 설명 — 선택, 한 줄, 앞뒤 공백을 뺀 뒤 30자까지(2026-11-11 100 → 30, 폭 240 카드에서 두 줄). DB 제약과 만들기 함수가 같은 값으로 다시 본다 */
export const BOX_DESCRIPTION_MAX = 30;
/**
 * 명세서 결제 기한(일) — INV-GB18 pay_due_hours 168 = INV-GB19 unpaid_return_hours 168(2026-12-05 기한 하나).
 * 소개·안내 문구 표시용이다. 실제 기한은 명세서마다 DB 가 pay_due_at 으로 정하고, 통합 시험이 두 값이 같은지 본다.
 */
export const BOX_PAY_DUE_DAYS = 7;
