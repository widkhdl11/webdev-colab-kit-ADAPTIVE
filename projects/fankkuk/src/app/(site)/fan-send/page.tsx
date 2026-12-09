import type { Metadata } from "next";
import { FanSendPage } from "@/widgets/fan-send/ui/fan-send-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { PublicHeader } from "@/widgets/public-header/ui/public-header";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

// 팬에게 보내기 공개 소개 — 검색·공유 링크로 들어오는 페이지. 사이트 메뉴·화면에서는 링크를 두지 않는다(DECISIONS 2026-12-03).
// 검색 결과 설명은 시안(fan-send-editorial-20261204) 의 description 그대로.
export const metadata: Metadata = {
  title: "팬에게 보내기",
  description: "팬에게 줄 선물을 한 상자에 모아 보내세요. 팬꾹이 팬별로 실측하고 각 팬의 주소로 발송합니다.",
  alternates: { canonical: "/fan-send" },
};

export const dynamic = "force-dynamic";

// 로그인 전은 공개 소개 페이지 공용 상단바(/pricing 과 같이), 로그인한 팬·크리에이터는 다른 화면과 같은 로그인 뒤 틀(DECISIONS 2026-12-09 — 역할 홈으로 가는 상단바 버튼은 없앰).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  return (
    <>
      {viewer?.role === "fan" || viewer?.role === "creator" ? <SiteHeader {...await readSiteHeader(supabase, viewer, "/fan-send")} /> : <PublicHeader />}
      <FanSendPage />
      <SiteFooter />
    </>
  );
}
