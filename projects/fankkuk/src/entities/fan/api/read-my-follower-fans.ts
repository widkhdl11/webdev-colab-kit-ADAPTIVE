import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

// 크리에이터 사이드바 「나를 팔로우한 팬」 구역 읽기(스펙 sidebar-follow-autocomplete INV-FF1 · FF2 · FF3).
// 인자 없는 DB 함수 하나 — 누구의 목록인지는 로그인 세션으로만 정해지고, 크리에이터가 아니면 빈 목록이다.
// 순서(위 3명 + 나머지 섞기)와 최대 10행, 공개 시행일 전 사진 가리기는 모두 DB 가 한다. 여기서는 받은 순서 그대로 넘긴다.

export type FollowerFanRow = { id: string; nickname: string; photoPath: string | null };

const rowSchema = z.object({ id: z.guid(), nickname: z.string(), photo_path: z.string().nullable() });

export async function readMyFollowerFans(client: Pick<SupabaseClient, "rpc">): Promise<FollowerFanRow[]> {
  const { data, error } = await client.rpc("my_follower_fans");
  if (error) throw new Error(`나를 팔로우한 팬 구역을 읽지 못했다: ${error.code}`);
  return z
    .array(rowSchema)
    .parse(data)
    .map((r) => ({ id: r.id, nickname: r.nickname, photoPath: r.photo_path }));
}
