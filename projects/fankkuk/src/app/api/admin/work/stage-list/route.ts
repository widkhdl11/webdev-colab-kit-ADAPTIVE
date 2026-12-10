import type { NextRequest } from "next/server";
import { stagePageReply } from "@/entities/parcel/api/stage-reads";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 작업대 단계별 목록의 「더 보기」 (office-workflow INV-W18). 같은 사이트의 JSON 만, 응답은 캐시하지 않는다.
// 로그인한 사람의 세션 클라이언트로 DB 를 부른다 — 운영자인지는 DB 함수가 본다(관리자 키 금지).
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => stagePageReply(await createRequestSupabase(), body));
}
