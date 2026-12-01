import type { Metadata } from "next";
import { INSPECTION_DOC } from "@/widgets/legal/model/inspection-doc";
import { LegalPage } from "@/widgets/legal/ui/legal-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "검수 기준",
  description: "팬이 보낸 상자를 팬꾹 사무실에서 어떻게 검수하는지 안내해요. 탐지기 검사와 추적 장치 발견 시 처리, 반송 기준을 볼 수 있어요.",
};

// 로그인 없이 열린다. 헤더만 로그인한 사람에 맞춘다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/inspection");
  return (
    <>
      <SiteHeader {...header} />
      <LegalPage tab="inspection" doc={INSPECTION_DOC} icon="/img/icon-notice.png" />
      <SiteFooter />
    </>
  );
}
