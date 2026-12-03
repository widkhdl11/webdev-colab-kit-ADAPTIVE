import type { NextRequest } from "next/server";
import { suspendMember } from "@/features/admin-member-suspend/model/suspend-member";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 회원 이용 정지 (member-suspension INV-MS1). 운영자가 아니면 404, 직원은 403. 대표 판정·사유 검사·기록·로그인 막기·세션 끊기는 DB 가 한 처리로 한다.
// DB 는 로그인한 대표의 세션 클라이언트로 부른다(대표 판정·기록의 「누가」) — 관리자 키를 쓰지 않는다.
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => suspendMember(await createRequestSupabase(), body));
}
