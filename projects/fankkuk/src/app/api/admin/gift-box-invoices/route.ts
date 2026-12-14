import type { NextRequest } from "next/server";
import { manageGiftBoxInvoice } from "@/features/office-gift-box/model/manage-gift-box-invoice";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 선물함 결제 요청 취소·착불 고치기·다시 보내기 (revgift-box INV-GB29). 같은 사이트의 JSON 만, 응답은 캐시하지 않는다.
// 로그인한 사람의 세션 클라이언트로 DB 를 부른다(관리자 키를 쓰면 DB 의 대표 판정이 서버 계정 기준이 된다).
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => manageGiftBoxInvoice(await createRequestSupabase(), body));
}
