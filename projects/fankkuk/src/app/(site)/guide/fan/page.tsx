import type { Metadata } from "next";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { guideFanDoc } from "@/widgets/legal/model/guide-fan-doc";
import { LegalPage } from "@/widgets/legal/ui/legal-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "팬 이용 안내",
  description: "선물 등록부터 팬꾹 주소로 상자를 보내는 과정까지 차례대로 안내해요. 요금과 반송·환불 기준도 확인할 수 있어요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다. 끝 행동 버튼은 로그인 전에만(S05-2, 2026-11-21).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [header, prices] = await Promise.all([readSiteHeader(supabase, viewer, "/guide/fan"), readPublicPrices(supabase)]);
  return (
    <>
      <SiteHeader {...header} />
      <LegalPage tab="guide-fan" doc={guideFanDoc(prices)} icon="/img/icon-notice.png" endAction={viewer ? undefined : { href: "/creators", label: "크리에이터 찾기" }} />
      <SiteFooter />
    </>
  );
}
