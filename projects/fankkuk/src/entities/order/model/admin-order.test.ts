import { describe, expect, it } from "vitest";
import { adminOrderDeliveriesFrom, adminOrderDetailFrom, adminOrderHrefOf, adminOrderRowsFrom, inOrderView, isOpenOrder, orderNoOfBox, orderOfMember, orderViewOf, shownBoxDelivery, type AdminOrderRow } from "./admin-order";

// 운영자 주문 목록·상세 (admin-console INV-K22·K23). DB 가 준 칸만 받고, 거르기는 받은 값으로 한다.

const FAN = "00000000-0000-4000-a000-000000000001";
const CREATOR = "00000000-0000-4000-a000-000000000011";
const row = {
  order_no: "FC-ABC123",
  fan_id: FAN,
  fan_nickname: "별빛",
  creator_profile_id: CREATOR,
  creator_name: "하루",
  paid_at: "2026-12-09T02:00:00+00:00",
  recent: true,
  box_count: 2,
  stage: "registered",
  approval_state: "waiting",
  approval_at: null,
  approval_due_at: "2026-12-16T02:00:00+00:00",
};

function parsed(over: Record<string, unknown> = {}): AdminOrderRow {
  const r = adminOrderRowsFrom([{ ...row, ...over }]);
  if (!r) throw new Error("받지 못함");
  return r[0]!;
}

describe("INV-K22: 주문 목록 줄", () => {
  it("INV-K22: 줄을 화면 모양으로 바꾼다", () => {
    expect(parsed()).toEqual({
      orderNo: "FC-ABC123",
      fanId: FAN,
      fanNickname: "별빛",
      creatorProfileId: CREATOR,
      creatorName: "하루",
      paidAt: row.paid_at,
      recent: true,
      boxCount: 2,
      stage: "registered",
      approval: { state: "waiting", at: null, dueAt: row.approval_due_at },
    });
  });

  it("INV-K22·K8 (실패경로): 정해진 칸 밖의 칸이 섞이거나, 모르는 단계·승인 상태면 받지 않는다", () => {
    expect(adminOrderRowsFrom([{ ...row, phone: "01012345678" }])).toBeNull();
    expect(adminOrderRowsFrom([{ ...row, stage: "lost" }])).toBeNull();
    expect(adminOrderRowsFrom([{ ...row, approval_state: "maybe" }])).toBeNull();
    const { recent: _drop, ...missing } = row;
    expect(adminOrderRowsFrom([missing])).toBeNull();
    expect(adminOrderRowsFrom({ rows: [] })).toBeNull();
  });
});

describe("INV-K22: 거르기 넷과 회원", () => {
  it("INV-K22 (S22c): 「최근 24시간」은 DB 가 준 recent 값 그대로", () => {
    expect(inOrderView(parsed({ recent: true }), "recent")).toBe(true);
    expect(inOrderView(parsed({ recent: false }), "recent")).toBe(false);
  });

  it("INV-K22 (S22d): 「승인 대기」는 승인 상태가 waiting 인 주문만", () => {
    expect(inOrderView(parsed(), "waiting")).toBe(true);
    for (const s of ["approved", "expired", "declined", "canceled"]) expect(inOrderView(parsed({ approval_state: s }), "waiting")).toBe(false);
  });

  it("INV-K22 (S22e): 「진행 중」은 출고 확정·거절·자동 반려·주문 취소가 아닌 주문", () => {
    expect(isOpenOrder(parsed({ stage: "inspected", approval_state: "approved" }))).toBe(true);
    expect(isOpenOrder(parsed({ stage: "label_printed", approval_state: "approved" }))).toBe(true);
    expect(isOpenOrder(parsed())).toBe(true);
    expect(isOpenOrder(parsed({ stage: "shipped", approval_state: "approved" }))).toBe(false);
    expect(isOpenOrder(parsed({ stage: "canceled", approval_state: "canceled" }))).toBe(false);
    expect(isOpenOrder(parsed({ stage: "rejected", approval_state: "declined" }))).toBe(false);
    // 자동 처리 전이라 단계는 그대로인데 기한이 지난 주문 — 승인 상태로 빠진다(S22d2)
    expect(isOpenOrder(parsed({ stage: "registered", approval_state: "expired" }))).toBe(false);
    expect(isOpenOrder(parsed({ stage: "registered", approval_state: "declined" }))).toBe(false);
  });

  it("INV-K22: 「전체」는 모두 — 주소의 view 값이 모르는 값이면 전체로", () => {
    expect(inOrderView(parsed({ stage: "shipped", approval_state: "approved", recent: false }), "all")).toBe(true);
    expect(orderViewOf("waiting")).toBe("waiting");
    expect(orderViewOf("recent")).toBe("recent");
    expect(orderViewOf("open")).toBe("open");
    expect(orderViewOf("abc")).toBe("all");
    expect(orderViewOf(["waiting", "recent"])).toBe("all");
    expect(orderViewOf(undefined)).toBe("all");
  });

  it("INV-K22 (S22f): 회원으로 거르면 보낸 팬이거나 받은 크리에이터인 주문만", () => {
    const r = parsed();
    expect(orderOfMember(r, FAN)).toBe(true);
    expect(orderOfMember(r, CREATOR)).toBe(true);
    expect(orderOfMember(r, "00000000-0000-4000-a000-000000000099")).toBe(false);
    expect(orderOfMember(parsed({ creator_profile_id: null }), CREATOR)).toBe(false);
  });
});

