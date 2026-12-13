import type { Metadata } from "next";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";
import { SupportPage } from "@/widgets/support/ui/support-page";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "고객센터",
  description: "자주 묻는 질문에서 궁금한 내용을 찾아보고, 답을 찾지 못하면 1:1 문의를 남길 수 있어요. 운영 시간과 연락처도 확인해 보세요.",
};

export const dynamic = "force-dynamic";

// 누구나 보는 화면이지만 헤더는 로그인한 사람에 맞춘다 — 손님 헤더로 고정하면 로그인이 풀린 것처럼 보인다.
// 1:1 문의 양식·「내 문의」는 2026-12-13 문의 전용 화면 /support/inquiry 로 옮겼다 — 여기는 그 화면으로 가는 버튼만.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [header, prices] = await Promise.all([readSiteHeader(supabase, viewer, "/support"), readPublicPrices(supabase)]);
  return (
    <>
      <SiteHeader {...header} />
      <SupportPage prices={prices} />
      <SiteFooter />
    </>
  );
}
