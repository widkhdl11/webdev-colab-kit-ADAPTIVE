import { z } from "zod";
import { INVOICE_TIERS, SURCHARGE_REGIONS, type InvoiceTier, type SurchargeRegion } from "@/entities/revgift-box/model/box-tiers";

// 운영자 선물함 결제 요청 현황 (revgift-box INV-GB28). DB 함수 office_gift_box_invoices 가 명세서마다 저장된 값을 그대로 준다 —
// 금액·줄·큰 상자는 명세서를 만든 순간의 값이고(INV-GB13) 여기서 다시 계산하지 않는다. 팬은 닉네임까지만, 주소·연락처·6자리는 오지 않는다.
// 취소한 명세서(INV-GB29)는 voided — 취소 기록에 남긴 값 그대로. 멈춘 선물함의 가장 최근 취소 줄에만 paused 와 지금 큰 상자(착불을 고칠 대상)가 온다.
// 취소 칸들은 그 칸이 없는 DB(마이그레이션 전)도 받는다. 꼴이 다른 답은 null — 부르는 쪽이 오류로 던진다.

export const INVOICE_VIEW_STATUSES = ["requested", "confirming", "paid", "overdue", "cancelled", "voided"] as const;
export type InvoiceViewStatus = (typeof INVOICE_VIEW_STATUSES)[number];

export const INVOICE_VIEW_STATUS_NAME: Record<InvoiceViewStatus, string> = {
  requested: "결제 요청",
  confirming: "승인 중",
  paid: "결제 완료",
  overdue: "기한 지남",
  cancelled: "취소",
  voided: "결제 요청 취소",
};

/** INV-GB29 ①: 대표가 취소할 수 있는 상태 — 승인 중·완료는 DB 도 거부한다 */
export const INVOICE_CANCELLABLE: readonly InvoiceViewStatus[] = ["requested", "overdue"];

export type GiftBoxInvoiceLine = {
  lineNo: number;
  nickname: string;
  tier: InvoiceTier;
  shippingFeeKrw: number;
  surchargeRegion: SurchargeRegion;
  surchargeKrw: number;
  serviceFeeKrw: number;
  earlyRate: boolean;
  amountKrw: number;
};

export type GiftBoxInvoiceCarton = { receivedAt: string; waybillNo: string | null; codFeeKrw: number };
export type GiftBoxCurrentCarton = GiftBoxInvoiceCarton & { id: string };

export type GiftBoxInvoice = {
  id: string;
  boxId: string;
  boxName: string;
  creatorName: string;
  createdAt: string;
  dueAt: string;
  status: InvoiceViewStatus;
  fanCount: number;
  amountKrw: number;
  shippingFeeKrw: number;
  serviceFeeKrw: number;
  cartonCodKrw: number;
  lines: GiftBoxInvoiceLine[];
  cartons: GiftBoxInvoiceCarton[];
  cancelledAt: string | null;
  cancelReason: string | null;
  paused: boolean;
  currentCartons: GiftBoxCurrentCarton[];
};

const won = z.number().int().nonnegative();
const rows = z.array(
  z
    .object({
      id: z.string().uuid(),
      box_id: z.string().uuid(),
      box_name: z.string(),
      creator_name: z.string(),
      created_at: z.string(),
      due_at: z.string(),
      status: z.enum(INVOICE_VIEW_STATUSES),
      fan_count: z.number().int().nonnegative(),
      amount_krw: z.number().int().positive(),
      shipping_fee_krw: won,
      service_fee_krw: won,
      carton_cod_krw: won,
      lines: z.array(
        z
          .object({
            line_no: z.number().int().positive(),
            nickname: z.string(),
            tier: z.enum(INVOICE_TIERS),
            shipping_fee_krw: won,
            surcharge_region: z.enum(SURCHARGE_REGIONS),
            surcharge_krw: won,
            service_fee_krw: won,
            early_rate: z.boolean(),
            amount_krw: won,
          })
          .strict(),
      ),
      cartons: z.array(z.object({ received_at: z.string(), waybill_no: z.string().nullable(), cod_fee_krw: won }).strict()),
      cancelled_at: z.string().nullable().optional(),
      cancel_reason: z.string().nullable().optional(),
      paused: z.boolean().optional(),
      current_cartons: z
        .array(z.object({ id: z.string().uuid(), received_at: z.string(), waybill_no: z.string().nullable(), cod_fee_krw: won }).strict())
        .optional(),
    })
    .strict(),
);

export function giftBoxInvoicesFromRows(data: unknown): GiftBoxInvoice[] | null {
  const parsed = rows.safeParse(data);
  if (!parsed.success) return null;
  return parsed.data.map((r) => ({
    id: r.id,
    boxId: r.box_id,
    boxName: r.box_name,
    creatorName: r.creator_name,
    createdAt: r.created_at,
    dueAt: r.due_at,
    status: r.status,
    fanCount: r.fan_count,
    amountKrw: r.amount_krw,
    shippingFeeKrw: r.shipping_fee_krw,
    serviceFeeKrw: r.service_fee_krw,
    cartonCodKrw: r.carton_cod_krw,
    lines: r.lines.map((l) => ({
      lineNo: l.line_no,
      nickname: l.nickname,
      tier: l.tier,
      shippingFeeKrw: l.shipping_fee_krw,
      surchargeRegion: l.surcharge_region,
      surchargeKrw: l.surcharge_krw,
      serviceFeeKrw: l.service_fee_krw,
      earlyRate: l.early_rate,
      amountKrw: l.amount_krw,
    })),
    cartons: r.cartons.map((c) => ({ receivedAt: c.received_at, waybillNo: c.waybill_no, codFeeKrw: c.cod_fee_krw })),
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? null,
    paused: r.paused === true,
    currentCartons: (r.current_cartons ?? []).map((c) => ({ id: c.id, receivedAt: c.received_at, waybillNo: c.waybill_no, codFeeKrw: c.cod_fee_krw })),
  }));
}
