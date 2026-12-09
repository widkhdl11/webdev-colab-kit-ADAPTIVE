import { describe, expect, it } from "vitest";
import { paymentRowsFrom } from "./payment-rows";

// 관리자 결제·환불 내역 줄 (admin-console INV-K1·K7·K8). DB 가 준 줄을 정해진 칸으로만 받는다.

const row = {
  unit_kind: "gift",
  unit_id: "00000000-0000-4000-a000-0000000000aa",
  order_no: "FC-ABC123",
  payment_kind: "initial",
  payer_nickname: "별빛",
  amount_krw: 6900,
  goods_krw: 0,
  service_fee_krw: 1400,
  inspection_fee_krw: 1500,
  shipping_fee_krw: 4000,
  paid_at: "2026-10-04T03:20:00+00:00",
  refund_status: "due",
  refund_krw: 6900,
  refund_error: null,
  needs_review: false,
  refund_retry_closed: false,
  approval_state: "approved",
  approval_at: "2026-10-04T05:00:00+00:00",
  approval_due_at: null,
  creator_name: "하루",
};

describe("INV-K8: 정해진 칸으로만 받는다", () => {
  it("줄을 화면 모양으로 바꾼다", () => {
    expect(paymentRowsFrom([row])).toEqual([
      {
        unitKind: "gift",
        unitId: row.unit_id,
        orderNo: "FC-ABC123",
        paymentKind: "initial",
        payerNickname: "별빛",
        amountKrw: 6900,
        goodsKrw: 0,
        serviceFeeKrw: 1400,
        inspectionFeeKrw: 1500,
        shippingFeeKrw: 4000,
        paidAt: row.paid_at,
        refund: { status: "due", amountKrw: 6900, error: null },
        needsReview: false,
        retryClosed: false,
        approval: { state: "approved", at: "2026-10-04T05:00:00+00:00", dueAt: null },
        creatorName: "하루",
      },
    ]);
  });

  it("INV-K8 (실패경로): 정해진 칸 밖의 칸(주소·전화 등)이 섞이면 받지 않는다", () => {
    expect(paymentRowsFrom([{ ...row, address: "서울시" }])).toBeNull();
  });

  it("(실패경로) 모르는 환불 상태·종류, 칸이 빠진 줄, 배열이 아닌 값은 받지 않는다", () => {
    expect(paymentRowsFrom([{ ...row, refund_status: "maybe" }])).toBeNull();
    expect(paymentRowsFrom([{ ...row, unit_kind: "x" }])).toBeNull();
    const { order_no: _drop, ...missing } = row;
    expect(paymentRowsFrom([missing])).toBeNull();
    expect(paymentRowsFrom(null)).toBeNull();
  });

  it("INV-M8·M9: 도착하지 않음으로 닫힌 상자는 상자 하나가 한 줄 — 종류 gift_box · missing_box", () => {
    const box = { ...row, unit_kind: "gift_box", order_no: "FC-ABC123-2", payment_kind: "missing_box", service_fee_krw: 0, inspection_fee_krw: 0, shipping_fee_krw: 0 };
    const [r] = paymentRowsFrom([box]) ?? [];
    expect(r?.unitKind).toBe("gift_box");
    expect(r?.paymentKind).toBe("missing_box");
    expect(r?.refund).toEqual({ status: "due", amountKrw: 6900, error: null });
  });

  it("INV-M9: 상자 줄은 닫힌 상자뿐 — 옛 종류 late_box 는 받지 않는다", () => {
    const box = { ...row, unit_kind: "gift_box", order_no: "FC-ABC123-2", payment_kind: "late_box", refund_krw: 2900 };
    expect(paymentRowsFrom([box])).toBeNull();
  });

  it("INV-M19 (S19d): 결제사와 금액이 달라 확인 필요인 줄은 표시를 단다 — 빠지면 받지 않는다", () => {
    expect(paymentRowsFrom([{ ...row, refund_status: "none", refund_krw: null, needs_review: true }])?.[0]?.needsReview).toBe(true);
    const { needs_review: _drop, ...missing } = row;
    expect(paymentRowsFrom([missing])).toBeNull();
  });

  it("INV-K7 (S7f): 처음 누른 지 14일이 지나 다시 시도가 막힌 줄은 표시를 단다 — 빠지면 받지 않는다", () => {
    expect(paymentRowsFrom([{ ...row, refund_status: "failed", refund_retry_closed: true }])?.[0]?.retryClosed).toBe(true);
    const { refund_retry_closed: _drop, ...missing } = row;
    expect(paymentRowsFrom([missing])).toBeNull();
  });

  it("환불 대상이 아닌 줄은 금액이 없다", () => {
    expect(paymentRowsFrom([{ ...row, refund_status: "none", refund_krw: null }])?.[0]?.refund).toEqual({ status: "none", amountKrw: null, error: null });
  });
});

describe("INV-K21: 크리에이터 승인 상태", () => {
  it("다섯 상태를 받고, 승인 대기는 기한을 같이 받는다", () => {
    for (const state of ["approved", "waiting", "expired", "declined", "canceled"] as const) {
      const parsed = paymentRowsFrom([{ ...row, approval_state: state }]);
      expect(parsed?.[0]?.approval?.state).toBe(state);
    }
    const waiting = paymentRowsFrom([{ ...row, approval_state: "waiting", approval_at: null, approval_due_at: "2026-10-11T03:20:00+00:00" }]);
    expect(waiting?.[0]?.approval).toEqual({ state: "waiting", at: null, dueAt: "2026-10-11T03:20:00+00:00" });
  });

  it("역조공·선물함처럼 승인 대상이 아닌 줄은 상태가 없다(null)", () => {
    const rg = paymentRowsFrom([{ ...row, unit_kind: "revgift", payment_kind: "revgift", approval_state: null, approval_at: null, approval_due_at: null }]);
    expect(rg?.[0]?.approval).toBeNull();
  });

  it("INV-K21 (실패경로): 모르는 승인 상태·승인 칸이 빠진 줄은 받지 않는다", () => {
    expect(paymentRowsFrom([{ ...row, approval_state: "maybe" }])).toBeNull();
    const { approval_state: _drop, ...missing } = row;
    expect(paymentRowsFrom([missing])).toBeNull();
  });
});

describe("INV-K21 덧붙임 (S21c): 받는 크리에이터 이름", () => {
  it("팬 선물 줄은 이름을, 팬에게 보내기·선물함 줄은 빈 값을 받는다", () => {
    expect(paymentRowsFrom([row])?.[0]?.creatorName).toBe("하루");
    const rg = paymentRowsFrom([{ ...row, unit_kind: "revgift", payment_kind: "revgift", approval_state: null, approval_at: null, approval_due_at: null, creator_name: null }]);
    expect(rg?.[0]?.creatorName).toBeNull();
  });

  it("(실패경로) 이름 칸이 빠진 줄(옛 함수의 응답)은 받지 않는다", () => {
    const { creator_name: _drop, ...old } = row;
    expect(paymentRowsFrom([old])).toBeNull();
  });
});
