import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isFanId,
  toCreatorFanProfile,
  toFollowerPage,
  type CreatorFanProfile,
  type FollowerListQuery,
  type FollowerPage,
} from "../model/creator-fan-profile";

// 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 읽기(스펙 creator-fan-profile INV-CP1 · CP3 · CP5).
// 누가 읽는지는 로그인 세션으로만 정해진다 — 크리에이터 id 를 넘기지 않는다. 볼 수 없는 팬은 DB 가 빈 결과로 준다(오류로 구별하지 않는다).

/**
 * 팬 한 명의 공개 프로필(DB 함수 creator_fan_profile). 볼 수 없으면(팔로우 안 함·정지·탈퇴·없는 id·크리에이터 아님) null.
 * 주소의 id 가 uuid 꼴이 아니면 DB 에 묻지 않고 null. 그 밖의 오류(연결 끊김 · 응답 꼴이 틀림)는 던진다 — 「없는 팬」과 「읽기 실패」를 섞지 않는다.
 */
export async function readCreatorFanProfile(client: Pick<SupabaseClient, "rpc">, fanId: string): Promise<CreatorFanProfile | null> {
  if (!isFanId(fanId)) return null;
  const { data, error } = await client.rpc("creator_fan_profile", { p_fan: fanId });
  if (error) throw new Error(`팬 공개 프로필을 읽지 못했다: ${error.code}`);
  return toCreatorFanProfile(data);
}

/** 로그인한 크리에이터 본인의 팔로워 한 쪽(DB 함수 my_follower_fans_page). 읽기 실패는 던진다(0명으로 바꾸지 않는다). */
export async function readMyFollowerPage(client: Pick<SupabaseClient, "rpc">, query: FollowerListQuery): Promise<FollowerPage> {
  const { data, error } = await client.rpc("my_follower_fans_page", { p_q: query.q, p_sort: query.sort, p_page: query.page });
  if (error) throw new Error(`팔로워 목록을 읽지 못했다: ${error.code}`);
  return toFollowerPage(data);
}
