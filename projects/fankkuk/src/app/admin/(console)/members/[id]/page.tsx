import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readAdminVerifications } from "@/entities/creator/api/creator-verification-reads";
import { readVerificationEvents } from "@/entities/creator/api/read-admin-creators";
import { readAdminPhoneMasks } from "@/entities/creator/api/read-admin-phone-masks";
import { readAdminMemberDetail } from "@/entities/member/api/read-admin-members";
import { isMemberId } from "@/entities/member/model/admin-member";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";
import { MemberDetail } from "@/widgets/admin-members/ui/member-detail";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "회원 상세 · 팬꾹 운영자" };
}

// 회원 상세 (member-admin INV-MA5). ID 꼴이 아니거나, DB 가 빈 결과(운영자 계정·탈퇴한 회원·없는 ID — INV-MA3·MA4)면 없는 주소.
// 조치 기록은 지금 있는 채널 확인 처리 기록을 이 크리에이터 것만 모은다. 휴대폰은 크리에이터만 가린 번호로(admin-console INV-K14) — 팬 번호는 읽지 않는다.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isMemberId(id)) notFound();
  const { supabase, access } = await loadAdminSession();
  const member = await readAdminMemberDetail(supabase, id.toLowerCase());
  if (!member) notFound();
  const creatorId = member.creator ? member.creatorId : null;
  const [verifications, events, masks] = creatorId
    ? await Promise.all([readAdminVerifications(supabase), readVerificationEvents(supabase), readAdminPhoneMasks(supabase, [member.loginId])])
    : [[], [], new Map<string, string>()];
  const pending = verifications.find((v) => v.loginId === member.loginId && v.status === "posted") ?? null;
  return (
    <MemberDetail
      member={member}
      isOwner={access === "owner"}
      pending={pending}
      events={events.filter((e) => e.creatorId === creatorId)}
      phoneMasked={masks.get(member.loginId) ?? null}
    />
  );
}