const detail = {
  paid: true,
  summary: {
    order_no: "FC-ABC123",
    stage: "registered",
    fan_id: FAN,
    fan_nickname: "별빛",
    creator_profile_id: CREATOR,
    creator_name: "하루",
    item_kind: "인형",
    item_category: "doll",
    anniversary_name: null,
    paid_at: "2026-12-09T02:00:00+00:00",
  },
  approval: {
    state: "approved",
    approved_at: "2026-12-09T05:00:00+00:00",
    due_at: null,
    signature: { method: "kakao", signed_at: "2026-12-09T05:00:00+00:00" },
    cancellations: [{ canceled_at: "2026-12-09T04:00:00+00:00", phase: "before_inbound", by: "creator", signature_method: "fake" }],
  },
  payments: [
    { kind: "initial", box_seq: null, amount_krw: 6900, goods_krw: 0, service_fee_krw: 1400, inspection_fee_krw: 1500, shipping_fee_krw: 4000, status: "done", paid_at: "2026-12-09T02:00:00+00:00" },
  ],
  boxes: [
    {
      seq: 1, declared_tier: "small", measured_tier: null, received_at: null, inspection: null, inspected_at: null, shipped_at: null,
      waybill_no: null, courier: null, delivery: null, delivered_at: null, missing_at: null,
    },
  ],
  cancellation: null,
  refunds: [],
};

describe("INV-K23: 주문 상세", () => {
  it("INV-K23 (S23b): 서명 방식을 kakao·fake 로 구별해 받고, 취소된 서명의 방식은 취소 기록에", () => {
    const d = adminOrderDetailFrom(detail);
    if (!d || d.kind !== "found") throw new Error("받지 못함");
    expect(d.approval.signature).toEqual({ method: "kakao", signedAt: "2026-12-09T05:00:00+00:00" });
    expect(d.approval.cancellations[0]).toEqual({ canceledAt: "2026-12-09T04:00:00+00:00", phase: "before_inbound", by: "creator", signatureMethod: "fake" });
    expect(d.payments[0]).toMatchObject({ kind: "initial", amountKrw: 6900, status: "done" });
    expect(d.boxes[0]).toMatchObject({ seq: 1, declaredTier: "small", measuredTier: null });
  });

  it("INV-K23 (S23b, 실패경로): 모르는 서명 방식은 받지 않는다", () => {
    expect(adminOrderDetailFrom({ ...detail, approval: { ...detail.approval, signature: { method: "pass", signed_at: "x" } } })).toBeUndefined();
  });

  it("INV-K23·K8 (S23d, 실패경로): 서명 값·서명자·주소·메모 칸이 섞이면 받지 않는다 — 어느 깊이든", () => {
    expect(adminOrderDetailFrom({ ...detail, approval: { ...detail.approval, signature: { ...detail.approval.signature, signer_id: "fake:x" } } })).toBeUndefined();
    expect(adminOrderDetailFrom({ ...detail, summary: { ...detail.summary, address: "서울" } })).toBeUndefined();
    expect(adminOrderDetailFrom({ ...detail, refunds: [{ payment_kind: "initial", box_seq: null, amount_krw: 1, status: "done", created_at: "x", settled_at: "x", error: null, manual: true, manual_memo: "메모" }] })).toBeUndefined();
    expect(adminOrderDetailFrom({ ...detail, cancellation: { kind: "creator", canceled_at: "x", by: "operator", reason: "사유" } })).toBeUndefined();
    expect(adminOrderDetailFrom({ ...detail, extra: 1 })).toBeUndefined();
  });

  it("INV-K23 (S23e): DB 가 준 null 은 「없는 주문」, 형식이 다른 값은 실패(undefined) — 둘을 섞지 않는다", () => {
    expect(adminOrderDetailFrom(null)).toBeNull();
    expect(adminOrderDetailFrom("FC-ABC123")).toBeUndefined();
  });

  it("INV-K23 (S23f): 결제 전 주문은 요약만 — 승인 칸이 같이 오면 받지 않는다", () => {
    expect(adminOrderDetailFrom({ paid: false, summary: detail.summary })).toMatchObject({ kind: "unpaid", summary: { orderNo: "FC-ABC123" } });
    expect(adminOrderDetailFrom({ paid: false, summary: detail.summary, approval: detail.approval })).toBeUndefined();
  });
});

