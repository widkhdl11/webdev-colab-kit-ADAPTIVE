import { describe, expect, it } from "vitest";
import { approvalCell } from "./approval-cell";

// 「결제·환불」 목록의 크리에이터 승인 칸 (admin-console INV-K21). 시각은 서울 시각 「MM-DD HH:mm」.

describe("INV-K21: 승인 칸에 보이는 글", () => {
  it("승인 완료는 승인 시각을 같이 보인다", () => {
    expect(approvalCell({ state: "approved", at: "2026-12-07T13:25:42Z", dueAt: null })).toEqual({ label: "승인 완료", tone: "brand", detail: "12-07 22:25" });
  });

  it("승인 대기는 기한을 「까지」로 보인다", () => {
    expect(approvalCell({ state: "waiting", at: null, dueAt: "2026-12-14T10:27:44Z" })).toEqual({ label: "승인 대기", tone: "warn", detail: "12-14 19:27까지" });
  });

  it("자동 반려·거절·주문 취소는 시각 없이", () => {
    expect(approvalCell({ state: "expired", at: null, dueAt: "2026-12-14T10:27:44Z" })).toEqual({ label: "자동 반려", tone: "ink", detail: null });
    expect(approvalCell({ state: "declined", at: null, dueAt: null })).toEqual({ label: "거절", tone: "ink", detail: null });
    expect(approvalCell({ state: "canceled", at: null, dueAt: null })).toEqual({ label: "주문 취소", tone: "plain", detail: null });
  });

  it("승인 대상이 아닌 줄(null)은 칸이 빈다", () => {
    expect(approvalCell(null)).toBeNull();
  });
});
