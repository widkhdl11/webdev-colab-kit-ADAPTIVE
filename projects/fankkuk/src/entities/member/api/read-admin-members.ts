import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminMemberDetailFromRows,
  adminMembersFromRows,
  memberKeysFromRows,
  memberRpcArgs,
  type AdminMemberDetail,
  type AdminMemberRow,
  type MemberFilter,
  type MemberKeys,
} from "../model/admin-member";

// 운영자 「회원」 화면의 읽기 (member-admin INV-MA1~MA6). 로그인한 운영자의 세션 클라이언트로 부른다 —
// 운영자가 아니면 DB 가 빈 결과를 준다. 칸 모양이 다르면 지어내지 않고 실패한다.

export async function readAdminMembers(client: Pick<SupabaseClient, "rpc">, filter: MemberFilter): Promise<AdminMemberRow[]> {
  const { data, error } = await client.rpc("admin_members", memberRpcArgs(filter));
  if (error) throw new Error(`회원 목록을 읽지 못했다: ${error.code}`);
  const rows = adminMembersFromRows(data);
  if (!rows) throw new Error("회원 목록의 형식이 다르다");
  return rows;
}

/** 상세 — 운영자 계정·탈퇴한 회원·없는 ID 면 null(INV-MA3·MA4) */
export async function readAdminMemberDetail(client: Pick<SupabaseClient, "rpc">, id: string): Promise<AdminMemberDetail | null> {
  const { data, error } = await client.rpc("admin_member_detail", { p_id: id });
  if (error) throw new Error(`회원 상세를 읽지 못했다: ${error.code}`);
  const detail = adminMemberDetailFromRows(data);
  if (detail === null) throw new Error("회원 상세의 형식이 다르다");
  return detail === "none" ? null : detail;
}

/** 결제·환불, 1:1 문의를 그 회원으로 거를 열쇠(INV-MA6) */
export async function readAdminMemberKeys(client: Pick<SupabaseClient, "rpc">, id: string): Promise<MemberKeys> {
  const { data, error } = await client.rpc("admin_member_keys", { p_member: id });
  if (error) throw new Error(`회원 거르기 열쇠를 읽지 못했다: ${error.code}`);
  const keys = memberKeysFromRows(data);
  if (!keys) throw new Error("회원 거르기 열쇠의 형식이 다르다");
  return keys;
}
