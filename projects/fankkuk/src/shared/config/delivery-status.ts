// 배송 현황 단계를 어디서 정하나(delivery-status INV-DS4·DS11 — 2026-11-09 결정 ⑦⑧).
// estimate = 송장 출력·출고 시각·받는 쪽 확인과 지금 시각으로 단계를 계산한다. 탈퇴·선물함 delivered·주소 삭제·헤더 아이콘은 출고 기준.
// webhook  = 택배사 상태(집하·배송 중·배달 완료)를 쓰고 화면 구조는 그대로다. 위 넷이 배달 완료 기준으로 함께 바뀐다.
// 값은 DB 의 설정값 하나(public.delivery_settings.source)다 — DB 의 주소 삭제·탈퇴 판정과 화면이 같은 값을 보게 앱에는 기본값을 두지 않는다.
// 화면은 서버에서 읽어(features/delivery-tracking readDeliveryStatusSource) 넘겨받는다. 바꾸는 법: docs/deploy-runbook.md.

export const DELIVERY_STATUS_SOURCES = ["estimate", "webhook"] as const;
export type DeliveryStatusSource = (typeof DELIVERY_STATUS_SOURCES)[number];

/** 출고 뒤 「보통 1~2일 안에 도착해요」로 바뀌는 날(서울 날짜) — 0 = 출고 확정 순간부터. 택배사 연결 전(estimate)에만 쓴다(2026-12-10 사용자 「출고하면 배송중까지 자동으로」) */
export const DELIVERY_ON_THE_WAY_AFTER_DAYS = 0;
/** 받는 쪽 확인이 없을 때 「도착했어요(예상)」로 바뀌는 날 — 출고한 날 + 3일(서울 날짜) */
export const DELIVERY_ESTIMATED_ARRIVAL_DAYS = 3;

/** 단계 문구 — 결정문(2026-11-09 ⑤) 그대로. 키는 shared/lib/delivery/delivery-stage 의 DeliveryStage */
export const DELIVERY_STAGE_LABEL = {
  sent: "팬꾹에서 보냈어요",
  on_the_way: "보통 1~2일 안에 도착해요",
  arrived: "도착했어요",
  arrived_estimated: "도착했어요(예상)",
} as const satisfies Record<"sent" | "on_the_way" | "arrived" | "arrived_estimated", string>;
