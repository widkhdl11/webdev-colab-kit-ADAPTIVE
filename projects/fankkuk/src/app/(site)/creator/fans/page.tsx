import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readMyFollowerPage } from "@/entities/fan/api/read-creator-fan";
import { FOLLOWER_LIST_HREF, followerListHref, followerListQuery, followerPageCount } from "@/entities/fan/model/creator-fan-profile";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { MyShell } from "@/widgets/my-nav/ui/my-shell";
import { FollowerListPage } from "@/widgets/creator-fans/ui/follower-list-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "나를 팔로우한 팬", robots: { index: false } };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// 팔로워 전체 목록(스펙 creator-fan-profile INV-CP3 · CP4). 누구의 팔로워인지는 로그인 세션으로만 정해진다(DB 함수 my_follower_fans_page).
// 주소 뒤 값(?q=&sort=&page=)이 틀리면 기본값으로 읽는다. 쪽 번호가 마지막 쪽을 넘으면 마지막 쪽 주소로 보낸다.
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  if (viewer?.role !== "creator") redirect("/login");
  const query = followerListQuery(await searchParams);
  const [header, page] = await Promise.all([readSiteHeader(supabase, viewer, FOLLOWER_LIST_HREF), readMyFollowerPage(supabase, query)]);
  const last = followerPageCount(page.total);
  if (page.total > 0 && query.page > last) redirect(followerListHref({ ...query, page: last }));
  return (
    <>
      <SiteHeader {...header} />
      <MyShell width="list">
        <FollowerListPage query={query} page={page} storageBase={readPublicStorageBase()} myPageHref={header.role === "creator" ? (header.myPageHref ?? null) : null} />
      </MyShell>
      <SiteFooter />
    </>
  );
}
