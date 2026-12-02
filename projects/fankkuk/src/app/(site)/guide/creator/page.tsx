import type { Metadata } from "next";
import { readPublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { guideCreatorDoc } from "@/widgets/legal/model/guide-creator-doc";
import { LegalPage } from "@/widgets/legal/ui/legal-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "크리에이터 이용 안내",
  description: "크리에이터 가입과 채널 소유자 확인, 선물 승인과 수령, 답장과 팬에게 선물 보내기까지 이용 방법을 안내해요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다. 끝 행동 버튼은 로그인 전에만(S06-3, 2026-11-21).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [header, send] = await Promise.all([readSiteHeader(supabase, viewer, "/guide/creator"), readPublicSendPrices(supabase)]);
  return (
    <>
      <SiteHeader {...header} />
      <LegalPage tab="guide-creator" doc={guideCreatorDoc(send)} icon="/img/icon-notice.png" endAction={viewer ? undefined : { href: "/signup/creator", label: "크리에이터로 가입" }} />
      <SiteFooter />
    </>
  );
}
