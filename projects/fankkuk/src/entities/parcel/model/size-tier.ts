// 상자 구간 (admin-console INV-K6, 요금 11-07 최종). 소형 = 세 변 합 100cm·5kg 이하 · 중형 = 120cm·10kg 이하 · 대형 = 140cm·15kg 이하.
// 크기와 무게 중 큰 쪽 구간을 쓴다. 대형을 넘는 상자는 개인접수 — 우체국 실비 기준 차액을 결제 요청한다(payment INV-M23). 구간별 요금은 DB 요금표가 정한다.

export type ParcelTier = "small" | "medium" | "large" | "oversize";

const SMALL_MAX_SUM_CM = 100;
const MEDIUM_MAX_SUM_CM = 120;
const SMALL_MAX_WEIGHT_KG = 5;
const MEDIUM_MAX_WEIGHT_KG = 10;
const LARGE_MAX_SUM_CM = 140;
const LARGE_MAX_WEIGHT_KG = 15;

export function classifyParcel(measure: { sumOfSidesCm: number; weightKg: number }): ParcelTier {
  const { sumOfSidesCm, weightKg } = measure;
  if (!(sumOfSidesCm > 0) || !(weightKg > 0)) throw new Error("상자 실측은 0보다 큰 숫자여야 한다");
  if (sumOfSidesCm > LARGE_MAX_SUM_CM || weightKg > LARGE_MAX_WEIGHT_KG) return "oversize";
  if (sumOfSidesCm > MEDIUM_MAX_SUM_CM || weightKg > MEDIUM_MAX_WEIGHT_KG) return "large";
  if (sumOfSidesCm > SMALL_MAX_SUM_CM || weightKg > SMALL_MAX_WEIGHT_KG) return "medium";
  return "small";
}

/** 화면 안내 문구. 판정 상수에서 만들어 기준이 바뀌면 등록 화면·메인 요금표가 같이 바뀐다. */
export const PARCEL_TIER_GUIDE: Readonly<Record<Exclude<ParcelTier, "oversize">, { name: string; rule: string }>> = {
  small: { name: "소형", rule: `세 변의 합 ${SMALL_MAX_SUM_CM}cm 이하·무게 ${SMALL_MAX_WEIGHT_KG}kg 이하` },
  medium: { name: "중형", rule: `세 변의 합 ${MEDIUM_MAX_SUM_CM}cm 이하·무게 ${MEDIUM_MAX_WEIGHT_KG}kg 이하` },
  large: { name: "대형", rule: `세 변의 합 ${LARGE_MAX_SUM_CM}cm 이하·무게 ${LARGE_MAX_WEIGHT_KG}kg 이하` },
};

/** 구간 경계 숫자(요금 안내 페이지가 크기·무게를 따로 적는다) — 판정 상수 그대로 */
export const PARCEL_TIER_LIMIT: Readonly<Record<Exclude<ParcelTier, "oversize">, { sizeCm: number; weightKg: number }>> = {
  small: { sizeCm: SMALL_MAX_SUM_CM, weightKg: SMALL_MAX_WEIGHT_KG },
  medium: { sizeCm: MEDIUM_MAX_SUM_CM, weightKg: MEDIUM_MAX_WEIGHT_KG },
  large: { sizeCm: LARGE_MAX_SUM_CM, weightKg: LARGE_MAX_WEIGHT_KG },
};

/** 상자 크기 이름(소형·중형·대형) — 모르는 값(대형 초과 등)은 그대로 */
export function tierName(t: string): string {
  return t in PARCEL_TIER_GUIDE ? PARCEL_TIER_GUIDE[t as keyof typeof PARCEL_TIER_GUIDE].name : t;
}

/** 받지 않는 상자 안내. */
export const OVERSIZE_RULE = `세 변의 합이 ${LARGE_MAX_SUM_CM}cm를 넘거나 무게가 ${LARGE_MAX_WEIGHT_KG}kg을 넘는 상자`;
/** 선물 보내기 화면의 접수 한도 한 줄(문구 3 다듬은본) — 기준 숫자는 OVERSIZE_RULE 과 같은 상수 */
export const INTAKE_LIMIT_TEXT = `세 변의 합 ${LARGE_MAX_SUM_CM}cm 이하 · 무게 ${LARGE_MAX_WEIGHT_KG}kg 이하`;
/** 약관·환불 규정 문체(「초과」) — 기준 숫자는 OVERSIZE_RULE 과 같은 상수 */
export const OVERSIZE_RULE_FORMAL = `세 변의 합이 ${LARGE_MAX_SUM_CM}cm를 초과하거나 무게가 ${LARGE_MAX_WEIGHT_KG}kg을 초과하는 상자`;

/** 보내기 전에 알리는 검수 반송 안내. 추적 장치 등이 나오면 팬의 위반이라 검수비·반송비를 모두 뺀다(결제 INV-M8).
 *  대형 초과는 반송이 아니라 개인접수다(personalIntakeNotice, payment INV-M23). */
export const RETURN_ON_INSPECTION_NOTICE = `추적 장치 등 금지 물품이 발견되면 반송됩니다.\n이 경우 검수비와 반송 배송비가 차감되어 환불 금액이 없습니다.`;

/** 접수 기준을 넘는 상자의 조건 — 선물 보내기 「반송·환불 안내」 줄 이름(2026-11-17 위계 정리). 숫자는 classifyParcel 과 같은 상수 */
export const OVERSIZE_CONDITION_TEXT = `세 변의 합 ${LARGE_MAX_SUM_CM}cm 또는 무게 ${LARGE_MAX_WEIGHT_KG}kg 초과`;

/** 접수 한도를 넘은 상자 안내(payment INV-M23) — 기준 숫자는 OVERSIZE_RULE 과 같은 상수. days 는 차액 기한(INV-M13, DIFFERENCE_DEADLINE_DAYS) */
export function personalIntakeNotice(days: number): string {
  return `세 변의 합이 ${LARGE_MAX_SUM_CM}cm를 넘거나 무게가 ${LARGE_MAX_WEIGHT_KG}kg을 넘으면 개인접수로 바뀌어 우체국 실비 기준 차액을 결제 요청합니다. ${days}일 안에 결제하지 않으면 반송됩니다.`;
}

/** 선물 보내기 화면 접수 한도 줄 아래 한 줄(payment INV-M23) */
export const OVER_LIMIT_INTAKE_TEXT = "초과 선물은 1:1 문의로 접수 (우체국 실비 + 검수비·서비스료)";
