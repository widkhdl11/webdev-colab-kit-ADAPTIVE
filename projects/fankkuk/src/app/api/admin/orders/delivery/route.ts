import type { NextRequest } from "next/server";
import { setOrderDelivery } from "@/features/admin-order-delivery/model/set-order-delivery";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 대표의 배송 완료·되돌리기 (delivery-status INV-DS15). 운영자가 아니면 404, 직원 운영자는 403, 바꿀 수 없는 주문이면 409.
// 로그인한 사람의 세션 클라이언트로 DB 를 부른다 — 대표 판정과 기록의 「누가」는 DB 가 그 토큰의 사람으로 한다. 관리자 키를 쓰지 않는다.
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => setOrderDelivery(await createRequestSupabase(), body));
}
