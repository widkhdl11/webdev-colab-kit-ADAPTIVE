import { readViewer } from "@/entities/session/model/viewer";
import { repick } from "@/features/revgift-box-manage/model/box-intake";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 「이전 단계」의 보낼 팬 다시 고르기 (revgift-box INV-GB8b ①). 주인·상태·주소 사본은 DB 함수가 선물함 줄을 잠근 뒤 판정한다.
export async function POST(req: Request, { params }: { params: Promise<{ boxId: string }> }) {
  const { boxId } = await params;
  return handlePrivateJsonPost(req, async (body) => {
    const supabase = await createRequestSupabase();
    const r = await repick({ client: supabase, viewer: await readViewer(supabase) }, boxId, body);
    return r.ok ? { status: 200, body: { status: r.status } } : { status: r.status, body: { message: r.message } };
  });
}
