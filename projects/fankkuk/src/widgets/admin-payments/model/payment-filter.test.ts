import { describe, expect, it } from "vitest";
import type { PaymentRow, RefundStatus } from "@/entities/payment/model/payment-rows";
import { APPROVAL_FILTERS, countByTab, filterPayments, REVIEW_NOTICE } from "./payment-filter";

function row(orderNo: string, payer: string, status: RefundStatus, needsReview = false): PaymentRow {
  return {
    unitKind: "gift",
    unitId: `00000000-0000-4000-a000-0000000000${orderNo.slice(-2)}`,
    orderNo,
    paymentKind: "initial",
    payerNickname: payer,
    amountKrw: 6900,
    goodsKrw: 0,
    serviceFeeKrw: 1400,
    inspectionFeeKrw: 1500,
    shippingFeeKrw: 4000,
    paidAt: "2026-10-04T03:20:00Z",
    refund: { status, amountKrw: status === "none" ? null : 6900, error: null },
    needsReview,
    retryClosed: false,
    approval: null,
    creatorName: null,
  };
}

const rows = [row("FC-AAA01", "별빛", "due"), row("FC-AAA02", "달토끼", "requesting"), row("FC-AAA03", "별빛", "failed"), row("FC-AAA04", "솜사탕", "done"), row("FC-AAA05", "하루", "none")];

describe("결제·환불 내역 거르기", () => {
  it("환불 대기 탭에는 대기와 처리 중이 같이 나온다", () => {
    expect(filterPayments(rows, "due", "").map((r) => r.orderNo)).toEqual(["FC-AAA01", "FC-AAA02"]);
  });

  it("실패·완료·없음 탭은 그 상태만", () => {
    expect(filterPayments(rows, "failed", "").map((r) => r.orderNo)).toEqual(["FC-AAA03"]);
    expect(filterPayments(rows, "done", "").map((r) => r.orderNo)).toEqual(["FC-AAA04"]);
    expect(filterPayments(rows, "none", "").map((r) => r.orderNo)).toEqual(["FC-AAA05"]);
  });

  it("검색은 주문번호·닉네임 어느 쪽이든, 대소문자·앞뒤 빈칸 무시", () => {
    expect(filterPayments(rows, "all", " 별빛 ").map((r) => r.orderNo)).toEqual(["FC-AAA01", "FC-AAA03"]);
    expect(filterPayments(rows, "all", "fc-aaa04").map((r) => r.orderNo)).toEqual(["FC-AAA04"]);
  });

  it("탭별 개수", () => {
    expect(countByTab(rows)).toEqual({ all: 5, due: 2, failed: 1, done: 1, none: 1, review: 0 });
  });

  it("INV-M19 (S19d): 결제사와 금액이 달라 확인 필요인 줄은 「확인 필요」 탭에만 — 환불 없음 탭에 섞이지 않는다", () => {
    const withReview = [...rows, row("FC-AAA06", "별빛", "none", true)];
    expect(filterPayments(withReview, "review", "").map((r) => r.orderNo)).toEqual(["FC-AAA06"]);
    expect(filterPayments(withReview, "none", "").map((r) => r.orderNo)).toEqual(["FC-AAA05"]);
    expect(countByTab(withReview)).toEqual({ all: 6, due: 2, failed: 1, done: 1, none: 1, review: 1 });
    expect(REVIEW_NOTICE).toBe("결제사 기록과 달라 확인 필요");
  });
});

describe("INV-K21 덧붙임: 승인 상태 거르기 · 크리에이터 이름 검색 (결제·환불 명세 I4)", () => {
  const gift = (orderNo: string, state: NonNullable<PaymentRow["approval"]>["state"], refund: RefundStatus, creator: string): PaymentRow => ({
    ...row(orderNo, "별빛", refund),
    approval: { state, at: null, dueAt: null },
    creatorName: creator,
  });
  const mixed = [
    gift("FC-BBB01", "waiting", "none", "하루"),
    gift("FC-BBB02", "approved", "due", "모모"),
    gift("FC-BBB03", "waiting", "due", "하루"),
    { ...row("RG-BBB04", "하루", "none"), unitKind: "revgift" as const, paymentKind: "revgift" as const },
  ];

  it("선택지는 승인 전체와 승인 칸 표기 다섯", () => {
    expect(APPROVAL_FILTERS.map((f) => f.label)).toEqual(["승인 전체", "승인 완료", "승인 대기", "자동 반려", "거절", "주문 취소"]);
  });

  it("승인 상태로 거르면 그 상태의 줄만 — 승인 칸이 없는 줄(팬에게 보내기)은 빠진다", () => {
    expect(filterPayments(mixed, "all", "", "waiting").map((r) => r.orderNo)).toEqual(["FC-BBB01", "FC-BBB03"]);
    expect(filterPayments(mixed, "all", "", "approved").map((r) => r.orderNo)).toEqual(["FC-BBB02"]);
    expect(filterPayments(mixed, "all", "", "any").map((r) => r.orderNo)).toEqual(["FC-BBB01", "FC-BBB02", "FC-BBB03", "RG-BBB04"]);
  });

  it("환불 탭과 함께 걸린다 — 둘 다 맞는 줄만", () => {
    expect(filterPayments(mixed, "due", "", "waiting").map((r) => r.orderNo)).toEqual(["FC-BBB03"]);
  });

  it("검색은 크리에이터 이름으로도 찾는다", () => {
    expect(filterPayments(mixed, "all", "모모").map((r) => r.orderNo)).toEqual(["FC-BBB02"]);
  });
});
