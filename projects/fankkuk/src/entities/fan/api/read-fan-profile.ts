import type { SupabaseClient } from "@supabase/supabase-js";
import { toFanProfile, type FanProfile } from "../model/fan-profile";

/** 권한 없음(남의 프로필 · 로그인 안 함) — DB 함수가 낸다(my-account INV-A13) */
const NOT_ALLOWED = "42501";

/**
 * 팬 프로필 네 칸(DB 함수 fan_profile — 그 팬 본인만 부른다, my-account INV-A13). 남이 부르면(권한 오류 42501) null, 팬이 아니어서 줄이 없어도 null.
 * 그 밖의 오류(연결 끊김 등)는 던진다 — 「프로필 없음」과 「읽기 실패」를 섞지 않는다. 부르는 쪽이 실패를 어떻게 보일지 정한다.
 */
export async function readFanProfile(client: Pick<SupabaseClient, "rpc">, profileId: string): Promise<FanProfile | null> {
  const { data, error } = await client.rpc("fan_profile", { p_profile_id: profileId });
  if (error) {
    if (error.code === NOT_ALLOWED) return null;
    throw new Error(`팬 프로필을 읽지 못했다: ${error.message}`);
  }
  if (!Array.isArray(data)) return null;
  return toFanProfile(data[0]);
}
