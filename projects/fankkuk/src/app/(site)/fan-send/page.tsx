import type { Metadata } from "next";
import { FanSendPage } from "@/widgets/fan-send/ui/fan-send-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { PublicHeader } from "@/widgets/public-header/ui/public-header";
import { loadSession, signedInHome } from "@/widgets/site-header/api/session-header";

// 팬에게 보내기 공개 소개 — 검색·공유 링크로 들어오는 페이지. 사이트 메뉴·화면에서는 링크를 두지 않는다(DECISIONS 2026-12-03).
// 검색 결과 설명은 시안(fan-send-editorial-20261204) 의 description 그대로.
export const metadata: Metadata = {
  title: "팬에게 보내기",
  description: "팬에게 줄 선물을 한 상자에 모아 보내세요. 팬꾹이 팬별로 실측하고 각 팬의 주소로 발송합니다.",
  alternates: { canonical: "/fan-send" },
};

export const dynamic = "force-dynamic";

// 상단바는 공개 소개 페이지 공용(/pricing 과 같이, 로그인 여부와 관계없이 같은 모양) — 로그인한 사람에게는 오른쪽 버튼만 「내 홈」으로 바뀐다(2026-12-05 사용자).
export default async function Page() {
  const { viewer } = await loadSession();
  return (
    <>
      <PublicHeader homeHref={signedInHome(viewer)} />
      <FanSendPage />
      <SiteFooter />
    </>
  );
}
