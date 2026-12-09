import type { Metadata } from "next";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { readPublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { PricingPage } from "@/widgets/pricing/ui/pricing-page";
import { PublicHeader } from "@/widgets/public-header/ui/public-header";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "요금 안내",
  description: "소형·중형·대형 상자별 요금과 접수 한도를 확인할 수 있어요. 실제 크기가 더 클 때의 차액 결제와 환불 기준도 안내해요.",
};

// 로그인 없이 열린다. 시안 pricing-editorial-20261205 — 로그인 전은 공개 소개 페이지 공통 상단바, 로그인한 팬·크리에이터는 다른 화면과 같은 로그인 뒤 틀(DECISIONS 2026-12-09).
// 금액은 결제와 같은 DB 공개 요금표 둘(팬 선물 · 팬에게 보내기)을 요청마다 읽는다. 못 읽으면 금액을 지어내지 않고 사이트 오류 화면으로 간다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [prices, send] = await Promise.all([readPublicPrices(supabase), readPublicSendPrices(supabase)]);
  return (
    <>
      {viewer?.role === "fan" || viewer?.role === "creator" ? <SiteHeader {...await readSiteHeader(supabase, viewer, "/pricing")} /> : <PublicHeader current="/pricing" />}
      <PricingPage prices={prices} send={send} />
      <SiteFooter />
    </>
  );
}
