import type { SupabaseClient } from "@supabase/supabase-js";
import { giftBoxInvoicesFromRows, type GiftBoxInvoice } from "../model/gift-box-invoices";

// 운영자 선물함 결제 요청 현황 읽기 (revgift-box INV-GB28). 로그인한 운영자의 세션 클라이언트로 부른다 —
// 운영자가 아니면 DB 가 42501 로 거부하고, 서버(서비스) 키에는 실행 권한이 없다. 꼴이 다른 답은 오류로 던진다.
export async function readGiftBoxInvoices(client: Pick<SupabaseClient, "rpc">): Promise<GiftBoxInvoice[]> {
  const { data, error } = await client.rpc("office_gift_box_invoices");
  if (error) throw new Error(`선물함 결제 요청 현황을 읽지 못했다: ${error.code}`);
  const parsed = giftBoxInvoicesFromRows(data);
  if (parsed === null) throw new Error("선물함 결제 요청 현황의 형식이 다르다");
  return parsed;
}
