import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOrderDetail } from "@/entities/order/model/admin-order";
import type { PaymentRow } from "@/entities/payment/model/payment-rows";

// 운영자 주문 상세 (admin-console INV-K23, 화면 명세 admin-orders). 라우터만 가짜로 둔다 — 시험 대상은 누구에게 무엇이 보이는지다.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }));

import { OrderDetail } from "./order-detail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const summary = {
  orderNo: "FC-ABC123",
  stage: "registered" as const,
  fanNickname: "별빛",
  creatorName: "하루",
  itemKind: "인형",
  itemCategory: "doll",
  anniversaryName: null,
  paidAt: "2026-12-09T02:00:00Z",
};

function found(over: Partial<Extract<AdminOrderDetail, { kind: "found" }>> = {}): AdminOrderDetail {
  return {
    kind: "found",
    summary,
    approval: { state: "approved", approvedAt: "2026-12-09T05:00:00Z", dueAt: null, signature: { method: "kakao", signedAt: "2026-12-09T05:00:00Z" }, cancellations: [] },
    payments: [{ kind: "initial", boxSeq: null, amountKrw: 6900, goodsKrw: 0, serviceFeeKrw: 1400, inspectionFeeKrw: 1500, shippingFeeKrw: 4000, status: "done", paidAt: "2026-12-09T02:00:00Z" }],
    boxes: [
      { seq: 1, declaredTier: "small", measuredTier: null, receivedAt: null, inspection: null, inspectedAt: null, shippedAt: null, waybillNo: null, courier: null, delivery: null, deliveredAt: null, missingAt: null },
    ],
    cancellation: null,
    refunds: [],
    ...over,
  };
}

const dueRow = {
  unitKind: "gift",
  unitId: "00000000-0000-4000-a000-0000000000aa",
  orderNo: "FC-ABC123",
  paymentKind: "initial",
  payerNickname: "별빛",
  amountKrw: 6900,
  goodsKrw: 0,
  serviceFeeKrw: 1400,
  inspectionFeeKrw: 1500,
  shippingFeeKrw: 4000,
  paidAt: "2026-12-09T02:00:00Z",
  refund: { status: "due", amountKrw: 6900, error: null },
  needsReview: false,
  retryClosed: false,
  approval: null,
  creatorName: "하루",
} satisfies PaymentRow;

function render(node: React.ReactNode) {
  act(() => root.render(node));
  return host;
}
const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent?.trim() ?? "");

describe("INV-K23: 주문 상세", () => {
  it("INV-K23 (S23b): 서명 방식 — 카카오는 「카카오톡 인증서」, 시험용은 「시험용 서명」, 서명이 없으면 「—」", () => {
    render(<OrderDetail state="found" detail={found()} access="staff" refundRows={[]} />);
    expect(host.textContent).toContain("카카오톡 인증서");
    expect(host.textContent).not.toContain("시험용 서명");

    const fake = found({ approval: { state: "approved", approvedAt: "2026-12-09T05:00:00Z", dueAt: null, signature: { method: "fake", signedAt: "2026-12-09T05:00:00Z" }, cancellations: [] } });
    render(<OrderDetail state="found" detail={fake} access="staff" refundRows={[]} />);
    expect(host.textContent).toContain("시험용 서명");
    expect(host.textContent).not.toContain("카카오톡 인증서");

    const waiting = found({ approval: { state: "waiting", approvedAt: null, dueAt: "2026-12-16T02:00:00Z", signature: null, cancellations: [] } });
    render(<OrderDetail state="found" detail={waiting} access="staff" refundRows={[]} />);
    const dd = [...host.querySelectorAll("dt")].find((d) => d.textContent === "서명 방식")?.nextElementSibling;
    expect(dd?.textContent).toBe("—");
    expect(host.textContent).toContain("승인 기한");
  });

  it("INV-K23 (S23c): 승인 취소 기록은 있을 때만 — 입고 전/뒤 · 누가 · 취소된 서명의 방식", () => {
    render(<OrderDetail state="found" detail={found()} access="staff" refundRows={[]} />);
    expect(host.textContent).not.toContain("승인 취소 기록");
    const canceled = found({
      approval: {
        state: "approved",
        approvedAt: "2026-12-09T05:00:00Z",
        dueAt: null,
        signature: { method: "kakao", signedAt: "2026-12-09T05:00:00Z" },
        cancellations: [{ canceledAt: "2026-12-09T04:00:00Z", phase: "before_inbound", by: "creator", signatureMethod: "fake" }],
      },
    });
    render(<OrderDetail state="found" detail={canceled} access="staff" refundRows={[]} />);
    const line = [...host.querySelectorAll("li")].map((l) => l.textContent).join("\n");
    expect(line).toContain("입고 전");
    expect(line).toContain("크리에이터");
    expect(line).toContain("취소된 서명 시험용 서명");
  });

  it("INV-K23·K7 (S23g): 직원에게는 환불 버튼·취소 양식이 없고, 대표에게는 있다", () => {
    render(<OrderDetail state="found" detail={found()} access="staff" refundRows={[dueRow]} />);
    expect(buttons().some((b) => b.includes("환불"))).toBe(false);
    expect(buttons().some((b) => b.includes("취소하기"))).toBe(false);

    render(<OrderDetail state="found" detail={found()} access="owner" refundRows={[dueRow]} />);
    expect(buttons().some((b) => b.includes("환불"))).toBe(true);
    expect(buttons()).toContain("입고 뒤 취소하기");
    expect(buttons()).toContain("크리에이터 사정 취소하기");
  });

  it("INV-K23·K7: 취소 양식은 DB 가 취소를 받는 단계에서만 — 출고·취소된 주문에는 없다", () => {
    for (const stage of ["shipped", "canceled", "rejected", "expired", "label_printed"] as const) {
      render(<OrderDetail state="found" detail={found({ summary: { ...summary, stage } })} access="owner" refundRows={[]} />);
      expect(buttons(), stage).not.toContain("입고 뒤 취소하기");
      expect(buttons(), stage).not.toContain("크리에이터 사정 취소하기");
    }
    render(<OrderDetail state="found" detail={found({ summary: { ...summary, stage: "inspected" } })} access="owner" refundRows={[]} />);
    expect(buttons()).toContain("입고 뒤 취소하기");
  });

  it("INV-K23: 취소·환불 구역은 기록이 있을 때만", () => {
    render(<OrderDetail state="found" detail={found()} access="staff" refundRows={[]} />);
    expect(host.querySelector('section[aria-labelledby="order-cancel"]')).toBeNull();
    render(
      <OrderDetail
        state="found"
        detail={found({ cancellation: { kind: "received", canceledAt: "2026-12-10T01:00:00Z", by: "operator" }, refunds: [] })}
        access="staff"
        refundRows={[]}
      />,
    );
    expect(host.querySelector('section[aria-labelledby="order-cancel"]')?.textContent).toContain("입고 뒤 취소");
  });

  it("INV-K23 (S23f): 결제 전 주문은 요약과 「결제를 마치지 않은 주문이에요.」 — 승인·상자 구역이 없다", () => {
    render(<OrderDetail state="found" detail={{ kind: "unpaid", summary: { ...summary, paidAt: null } }} access="owner" refundRows={[]} />);
    expect(host.textContent).toContain("결제를 마치지 않은 주문이에요.");
    expect(host.querySelector('section[aria-labelledby="order-approval"]')).toBeNull();
    expect(host.querySelector('section[aria-labelledby="order-boxes"]')).toBeNull();
  });

  it("INV-K23 (S23e, 실패경로): 없는 주문과 읽기 실패는 다른 문구 — 둘 다 주문 목록 링크", () => {
    render(<OrderDetail state="not_found" />);
    expect(host.textContent).toContain("주문을 찾을 수 없어요.");
    expect(host.querySelector('a[href="/admin/orders"]')).not.toBeNull();
    render(<OrderDetail state="error" />);
    expect(host.textContent).toContain("주문을 불러오지 못했습니다. 새로고침해 주세요.");
    expect(host.textContent).not.toContain("찾을 수 없어요");
    expect(host.querySelector('a[href="/admin/orders"]')).not.toBeNull();
  });
});

