import type { Metadata } from "next";
import { readAdminInquiries } from "@/entities/inquiry/api/read-admin-inquiries";
import { readAdminMemberKeys } from "@/entities/member/api/read-admin-members";
import { EMPTY_MEMBER_KEYS, memberParamOf, type MemberKeys } from "@/entities/member/model/admin-member";
import { InquiriesPanel } from "@/widgets/admin-inquiries/ui/inquiries-panel";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "1:1 문의 · 팬꾹 운영자" };
}

// 1:1 문의 (admin-console INV-K11·K8·K12 — 문의 제한 버튼은 대표에게만). 읽기는 로그인한 운영자의 세션으로 — 운영자가 아니면 그 전에 404 다.
// member-admin INV-MA6: `?member=<회원 ID>` 면 그 회원이 쓴 문의만. ID 꼴이 아닌 값은 거르기 없음이 아니라 빈 결과다.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await loadAdminSession();
  const member = memberParamOf((await searchParams).member);
  const [inquiries, keys] = await Promise.all([
    readAdminInquiries(supabase),
    member.kind === "member" ? readAdminMemberKeys(supabase, member.id) : Promise.resolve<MemberKeys>(EMPTY_MEMBER_KEYS),
  ]);
  const shown = member.kind === "none" ? inquiries : inquiries.filter((q) => keys.inquiry.has(q.id));
  return <InquiriesPanel inquiries={shown} canRestrict={access === "owner"} />;
}
