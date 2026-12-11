import { readViewer } from "@/entities/session/model/viewer";
import { saveNotifySettings } from "@/features/notify-settings/model/save-notify-settings";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 알림 수신 설정 저장 — 팬(/me 「알림」)과 크리에이터(/creator/account) 둘 다(notification-preferences INV-NP1).
// 같은 사이트의 JSON 만, 응답은 캐시하지 않는다(my-account INV-A6). 사람은 세션에서 확인한 사람이고, 계정 ID 는 받지 않는다 —
// DB 저장 함수가 로그인 토큰의 계정 값만 고치고, 끌 수 없는 알림을 끄는 요청은 DB 가 거부한다.
export async function POST(req: Request) {
  return handlePrivateJsonPost(req, async (body) => {
    const supabase = await createRequestSupabase();
    const result = await saveNotifySettings({ client: supabase, viewer: await readViewer(supabase) }, body);
    return result.ok ? { status: 200, body: { settings: result.wire } } : { status: result.status, body: { message: result.message } };
  });
}
