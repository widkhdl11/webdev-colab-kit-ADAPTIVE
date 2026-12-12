import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { readCreatorFanProfile } from "@/entities/fan/api/read-creator-fan";
import { FOLLOWER_LIST_HREF } from "@/entities/fan/model/creator-fan-profile";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { FanProfilePage } from "@/widgets/creator-fans/ui/fan-profile-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";
// 브라우저 탭 제목에 팬 닉네임을 넣지 않는다 — 방문 기록·공유 미리보기로 닉네임이 새지 않게
export const metadata: Metadata = { title: "팬 프로필", robots: { index: false } };

type Props = { params: Promise<{ fanId: string }> };

// 크리에이터가 보는 팬 공개 프로필(스펙 creator-fan-profile INV-CP1 · CP5).
// 볼 수 있는지는 DB 함수(creator_fan_profile)가 로그인 세션으로만 정한다 — 빈 결과면(팔로우 안 함 · 정지 · 탈퇴 · 없는 id · 꼴이 틀린 id) 모두 같은 없는 화면(404).
// 로그인·역할 확인은 /creator 아래 다른 화면과 같다(팬은 팬 홈, 로그인 안 함은 로그인).
export default async function Page({ params }: Props) {
  const { fanId } = await params;
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  if (viewer?.role !== "creator") redirect("/login");
  const [header, fan] = await Promise.all([readSiteHeader(supabase, viewer, FOLLOWER_LIST_HREF), readCreatorFanProfile(supabase, fanId)]);
  if (!fan) notFound();
  return (
    <>
      <SiteHeader {...header} current={`${FOLLOWER_LIST_HREF}/${fan.id}`} />
      <FanProfilePage fan={fan} storageBase={readPublicStorageBase()} />
      <SiteFooter />
    </>
  );
}
