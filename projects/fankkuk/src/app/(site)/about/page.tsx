import type { Metadata } from "next";
import { AboutPage } from "@/widgets/about/ui/about-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "소개",
  description: "팬꾹이 선물을 대신 받아 검수한 뒤 전해 드리는 방법을 소개해요. 선물 승인, 주소 보호, 팬에게 보내기 기능을 한눈에 볼 수 있어요.",
};

export const dynamic = "force-dynamic";

// 누구나 보는 화면이지만 헤더는 로그인한 사람에 맞춘다 — 손님 헤더로 고정하면 로그인이 풀린 것처럼 보인다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/about");
  return (
    <>
      <SiteHeader {...header} />
      <AboutPage signedIn={viewer !== null} />
      <SiteFooter />
    </>
  );
}
