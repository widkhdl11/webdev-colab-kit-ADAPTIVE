import type { NextRequest } from "next/server";
import { unsuspendMember } from "@/features/admin-member-suspend/model/suspend-member";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 회원 이용 정지 해제 (member-suspension INV-MS1). 운영자가 아니면 404, 직원은 403. 대표 판정·사유 검사·기록은 DB 가 한 처리로 한다.
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => unsuspendMember(await createRequestSupabase(), body));
}
