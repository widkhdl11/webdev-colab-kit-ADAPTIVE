import { readViewer } from "@/entities/session/model/viewer";
import { backToTiers } from "@/features/revgift-box-manage/model/box-intake";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 큰 상자 보내기 → 상자 고르기 (revgift-box INV-GB8b ②). 큰 상자가 하나도 들어오기 전에만 — DB 함수가 선물함 줄을 잠근 뒤 판정한다.
export async function POST(req: Request, { params }: { params: Promise<{ boxId: string }> }) {
  const { boxId } = await params;
  return handlePrivateJsonPost(req, async () => {
    const supabase = await createRequestSupabase();
    const r = await backToTiers({ client: supabase, viewer: await readViewer(supabase) }, boxId);
    return r.ok ? { status: 200, body: { ok: true } } : { status: r.status, body: { message: r.message } };
  });
}
