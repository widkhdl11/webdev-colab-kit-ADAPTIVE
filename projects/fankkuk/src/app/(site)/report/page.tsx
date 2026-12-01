import type { Metadata } from "next";
import { ReportPage } from "@/widgets/legal/ui/report-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "신고·문의",
  description: "팬꾹 사칭 페이지나 사진 권리 침해를 신고하거나 일반 문의를 남길 수 있어요. 답변은 적어 주신 이메일로 보내 드려요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/report");
  return (
    <>
      <SiteHeader {...header} />
      <ReportPage />
      <SiteFooter />
    </>
  );
}
