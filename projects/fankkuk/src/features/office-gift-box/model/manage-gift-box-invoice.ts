import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readAdminAccess } from "@/entities/session/api/read-admin-access";
import { MESSAGE_FORBIDDEN, MESSAGE_NOT_FOUND } from "@/shared/lib/http/pg-error-reply";
import type { JsonReply } from "@/shared/lib/http/private-json";
import { COD_MAX_KRW } from "./scan-gift-box";

// 선물함 결제 요청 취소·다시 보내기의 서버 쪽 (revgift-box INV-GB29).
// - cancel: 명세서 하나를 사유와 함께 취소한다(결제 「승인 중」·완료면 DB 가 거부). 선물함은 실측 끝 단계로 돌아가 멈춘다
// - cod: 멈춘 선물함의 받은 큰 상자 착불 금액을 고친다
// - resume: 멈춤을 풀고 평소 조건으로 명세서를 낸다. 조건이 안 맞으면 not_ready
// 운영자가 아니면 404, 대표가 아니면 403(DB 도 대표가 아니면 거부한다). 금액은 서버가 계산한다 — 금액을 넣는 칸은 없다.

export const INVOICE_REASON_MAX = 200;
export const INVOICE_MANAGE_MESSAGE = {
  reason: `취소 사유를 1~${INVOICE_REASON_MAX}자로 적어 주세요.`,
  cod: `착불 금액은 0원 이상 ${COD_MAX_KRW.toLocaleString("ko-KR")}원 이하의 원 단위 숫자로 입력해 주세요.`,
  started: "결제가 시작됐거나 끝난 결제 요청은 취소할 수 없어요.",
  sending: "크리에이터에게 결제 요청 알림을 보내는 중이에요. 몇 분 뒤 다시 눌러 주세요.",
  notPaused: "결제 요청을 취소한 선물함에서만 할 수 있어요.",
  notReady: "아직 결제 요청을 보낼 수 없어요. 확인 필요가 남았거나 실측하지 않은 선물이 있는지 입고·실측 화면에서 확인해 주세요.",
} as const;
const FAILED = "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
const MESSAGE_SHAPE = "입력한 값의 형식이 맞지 않아요.";

const bodyShape = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("cancel"), invoiceId: z.string().uuid(), reason: z.string().trim().min(1).max(INVOICE_REASON_MAX) }).strict(),
  z.object({ kind: z.literal("cod"), cartonId: z.string().uuid(), codFeeKrw: z.number().int().min(0).max(COD_MAX_KRW) }).strict(),
  z.object({ kind: z.literal("resume"), boxId: z.string().uuid() }).strict(),
]);
export type GiftBoxInvoiceWrite = z.input<typeof bodyShape>;

const resumeReply = z.discriminatedUnion("result", [
  z.object({ result: z.literal("issued"), invoice_id: z.string().uuid() }).strict(),
  z.object({ result: z.literal("not_ready") }).strict(),
]);

function errorReply(code: string | undefined, conflict: string, badInput: string): JsonReply {
  if (code === "55006") return { status: 409, body: { message: INVOICE_MANAGE_MESSAGE.sending } }; // 결제 요청 알림 보내는 중(취소만 낸다)
  if (code === "42501") return { status: 403, body: { message: MESSAGE_FORBIDDEN } };
  if (code === "22023") return { status: 400, body: { message: badInput } };
  if (code === "P0002") return { status: 404, body: { message: MESSAGE_NOT_FOUND } };
  if (code === "55000") return { status: 409, body: { message: conflict } };
  return { status: 500, body: { message: FAILED } };
}

export async function manageGiftBoxInvoice(client: Pick<SupabaseClient, "rpc">, body: unknown): Promise<JsonReply> {
  const access = await readAdminAccess(client);
  if (access === "not_found") return { status: 404, body: { message: MESSAGE_NOT_FOUND } };
  if (access !== "owner") return { status: 403, body: { message: MESSAGE_FORBIDDEN } };
  const shaped = bodyShape.safeParse(body);
  if (!shaped.success) {
    const kind = (body as { kind?: unknown } | null)?.kind;
    return { status: 400, body: { message: kind === "cancel" ? INVOICE_MANAGE_MESSAGE.reason : kind === "cod" ? INVOICE_MANAGE_MESSAGE.cod : MESSAGE_SHAPE } };
  }
  const input = shaped.data;

  if (input.kind === "cancel") {
    const { error } = await client.rpc("office_gift_box_cancel_invoice", { p_invoice_id: input.invoiceId, p_reason: input.reason });
    if (error) return errorReply(error.code, INVOICE_MANAGE_MESSAGE.started, INVOICE_MANAGE_MESSAGE.reason);
    return { status: 200, body: { result: "cancelled" } };
  }
  if (input.kind === "cod") {
    const { error } = await client.rpc("office_gift_box_set_carton_cod", { p_carton_id: input.cartonId, p_cod_fee_krw: input.codFeeKrw });
    if (error) return errorReply(error.code, INVOICE_MANAGE_MESSAGE.notPaused, INVOICE_MANAGE_MESSAGE.cod);
    return { status: 200, body: { result: "saved" } };
  }
  const { data, error } = await client.rpc("office_gift_box_resume_invoice", { p_box_id: input.boxId });
  if (error) return errorReply(error.code, INVOICE_MANAGE_MESSAGE.notPaused, MESSAGE_SHAPE);
  const r = resumeReply.safeParse(data);
  if (!r.success) return { status: 500, body: { message: FAILED } };
  if (r.data.result === "not_ready") return { status: 409, body: { message: INVOICE_MANAGE_MESSAGE.notReady } };
  return { status: 200, body: { result: "issued" } };
}
