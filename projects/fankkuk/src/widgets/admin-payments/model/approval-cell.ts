import type { PaymentApproval } from "@/entities/payment/model/payment-rows";

// 「결제·환불」 목록의 크리에이터 승인 칸 (admin-console INV-K21). 상태는 DB 가 정하고 여기서는 글과 색만 고른다.
// 시각은 서울 시각 「MM-DD HH:mm」 — 같은 표의 결제 시각과 같은 모양이다.

export type ApprovalTone = "brand" | "warn" | "ink" | "plain";
export type ApprovalCell = { label: string; tone: ApprovalTone; detail: string | null };

const stamp = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "10-03 09:30" (서울 시각) — 같은 표의 결제 시각도 이것을 쓴다 */
export function formatStamp(iso: string): string {
  const parts = stamp.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export function approvalCell(approval: PaymentApproval | null): ApprovalCell | null {
  if (approval === null) return null;
  switch (approval.state) {
    case "approved":
      return { label: "승인 완료", tone: "brand", detail: approval.at ? formatStamp(approval.at) : null };
    case "waiting":
      return { label: "승인 대기", tone: "warn", detail: approval.dueAt ? `${formatStamp(approval.dueAt)}까지` : null };
    case "expired":
      return { label: "자동 반려", tone: "ink", detail: null };
    case "declined":
      return { label: "거절", tone: "ink", detail: null };
    case "canceled":
      return { label: "주문 취소", tone: "plain", detail: null };
  }
}
