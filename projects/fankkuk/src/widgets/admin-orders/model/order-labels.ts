import type { ActorKind, AdminOrderBox, AdminOrderCancellation, AdminOrderPayment, AdminOrderRefund, OrderDelivery, OrderStage, OrderView, SignatureMethod } from "@/entities/order/model/admin-order";
import { CARRIER_LABEL } from "@/entities/parcel/model/carrier";
import { TIER_LABEL } from "@/entities/parcel/model/office-labels";

// 상자 구간·택배사는 사무실 화면과 같은 표기를 그대로 쓴다
export { CARRIER_LABEL, TIER_LABEL };

// 운영자 주문 목록·상세의 표기 (화면 명세 admin-orders, 용어집 운영자 열). 값은 DB 가 정하고 여기서는 글만 고른다.

/** 진행 단계 — 용어집 4절 운영자 화면 열 */
export const STAGE_LABEL: Record<OrderStage, string> = {
  pending_payment: "결제 전",
  registered: "입고 전",
  received: "입고",
  labeled: "라벨 붙임",
  inspected: "검수 완료",
  label_printed: "송장 출력함",
  shipped: "출고",
  rejected: "반려",
  expired: "자동 반려",
  canceled: "주문 취소",
};

/** 출고된 주문은 배송 칸이 있으면 그 단계로 — 배송 중 · 배송 완료(delivery-status INV-DS1·DS15). 배송 칸을 못 읽었으면 「출고」 */
export const ORDER_DELIVERY_LABEL: Record<OrderDelivery, string> = { in_transit: "배송 중", delivered: "배송 완료" };

export function stageLabelOf(stage: OrderStage, delivery: OrderDelivery | null): string {
  return stage === "shipped" && delivery ? ORDER_DELIVERY_LABEL[delivery] : STAGE_LABEL[stage];
}

export const ORDER_TABS: readonly { key: OrderView; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "recent", label: "최근 24시간" },
  { key: "waiting", label: "승인 대기" },
  { key: "open", label: "진행 중" },
];

/** INV-K23 (S23b): 서명 방식 — DB 값은 이 둘뿐이다(서명 기록 표의 제약). 서명이 없으면 「—」 */
export const SIGNATURE_LABEL: Record<SignatureMethod, string> = { kakao: "카카오톡 인증서", fake: "시험용 서명" };

export function signatureLabel(method: SignatureMethod | null): string {
  return method === null ? "—" : SIGNATURE_LABEL[method];
}

export const ACTOR_LABEL: Record<ActorKind, string> = { creator: "크리에이터", fan: "팬", operator: "운영자", auto: "자동 처리" };

export const PHASE_LABEL = { before_inbound: "입고 전", after_inbound: "입고 뒤" } as const;

/** 검수 결과 — 사무실 검수 화면 표기 그대로 */
export const INSPECTION_LABEL: Record<NonNullable<AdminOrderBox["inspection"]>, string> = { pass: "통과", return: "반송", hold: "추적기 보관", confirm: "크리에이터 확인" };

/** 상자 배송 칸 — 택배사의 집하도 배송 중으로 보이고, 나머지는 주문 배송 칸과 같은 글이다 */
export const DELIVERY_LABEL: Record<NonNullable<AdminOrderBox["delivery"]>, string> = { ...ORDER_DELIVERY_LABEL, picked_up: ORDER_DELIVERY_LABEL.in_transit };

export const PAYMENT_KIND_LABEL: Record<AdminOrderPayment["kind"], string> = { initial: "첫 결제", difference: "차액 결제" };

export const PAYMENT_STATUS_LABEL: Record<AdminOrderPayment["status"], string> = { done: "결제 완료", pending: "결제 대기", review: "확인 필요" };

export const CANCEL_KIND_LABEL: Record<AdminOrderCancellation["kind"], string> = { before_inbound: "입고 전 취소", received: "입고 뒤 취소", creator: "크리에이터 쪽 취소" };

export const REFUND_STATUS_LABEL: Record<AdminOrderRefund["status"], string> = { requesting: "처리 중", failed: "환불 실패", done: "환불 완료" };
