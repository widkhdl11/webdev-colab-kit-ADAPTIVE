import { z } from "zod";
import { APPROVAL_STATES, type ApprovalState, type CreatorApproval as PaymentApproval } from "@/shared/config/creator-approval";
import type { DeliveryStatusSource } from "@/shared/config/delivery-status";
import { isOrderNo } from "./order-no";

// 운영자 주문 목록·주문 상세 (admin-console INV-K22·K23). DB 읽기 함수 admin_order_rows · admin_order_detail 의 정해진 칸만 받는다 —
// 칸이 하나라도 더 오면(주소·전화·서명 값 같은) 통째로 받지 않는다(INV-K8). 승인 상태는 DB 가 정하고(INV-K21) 여기서는 옮기기만 한다.

export const ORDER_STAGES = ["pending_payment", "registered", "received", "labeled", "inspected", "label_printed", "shipped", "rejected", "expired", "canceled"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export type AdminOrderRow = {
  orderNo: string;
  fanId: string;
  fanNickname: string;
  /** 시드 크리에이터처럼 계정이 없는 크리에이터는 null */
  creatorProfileId: string | null;
  creatorName: string;
  paidAt: string;
  /** 결제 완료가 DB 시각 기준 24시간 안(S22c) */
  recent: boolean;
  boxCount: number;
  stage: OrderStage;
  approval: PaymentApproval;
};

const iso = z.string().min(1);
const rowShape = z
  .object({
    order_no: z.string().min(1),
    fan_id: z.uuid(),
    fan_nickname: z.string(),
    creator_profile_id: z.uuid().nullable(),
    creator_name: z.string(),
    paid_at: iso,
    recent: z.boolean(),
    box_count: z.number().int().min(0),
    stage: z.enum(ORDER_STAGES),
    approval_state: z.enum(APPROVAL_STATES),
    approval_at: iso.nullable(),
    approval_due_at: iso.nullable(),
  })
  .strict();

export function adminOrderRowsFrom(data: unknown): AdminOrderRow[] | null {
  const parsed = z.array(rowShape).safeParse(data);
  if (!parsed.success) return null;
  return parsed.data.map((r) => ({
    orderNo: r.order_no,
    fanId: r.fan_id,
    fanNickname: r.fan_nickname,
    creatorProfileId: r.creator_profile_id,
    creatorName: r.creator_name,
    paidAt: r.paid_at,
    recent: r.recent,
    boxCount: r.box_count,
    stage: r.stage,
    approval: { state: r.approval_state, at: r.approval_at, dueAt: r.approval_due_at },
  }));
}

// ── 주문의 배송 칸 (delivery-status INV-DS15) ────────────────────
// 출고된 주문의 배송 칸(배송 중·배송 완료)과 받은 날짜 — DB 읽기 admin_order_deliveries 의 정해진 칸만 받는다.
// 택배사 연결 전에는 출고 순간 배송 중이 되고(INV-DS1) 대표만 배송 완료로 바꾸거나 되돌린다.

export const ORDER_DELIVERIES = ["in_transit", "delivered"] as const;
export type OrderDelivery = (typeof ORDER_DELIVERIES)[number];
export type AdminOrderDelivery = { delivery: OrderDelivery; deliveredAt: string | null };

const deliveryRowShape = z.object({ order_no: z.string().min(1), delivery: z.enum(ORDER_DELIVERIES), delivered_at: iso.nullable() }).strict();

/** 주문번호 → 배송 칸. 형식이 다르면 null */
export function adminOrderDeliveriesFrom(data: unknown): Map<string, AdminOrderDelivery> | null {
  const parsed = z.array(deliveryRowShape).safeParse(data);
  if (!parsed.success) return null;
  return new Map(parsed.data.map((r) => [r.order_no, { delivery: r.delivery, deliveredAt: r.delivered_at }]));
}

/**
 * 상자 표의 배송 칸. 상자의 배송 칸은 택배사 상태(웹훅)에서 온다 — 택배사 연결 전(estimate)에는 비어 있으므로,
 * 출고된 상자는 주문의 배송 칸(출고 순간 배송 중 · 대표가 바꾼 배송 완료)으로 보인다. 택배사 상태가 있으면 그것이 먼저다.
 */
export function shownBoxDelivery(
  box: Pick<AdminOrderBox, "shippedAt" | "delivery" | "deliveredAt">,
  order: AdminOrderDelivery | null,
  source: DeliveryStatusSource | null,
): { delivery: AdminOrderBox["delivery"]; deliveredAt: string | null } {
  if (box.delivery !== null || source !== "estimate" || box.shippedAt === null || order === null) return { delivery: box.delivery, deliveredAt: box.deliveredAt };
  return { delivery: order.delivery, deliveredAt: order.deliveredAt };
}

// ── 거르기 (INV-K22) ────────────────────

export const ORDER_VIEWS = ["all", "recent", "waiting", "open"] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

const CLOSED_STAGES: ReadonlySet<OrderStage> = new Set(["shipped", "rejected", "expired", "canceled"]);
const CLOSED_APPROVALS: ReadonlySet<ApprovalState> = new Set(["declined", "expired", "canceled"]);

/** 「진행 중」(S22e): 출고 확정·거절·자동 반려·주문 취소가 아닌 주문 */
export function isOpenOrder(row: Pick<AdminOrderRow, "stage" | "approval">): boolean {
  return !CLOSED_STAGES.has(row.stage) && !CLOSED_APPROVALS.has(row.approval.state);
}

export function inOrderView(row: AdminOrderRow, view: OrderView): boolean {
  switch (view) {
    case "all":
      return true;
    case "recent":
      return row.recent;
    case "waiting":
      return row.approval.state === "waiting";
    case "open":
      return isOpenOrder(row);
  }
}

export function orderViewOf(v: string | string[] | undefined): OrderView {
  return typeof v === "string" && (ORDER_VIEWS as readonly string[]).includes(v) ? (v as OrderView) : "all";
}

/** 회원으로 거르기(S22f): 보낸 팬이거나 받은 크리에이터 */
export function orderOfMember(row: AdminOrderRow, memberId: string): boolean {
  return row.fanId === memberId || row.creatorProfileId === memberId;
}

// ── 주문 상세 (INV-K23) ────────────────────

export const SIGNATURE_METHODS = ["kakao", "fake"] as const;
export type SignatureMethod = (typeof SIGNATURE_METHODS)[number];
export type ActorKind = "creator" | "fan" | "operator" | "auto";

const ACTORS = ["creator", "fan", "operator", "auto"] as const;
const TIERS = ["small", "medium", "large", "oversize"] as const;
export type ParcelTier = (typeof TIERS)[number];

const summaryShape = z
  .object({
    order_no: z.string().min(1),
    stage: z.enum(ORDER_STAGES),
    fan_id: z.uuid(),
    fan_nickname: z.string().nullable(),
    creator_profile_id: z.uuid().nullable(),
    creator_name: z.string().nullable(),
    item_kind: z.string(),
    item_category: z.string().nullable(),
    anniversary_name: z.string().nullable(),
    paid_at: iso.nullable(),
  })
  .strict();

const approvalShape = z
  .object({
    state: z.enum(APPROVAL_STATES),
    approved_at: iso.nullable(),
    due_at: iso.nullable(),
    signature: z.object({ method: z.enum(SIGNATURE_METHODS), signed_at: iso }).strict().nullable(),
    cancellations: z.array(
      z
        .object({
          canceled_at: iso,
          phase: z.enum(["before_inbound", "after_inbound"]),
          by: z.enum(ACTORS),
          signature_method: z.enum(SIGNATURE_METHODS).nullable(),
        })
        .strict(),
    ),
  })
  .strict();

const won = z.number().int().min(0);
const paymentShape = z
  .object({
    kind: z.enum(["initial", "difference"]),
    box_seq: z.number().int().nullable(),
    amount_krw: won,
    goods_krw: won,
    service_fee_krw: won,
    inspection_fee_krw: won,
    shipping_fee_krw: won,
    status: z.enum(["done", "review", "pending"]),
    paid_at: iso.nullable(),
  })
  .strict();

const boxShape = z
  .object({
    seq: z.number().int().min(1),
    declared_tier: z.enum(TIERS),
    measured_tier: z.enum(TIERS).nullable(),
    received_at: iso.nullable(),
    inspection: z.enum(["pass", "return", "hold", "confirm"]).nullable(),
    inspected_at: iso.nullable(),
    shipped_at: iso.nullable(),
    waybill_no: z.string().nullable(),
    courier: z.enum(["cj", "post"]).nullable(),
    delivery: z.enum(["picked_up", "in_transit", "delivered"]).nullable(),
    delivered_at: iso.nullable(),
    missing_at: iso.nullable(),
  })
  .strict();

const cancellationShape = z
  .object({ kind: z.enum(["before_inbound", "received", "creator"]), canceled_at: iso.nullable(), by: z.enum(ACTORS).nullable() })
  .strict();

const refundShape = z
  .object({
    payment_kind: z.enum(["initial", "difference"]),
    box_seq: z.number().int().nullable(),
    amount_krw: won,
    status: z.enum(["requesting", "done", "failed"]),
    created_at: iso,
    settled_at: iso.nullable(),
    error: z.string().nullable(),
    manual: z.boolean(),
  })
  .strict();

const detailShape = z.union([
  z.object({ paid: z.literal(false), summary: summaryShape }).strict(),
  z
    .object({
      paid: z.literal(true),
      summary: summaryShape,
      approval: approvalShape,
      payments: z.array(paymentShape),
      boxes: z.array(boxShape),
      cancellation: cancellationShape.nullable(),
      refunds: z.array(refundShape),
    })
    .strict(),
]);

export type AdminOrderSummary = {
  orderNo: string;
  stage: OrderStage;
  fanNickname: string | null;
  creatorName: string | null;
  itemKind: string;
  itemCategory: string | null;
  anniversaryName: string | null;
  paidAt: string | null;
};
export type AdminOrderApproval = {
  state: ApprovalState;
  approvedAt: string | null;
  dueAt: string | null;
  signature: { method: SignatureMethod; signedAt: string } | null;
  cancellations: { canceledAt: string; phase: "before_inbound" | "after_inbound"; by: ActorKind; signatureMethod: SignatureMethod | null }[];
};
export type AdminOrderPayment = {
  kind: "initial" | "difference";
  boxSeq: number | null;
  amountKrw: number;
  goodsKrw: number;
  serviceFeeKrw: number;
  inspectionFeeKrw: number;
  shippingFeeKrw: number;
  status: "done" | "review" | "pending";
  paidAt: string | null;
};
export type AdminOrderBox = {
  seq: number;
  declaredTier: ParcelTier;
  measuredTier: ParcelTier | null;
  receivedAt: string | null;
  inspection: "pass" | "return" | "hold" | "confirm" | null;
  inspectedAt: string | null;
  shippedAt: string | null;
  waybillNo: string | null;
  courier: "cj" | "post" | null;
  delivery: "picked_up" | "in_transit" | "delivered" | null;
  deliveredAt: string | null;
  missingAt: string | null;
};
export type AdminOrderCancellation = { kind: "before_inbound" | "received" | "creator"; canceledAt: string | null; by: ActorKind | null };
export type AdminOrderRefund = {
  paymentKind: "initial" | "difference";
  boxSeq: number | null;
  amountKrw: number;
  status: "requesting" | "done" | "failed";
  createdAt: string;
  settledAt: string | null;
  error: string | null;
  manual: boolean;
};

export type AdminOrderDetail =
  | { kind: "unpaid"; summary: AdminOrderSummary }
  | {
      kind: "found";
      summary: AdminOrderSummary;
      approval: AdminOrderApproval;
      payments: AdminOrderPayment[];
      boxes: AdminOrderBox[];
      cancellation: AdminOrderCancellation | null;
      refunds: AdminOrderRefund[];
    };

/** null 이면 없는 주문(또는 운영자가 아님 — DB 가 같은 빈 결과를 준다, S23e). 형식이 다르면 undefined. */
export function adminOrderDetailFrom(data: unknown): AdminOrderDetail | null | undefined {
  if (data === null) return null;
  const parsed = detailShape.safeParse(data);
  if (!parsed.success) return undefined;
  const d = parsed.data;
  const s = d.summary;
  const summary: AdminOrderSummary = {
    orderNo: s.order_no,
    stage: s.stage,
    fanNickname: s.fan_nickname,
    creatorName: s.creator_name,
    itemKind: s.item_kind,
    itemCategory: s.item_category,
    anniversaryName: s.anniversary_name,
    paidAt: s.paid_at,
  };
  if (!d.paid) return { kind: "unpaid", summary };
  return {
    kind: "found",
    summary,
    approval: {
      state: d.approval.state,
      approvedAt: d.approval.approved_at,
      dueAt: d.approval.due_at,
      signature: d.approval.signature ? { method: d.approval.signature.method, signedAt: d.approval.signature.signed_at } : null,
      cancellations: d.approval.cancellations.map((c) => ({ canceledAt: c.canceled_at, phase: c.phase, by: c.by, signatureMethod: c.signature_method })),
    },
    payments: d.payments.map((p) => ({
      kind: p.kind,
      boxSeq: p.box_seq,
      amountKrw: p.amount_krw,
      goodsKrw: p.goods_krw,
      serviceFeeKrw: p.service_fee_krw,
      inspectionFeeKrw: p.inspection_fee_krw,
      shippingFeeKrw: p.shipping_fee_krw,
      status: p.status,
      paidAt: p.paid_at,
    })),
    boxes: d.boxes.map((b) => ({
      seq: b.seq,
      declaredTier: b.declared_tier,
      measuredTier: b.measured_tier,
      receivedAt: b.received_at,
      inspection: b.inspection,
      inspectedAt: b.inspected_at,
      shippedAt: b.shipped_at,
      waybillNo: b.waybill_no,
      courier: b.courier,
      delivery: b.delivery,
      deliveredAt: b.delivered_at,
      missingAt: b.missing_at,
    })),
    cancellation: d.cancellation ? { kind: d.cancellation.kind, canceledAt: d.cancellation.canceled_at, by: d.cancellation.by } : null,
    refunds: d.refunds.map((r) => ({
      paymentKind: r.payment_kind,
      boxSeq: r.box_seq,
      amountKrw: r.amount_krw,
      status: r.status,
      createdAt: r.created_at,
      settledAt: r.settled_at,
      error: r.error,
      manual: r.manual,
    })),
  };
}

/**
 * 상자 번호(주문번호 + `-N`) → 주문번호. 끝의 `-N` 하나만 뗀다. 떼고 난 값이 주문번호 꼴이 아니면 null.
 * 주문번호 자체도 `FC-001-2`(상자 나눔) 꼴일 수 있어서, 상자 번호라는 것을 아는 자리(결제 내역의 상자 줄)에서만 쓴다.
 */
export function orderNoOfBox(boxNo: string): string | null {
  const m = /^(.+)-[0-9]{1,2}$/.exec(boxNo);
  return m && isOrderNo(m[1]!) ? m[1]! : null;
}

/**
 * 운영자가 이 주문을 취소할 수 있는 단계인가 — 입고 뒤 취소·크리에이터 사정 취소 둘 다 DB 가 같은 단계만 받는다
 * (admin_cancel_received_gift · admin_cancel_for_creator: registered·received·labeled·inspected, 출고 전). 화면은 이 단계에서만 양식을 그린다.
 */
export const OPERATOR_CANCELABLE_STAGES: readonly OrderStage[] = ["registered", "received", "labeled", "inspected"];

export function canOperatorCancel(stage: OrderStage): boolean {
  return OPERATOR_CANCELABLE_STAGES.includes(stage);
}

export function adminOrderHref(orderNo: string): string {
  return `/admin/orders/${encodeURIComponent(orderNo)}`;
}

/**
 * 운영자 화면에 찍힌 번호 → 주문 상세 주소. 번호를 그대로 건다 — 상자 번호(`FC-ABC12-2`)여도 상세 화면이
 * 그 번호의 주문이 없을 때 끝의 `-N` 을 뗀 주문을 찾는다(readAdminOrderDetail). 팬 선물 번호 꼴이 아니면(RG-… 등) null — 링크 없음.
 */
export function adminOrderHrefOf(no: string): string | null {
  return isOrderNo(no) ? adminOrderHref(no) : null;
}
