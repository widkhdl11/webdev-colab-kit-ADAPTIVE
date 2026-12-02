import type { Metadata } from "next";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { readPublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { faqDoc } from "@/widgets/legal/model/faq-doc";
import { FaqPage } from "@/widgets/legal/ui/faq-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "자주 묻는 질문",
  description: "요금, 배송 기간, 크리에이터가 선물을 받지 않을 때의 환불 등 팬꾹을 이용하며 자주 묻는 질문의 답을 모았어요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [header, prices, send] = await Promise.all([readSiteHeader(supabase, viewer, "/faq"), readPublicPrices(supabase), readPublicSendPrices(supabase)]);
  const faq = faqDoc(prices, send);
  return (
    <>
      <SiteHeader {...header} />
      <FaqPage {...faq} />
      <SiteFooter />
    </>
  );
}
