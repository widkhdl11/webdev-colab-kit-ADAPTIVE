import type { Metadata } from "next";
import { SECURITY_DOC, SECURITY_FLOW } from "@/widgets/legal/model/security-doc";
import { LegalPage } from "@/widgets/legal/ui/legal-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "보안 안내",
  description: "크리에이터 주소를 어떻게 암호화해 보관하고 언제 열람하는지 안내해요. 열람 기록 확인 방법과 검수 절차도 볼 수 있어요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/security");
  return (
    <>
      <SiteHeader {...header} />
      <LegalPage tab="security" doc={SECURITY_DOC} flow={SECURITY_FLOW} flowLabel="주소 열람 시점" icon="/img/icon-address-lock.png" />
      <SiteFooter />
    </>
  );
}
