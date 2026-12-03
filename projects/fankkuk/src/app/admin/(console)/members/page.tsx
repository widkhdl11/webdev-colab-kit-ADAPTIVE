import type { Metadata } from "next";
import { readAdminMembers } from "@/entities/member/api/read-admin-members";
import { memberFilterOf } from "@/entities/member/model/admin-member";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";
import { MembersPanel } from "@/widgets/admin-members/ui/members-panel";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "회원 · 팬꾹 운영자" };
}

// 회원 목록 (member-admin INV-MA1~MA4). 거르기·찾기는 주소 값(믿지 않는 값)을 꼴로 정리해 DB 읽기 함수에 넘긴다 —
// 운영자 판정·운영자 계정 제외·직원의 최근 로그인 비움·탈퇴 줄 세 칸은 DB 가 한다. 운영자가 아니면 그 전에 404 다.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await loadAdminSession();
  const filter = memberFilterOf(await searchParams);
  const rows = await readAdminMembers(supabase, filter);
  return <MembersPanel rows={rows} filter={filter} showLastSignIn={access === "owner"} />;
}
