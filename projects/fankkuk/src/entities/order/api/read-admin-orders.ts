import type { SupabaseClient } from "@supabase/supabase-js";
import { adminOrderDetailFrom, adminOrderRowsFrom, orderNoOfBox, type AdminOrderDetail, type AdminOrderRow } from "../model/admin-order";
import { isOrderNo } from "../model/order-no";

// 운영자 주문 목록·상세 읽기 (admin-console INV-K22·K23). 로그인한 운영자의 세션 클라이언트로 부른다 —
// 운영자가 아니면 DB 가 빈 결과를 준다. 칸 모양이 다르면 지어내지 않고 실패한다(화면은 읽기 실패로 보인다).

export async function readAdminOrders(client: Pick<SupabaseClient, "rpc">): Promise<AdminOrderRow[]> {
  const { data, error } = await client.rpc("admin_order_rows");
  if (error) throw new Error(`주문 목록을 읽지 못했다: ${error.code}`);
  const rows = adminOrderRowsFrom(data);
  if (!rows) throw new Error("주문 목록의 형식이 다르다");
  return rows;
}

/**
 * null: 없는 주문(번호 꼴이 아니면 DB 를 부르지 않는다). 읽기·형식 실패는 던진다.
 * 그 번호의 주문이 없고 끝이 `-N` 이면 상자 번호로 보고 뗀 번호로 한 번 더 찾는다 — 다른 화면이 상자 번호에 링크를 걸어서다.
 * 번호 그대로 먼저 찾으므로 `FC-001-2` 꼴의 주문번호가 따로 있으면 그 주문이 나온다.
 */
export async function readAdminOrderDetail(client: Pick<SupabaseClient, "rpc">, orderNo: string): Promise<AdminOrderDetail | null> {
  const exact = await readExact(client, orderNo);
  if (exact !== null) return exact;
  const base = orderNoOfBox(orderNo);
  return base ? readExact(client, base) : null;
}

async function readExact(client: Pick<SupabaseClient, "rpc">, orderNo: string): Promise<AdminOrderDetail | null> {
  if (!isOrderNo(orderNo)) return null;
  const { data, error } = await client.rpc("admin_order_detail", { p_order_no: orderNo });
  if (error) throw new Error(`주문 상세를 읽지 못했다: ${error.code}`);
  const detail = adminOrderDetailFrom(data);
  if (detail === undefined) throw new Error("주문 상세의 형식이 다르다");
  return detail;
}
