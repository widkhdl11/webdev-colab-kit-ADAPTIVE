import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveLegal } from "@/widgets/legal/model/legal-versions";
import { privacyDoc } from "@/widgets/legal/model/privacy-doc";
import { PolicyPage } from "@/widgets/legal/ui/policy-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "팬꾹이 수집하는 개인정보 항목과 이용 목적, 보관·파기 기준, 처리를 맡기는 업체와 주소 보호 조치를 안내해요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다(about·support 와 같다). ?v=버전 은 이용약관과 같다.
export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  const { v } = await searchParams;
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/privacy");
  const resolved = resolveLegal("privacy", "/privacy", privacyDoc(), typeof v === "string" ? v : undefined);
  if (!resolved) notFound();
  return (
    <>
      <SiteHeader {...header} />
      <PolicyPage kind="privacy" doc={resolved.doc} history={resolved.history} pastVersion={!resolved.current} />
      <SiteFooter />
    </>
  );
}