describe("INV-DS15: 출고된 주문의 배송 상태 (대표만 바꾼다)", () => {
  const shippedBox = { seq: 1, declaredTier: "small" as const, measuredTier: null, receivedAt: "2026-12-09T03:00:00Z", inspection: "pass" as const, inspectedAt: "2026-12-09T04:00:00Z", shippedAt: "2026-12-10T01:00:00Z", waybillNo: "123456789012", courier: null, delivery: null, deliveredAt: null, missingAt: null };
  const shipped = found({ summary: { ...summary, stage: "shipped" }, boxes: [shippedBox] });
  const stageText = () => [...host.querySelectorAll("dt")].find((d) => d.textContent === "진행 단계")?.nextElementSibling?.textContent;
  const boxDelivery = () => host.querySelector('section[aria-labelledby="order-boxes"] tbody tr')?.lastElementChild?.textContent;

  it("INV-DS15 (S15): 대표 · estimate · 출고된 주문 — 배송 중이면 「배송 완료로 바꾸기」, 배송 완료면 「배송 중으로 되돌리기」", () => {
    render(<OrderDetail state="found" detail={shipped} access="owner" refundRows={[]} delivery={{ delivery: "in_transit", deliveredAt: null }} deliverySource="estimate" />);
    expect(buttons()).toContain("배송 완료로 바꾸기");
    expect(buttons()).not.toContain("배송 중으로 되돌리기");
    expect(stageText()).toBe("배송 중");
    expect(boxDelivery()).toBe("배송 중");

    render(<OrderDetail state="found" detail={shipped} access="owner" refundRows={[]} delivery={{ delivery: "delivered", deliveredAt: "2026-12-11T01:00:00Z" }} deliverySource="estimate" />);
    expect(buttons()).toContain("배송 중으로 되돌리기");
    expect(buttons()).not.toContain("배송 완료로 바꾸기");
    expect(stageText()).toBe("배송 완료");
    expect(boxDelivery()).toContain("배송 완료");
  });

  it("INV-DS15 ①② (실패경로): 직원 · webhook · 설정값을 못 읽음 · 출고 전 주문에는 버튼이 없다", () => {
    const d = { delivery: "in_transit" as const, deliveredAt: null };
    render(<OrderDetail state="found" detail={shipped} access="staff" refundRows={[]} delivery={d} deliverySource="estimate" />);
    expect(buttons().some((b) => b.includes("배송"))).toBe(false);
    expect(stageText()).toBe("배송 중");
    render(<OrderDetail state="found" detail={shipped} access="owner" refundRows={[]} delivery={d} deliverySource="webhook" />);
    expect(buttons().some((b) => b.includes("배송"))).toBe(false);
    expect(boxDelivery()).toBe("—"); // webhook 이면 상자 칸은 택배사 상태만
    render(<OrderDetail state="found" detail={shipped} access="owner" refundRows={[]} delivery={null} deliverySource={null} />);
    expect(buttons().some((b) => b.includes("배송"))).toBe(false);
    expect(stageText()).toBe("출고");
    render(<OrderDetail state="found" detail={found({ summary: { ...summary, stage: "label_printed" } })} access="owner" refundRows={[]} delivery={null} deliverySource="estimate" />);
    expect(buttons().some((b) => b.includes("배송"))).toBe(false);
  });
});