describe("주문번호 링크 (I2)", () => {
  it("상자 번호에서 -N 을 떼어 주문번호를 얻는다 — 팬 선물이 아니면 null", () => {
    expect(orderNoOfBox("FC-ABC12-2")).toBe("FC-ABC12");
    expect(orderNoOfBox("FC-ABC12")).toBeNull(); // 상자 번호가 아니다
    expect(orderNoOfBox("FC-001-2-1")).toBe("FC-001-2"); // 상자 나눔 꼴 주문번호의 상자 — 끝 하나만 뗀다
    expect(orderNoOfBox("RG-ABC12")).toBeNull();
    expect(orderNoOfBox("FC-abc")).toBeNull();
  });

  it("화면에 찍힌 번호에서 상세 주소를 만든다 — 팬 선물이 아니면 링크 없음", () => {
    expect(adminOrderHrefOf("FC-ABC12-2")).toBe("/admin/orders/FC-ABC12-2"); // 번호 그대로 — 상세가 없으면 -N 을 떼어 찾는다
    expect(adminOrderHrefOf("FC-ABC12")).toBe("/admin/orders/FC-ABC12");
    expect(adminOrderHrefOf("RG-ABC12")).toBeNull();
  });
});

describe("INV-DS15: 주문 배송 칸 읽기", () => {
  it("INV-DS15: 정해진 세 칸만 받는다 — 칸이 더 오거나 모르는 값이면 받지 않는다", () => {
    const ok = adminOrderDeliveriesFrom([{ order_no: "FC-AAA01", delivery: "delivered", delivered_at: "2026-12-11T01:00:00Z" }]);
    expect(ok?.get("FC-AAA01")).toEqual({ delivery: "delivered", deliveredAt: "2026-12-11T01:00:00Z" });
    expect(adminOrderDeliveriesFrom([{ order_no: "FC-AAA01", delivery: "delivered", delivered_at: null, actor: "x" }])).toBeNull();
    expect(adminOrderDeliveriesFrom([{ order_no: "FC-AAA01", delivery: "arrived", delivered_at: null }])).toBeNull();
  });

  it("INV-DS15: 상자 배송 칸 — estimate 에서 출고된 상자는 주문 칸으로, 택배사 상태가 있거나 webhook·출고 전이면 상자 칸 그대로", () => {
    const order = { delivery: "delivered" as const, deliveredAt: "2026-12-11T01:00:00Z" };
    const shippedBox = { shippedAt: "2026-12-10T01:00:00Z", delivery: null, deliveredAt: null };
    expect(shownBoxDelivery(shippedBox, order, "estimate")).toEqual({ delivery: "delivered", deliveredAt: "2026-12-11T01:00:00Z" });
    expect(shownBoxDelivery(shippedBox, order, "webhook")).toEqual({ delivery: null, deliveredAt: null });
    expect(shownBoxDelivery(shippedBox, order, null)).toEqual({ delivery: null, deliveredAt: null });
    expect(shownBoxDelivery({ ...shippedBox, shippedAt: null }, order, "estimate")).toEqual({ delivery: null, deliveredAt: null });
    expect(shownBoxDelivery({ ...shippedBox, delivery: "in_transit" }, order, "estimate")).toEqual({ delivery: "in_transit", deliveredAt: null });
  });
});
