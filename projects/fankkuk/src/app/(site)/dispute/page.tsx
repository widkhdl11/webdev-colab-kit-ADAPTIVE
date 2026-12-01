import type { Metadata } from "next";
import { disputeDoc } from "@/widgets/legal/model/dispute-doc";
import { LegalPage } from "@/widgets/legal/ui/legal-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "분쟁 처리 안내",
  description: "선물이나 환불 관련 불만을 접수하는 방법과 처리 순서를 안내해요. 상자 분실·파손 시 배상 기준도 확인할 수 있어요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/dispute");
  return (
    <>
      <SiteHeader {...header} />
      <LegalPage tab="dispute" doc={disputeDoc()} icon="/img/icon-notice.png" />
      <SiteFooter />
    </>
  );
}
