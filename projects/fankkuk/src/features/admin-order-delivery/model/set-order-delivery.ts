import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ORDER_NO_PATTERN } from "@/entities/order/model/order-no";
import { readAdminAccess } from "@/entities/session/api/read-admin-access";
import { MESSAGE_NOT_FOUND, pgErrorReply } from "@/shared/lib/http/pg-error-reply";
import type { JsonReply } from "@/shared/lib/http/private-json";

// 대표의 배송 완료·되돌리기 (delivery-status INV-DS15). 택배사 연결 전(estimate)에 출고된 팬 선물 주문의 배송 칸을 대표가 바꾼다 —
// 운영자가 아니면 404, 직원 운영자는 403. 대표 판정·설정값·주문 상태·기록 한 줄은 DB 함수가 최종으로 한다. 여기서는 어긋난 입력을 DB 까지 보내지 않는다.

export const ORDER_DELIVERY_TARGETS = ["delivered", "in_transit"] as const;
export type OrderDeliveryTarget = (typeof ORDER_DELIVERY_TARGETS)[number];

const MESSAGE_OWNER_ONLY = "배송 상태는 대표만 바꿀 수 있어요.";
export const MESSAGE_NOT_CHANGEABLE = "배송 상태를 바꿀 수 있는 주문이 아니에요. 새로고침해 주세요.";
const MESSAGE_BAD_INPUT = "주문번호나 바꿀 배송 상태가 올바르지 않아요.";
const MESSAGE_FAILED = "배송 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.";

const bodyShape = z.object({ orderNo: z.string().regex(ORDER_NO_PATTERN), to: z.enum(ORDER_DELIVERY_TARGETS) }).strict();

export type OrderDeliveryWrite = z.input<typeof bodyShape>;

/** client = 로그인한 사람의 세션 클라이언트. 대표 판정과 기록의 「누가」는 DB 가 그 토큰의 사람으로 한다 — 관리자 키를 쓰면 이 판정이 사라진다. */
export async function setOrderDelivery(client: Pick<SupabaseClient, "rpc">, body: unknown): Promise<JsonReply> {
  const access = await readAdminAccess(client);
  if (access === "not_found") return { status: 404, body: { message: MESSAGE_NOT_FOUND } };
  if (access !== "owner") return { status: 403, body: { message: MESSAGE_OWNER_ONLY } };
  const shaped = bodyShape.safeParse(body);
  if (!shaped.success) return { status: 400, body: { message: MESSAGE_BAD_INPUT } };
  const { error } = await client.rpc("admin_set_order_delivery", { p_order_no: shaped.data.orderNo, p_to: shaped.data.to });
  // 앱이 대표로 본 뒤 DB 가 거부하면(그 사이 대표가 바뀜) 앞의 403 과 같은 문구로
  if (error?.code === "42501") return { status: 403, body: { message: MESSAGE_OWNER_ONLY } };
  if (error) return pgErrorReply(error.code, { limit: MESSAGE_BAD_INPUT, conflict: MESSAGE_NOT_CHANGEABLE, failed: MESSAGE_FAILED });
  return { status: 200, body: { ok: true } };
}
