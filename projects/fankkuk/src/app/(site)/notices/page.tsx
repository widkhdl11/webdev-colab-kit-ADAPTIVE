import type { Metadata } from "next";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { NoticesPage } from "@/widgets/notices/ui/notices-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "공지사항",
  description: "서비스 변경, 점검 일정, 약관 개정 등 팬꾹을 이용할 때 알아 두어야 할 소식을 모아 전해 드려요.",
};

export const dynamic = "force-dynamic";

// 공지는 DB 에서 읽는다(고정 글이 먼저, 그다음 최신순). 한 쪽에 8개.
const PAGE_SIZE = 8;

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page: raw } = await searchParams;
  const { supabase, viewer } = await loadSession();
  const header = await readSiteHeader(supabase, viewer, "/notices");
  const all = await readNotices(supabase);
  const pageCount = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const asked = Number.parseInt(typeof raw === "string" ? raw : "1", 10);
  const page = Number.isInteger(asked) ? Math.min(Math.max(asked, 1), pageCount) : 1;
  const notices = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return (
    <>
      <SiteHeader {...header} />
      <NoticesPage notices={notices} page={page} pageCount={pageCount} />
      <SiteFooter />
    </>
  );
}
