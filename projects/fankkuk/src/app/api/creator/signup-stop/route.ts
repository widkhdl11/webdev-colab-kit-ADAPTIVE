import { readViewer } from "@/entities/session/model/viewer";
import { recordSignupStop } from "@/features/creator-signup-stop/model/record-signup-stop";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 가입 마지막 화면의 「나중에 하기」 기록(creator-verification INV-V23). 같은 사이트의 JSON 요청만 받고, 응답에 no-store 를 붙인다.
// 누구의 기록인지는 세션에서 확인한 사람이다 — 본문에는 종류 하나만 온다.
export async function POST(req: Request) {
  return handlePrivateJsonPost(req, async (body) => {
    const session = await createRequestSupabase();
    return recordSignupStop({ session, viewer: await readViewer(session) }, body);
  });
}
