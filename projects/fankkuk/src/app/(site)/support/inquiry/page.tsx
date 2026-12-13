import type { Metadata } from "next";
import { readMyInquiries } from "@/entities/inquiry/api/read-my-inquiries";
import { readMyInquiryRestricted } from "@/entities/inquiry/api/read-my-inquiry-restricted";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";
import { InquiryPage } from "@/widgets/support-inquiry/ui/inquiry-page";

export const metadata: Metadata = {
  title: "1:1 문의",
  description: "팬꾹에 1:1 문의를 남기고 답변을 확인할 수 있어요.",
};

export const dynamic = "force-dynamic";

// 1:1 문의 전용 화면(UX 명세 support-inquiry, 2026-12-13 고객센터에서 옮김). 누구나 열 수 있고 헤더는 로그인한 사람에 맞춘다.
// 로그인했으면(운영자 포함 — 프로필이 있으면 문의를 남길 수 있다) 양식이 실제로 접수하고 「내 문의」를 함께 읽는다.
// 대표가 문의를 제한한 계정이면 양식 대신 안내(admin-console INV-K12 — 실제로 막는 것은 DB).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const [header, myInquiries, inquiryRestricted] = await Promise.all([
    readSiteHeader(supabase, viewer, "/support/inquiry"),
    viewer ? readMyInquiries(supabase) : Promise.resolve([]),
    viewer ? readMyInquiryRestricted(supabase) : Promise.resolve(false),
  ]);
  return (
    <>
      <SiteHeader {...header} />
      <InquiryPage signedIn={viewer !== null} myInquiries={myInquiries} inquiryRestricted={inquiryRestricted} />
      <SiteFooter />
    </>
  );
}
