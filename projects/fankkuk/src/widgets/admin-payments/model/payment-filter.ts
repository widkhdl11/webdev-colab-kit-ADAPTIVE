import type { ApprovalState, PaymentRow, RefundStatus } from "@/entities/payment/model/payment-rows";

// 「결제·환불」 표의 탭·검색 (시안 admin/payments.html). 환불 대기 탭에는 결제사 응답을 기다리는 줄(처리 중)도 같이 둔다.
// 결제사와 금액이 달라 확인 필요인 줄(payment INV-M19)은 「확인 필요」 탭에만 둔다 — 환불 상태와 상관없이 사람이 먼저 봐야 한다.

export const REVIEW_NOTICE = "결제사 기록과 달라 확인 필요";

export const PAYMENT_TABS = [
  { key: "all", label: "전체" },
  { key: "due", label: "환불 대기" },
  { key: "failed", label: "환불 실패" },
  { key: "done", label: "환불 완료" },
  { key: "none", label: "환불 없음" },
  { key: "review", label: "확인 필요" },
] as const;

export type PaymentTab = (typeof PAYMENT_TABS)[number]["key"];

function tabOf(row: PaymentRow): Exclude<PaymentTab, "all"> {
  if (row.needsReview) return "review";
  const status: RefundStatus = row.refund.status;
  return status === "requesting" ? "due" : status;
}

// 승인 상태 거르기 (INV-K21 덧붙임, 결제·환불 명세 I4). 표기는 승인 칸과 같다. 환불 탭과 함께 걸린다.
// 「승인 전체」가 아니면 승인 칸이 없는 줄(팬에게 보내기·선물함)은 빠진다. 판정은 DB 가 준 승인 상태 그대로다.
export const APPROVAL_FILTERS = [
  { key: "any", label: "승인 전체" },
  { key: "approved", label: "승인 완료" },
  { key: "waiting", label: "승인 대기" },
  { key: "expired", label: "자동 반려" },
  { key: "declined", label: "거절" },
  { key: "canceled", label: "주문 취소" },
] as const satisfies readonly { key: "any" | ApprovalState; label: string }[];

export type ApprovalFilter = (typeof APPROVAL_FILTERS)[number]["key"];

export function filterPayments(rows: readonly PaymentRow[], tab: PaymentTab, query: string, approval: ApprovalFilter = "any"): PaymentRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (tab === "all" || tabOf(r) === tab) &&
      (approval === "any" || r.approval?.state === approval) &&
      (q === "" ||
        r.orderNo.toLowerCase().includes(q) ||
        r.payerNickname.toLowerCase().includes(q) ||
        (r.creatorName !== null && r.creatorName.toLowerCase().includes(q))),
  );
}

export function countByTab(rows: readonly PaymentRow[]): Record<PaymentTab, number> {
  const out: Record<PaymentTab, number> = { all: rows.length, due: 0, failed: 0, done: 0, none: 0, review: 0 };
  for (const r of rows) out[tabOf(r)] += 1;
  return out;
}
