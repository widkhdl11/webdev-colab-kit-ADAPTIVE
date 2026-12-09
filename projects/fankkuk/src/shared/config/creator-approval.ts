// 팬 선물 주문의 크리에이터 승인 상태 (admin-console INV-K21) — DB 가 주문·승인 요청 기록에서 정한다.
// entities/payment(결제·환불 줄의 승인 칸)와 entities/order(운영자 주문 목록·상세)가 같이 쓰므로 아래 레이어에 둔다.

export const APPROVAL_STATES = ["approved", "waiting", "expired", "declined", "canceled"] as const;
export type ApprovalState = (typeof APPROVAL_STATES)[number];
/** at: 승인 시각(승인 완료일 때) · dueAt: 결제 완료 + 168시간(승인 전일 때) */
export type CreatorApproval = { state: ApprovalState; at: string | null; dueAt: string | null };
