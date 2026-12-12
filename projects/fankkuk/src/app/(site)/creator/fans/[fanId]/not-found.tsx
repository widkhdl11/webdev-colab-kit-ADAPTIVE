import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader, type SiteHeaderProps } from "@/widgets/site-header/ui/site-header";
import { StatusPage } from "@/widgets/status-page/ui/status-page";

// 볼 수 없는 팬(팔로우 안 함 · 정지 · 탈퇴 · 없는 id)의 없는 화면 — 넷을 구별하지 않는다(스펙 creator-fan-profile INV-CP1 · CP5).
// 전체 없는 화면과 같은 틀이고 「입력한 주소를 확인해 주세요」만 뺐다 — 사이드바·목록에서 눌러 온 주소라 입력 문제가 아니다(승인 시안 notes 「문구」).
async function headerOrGuest(): Promise<SiteHeaderProps> {
  try {
    const { supabase, viewer } = await loadSession();
    return await readSiteHeader(supabase, viewer, "/creator/fans");
  } catch (err) {
    unstable_rethrow(err);
    console.error("[creator/fans not-found] 상단 바 읽기 실패 — 로그인 전 상단 바로 그린다", err);
    return { role: "guest", current: "/" };
  }
}

export default async function NotFound() {
  const header = await headerOrGuest();
  return (
    <>
      <SiteHeader {...header} />
      <StatusPage
        title="페이지를 찾을 수 없습니다"
        description="페이지가 이동되거나 삭제되었을 수 있습니다."
        actions={
          <>
            <Link className="btn" href="/">
              홈으로
            </Link>
            <Link className="btn btn--line" href="/support">
              고객센터
            </Link>
          </>
        }
      />
      <SiteFooter />
    </>
  );
}
