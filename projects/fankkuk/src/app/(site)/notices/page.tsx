import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { createPublicReadSupabase } from "@/shared/api/supabase/detached";
import { NOTICE_PAGE_SIZE, noticePaging } from "@/widgets/notices/model/notice-paging";
import { NoticesPage } from "@/widgets/notices/ui/notices-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export const dynamic = "force-dynamic";

// 공지는 DB 에서 읽는다(고정 글이 먼저, 그다음 최신순). 쪽 크기·쪽 번호·대표 주소는 widgets/notices/model/notice-paging.
// 공지 목록은 로그인과 상관없이 같다(list_notices 는 손님·회원 모두 게시된 공지 전부) — 공개 읽기 한 번을 미리보기 정보와 페이지가 나눠 쓴다(React cache).
const allNotices = cache(async () => readNotices(createPublicReadSupabase()));

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다).
// 대표 주소는 쪽마다 다르다(2026-12-01 사용자) — 루트의 「./」(쿼리를 모두 뺌)를 여기서 덮어쓴다.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { page } = await searchParams;
  return {
    title: "공지사항",
    description: "서비스 변경, 점검 일정, 약관 개정 등 팬꾹을 이용할 때 알아 두어야 할 소식을 모아 전해 드려요.",
    alternates: { canonical: noticePaging(page, (await allNotices()).length).canonical },
  };
}

export default async function Page({ searchParams }: Props) {
  const { page: raw } = await searchParams;
  const { supabase, viewer } = await loadSession();
  const [header, all] = await Promise.all([readSiteHeader(supabase, viewer, "/notices"), allNotices()]);
  const { page, pageCount, exists } = noticePaging(raw, all.length);
  // 공지 수를 넘는 쪽은 없는 페이지(404, 2026-12-01 사용자). 숫자가 아니거나 0·음수인 값은 잘못 붙은 쿼리로 보고 1쪽을 보여 준다(noticePaging).
  if (!exists) notFound();
  const start = (page - 1) * NOTICE_PAGE_SIZE;
  const notices = all.slice(start, start + NOTICE_PAGE_SIZE);
  return (
    <>
      <SiteHeader {...header} />
      <NoticesPage notices={notices} page={page} pageCount={pageCount} />
      <SiteFooter />
    </>
  );
}
