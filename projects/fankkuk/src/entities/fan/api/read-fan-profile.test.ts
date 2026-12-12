import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { readFanProfile } from "./read-fan-profile";

// 팬 프로필 읽기(fan_profile, my-account INV-A13) — 권한 없음(42501)은 「없음」(null), 그 밖의 오류는 던진다(읽기 실패를 「프로필 없음」으로 숨기지 않는다).

type Reply = { data: unknown; error: { code: string; message: string } | null };
const client = (reply: Reply) => ({ rpc: async () => reply }) as unknown as Pick<SupabaseClient, "rpc">;

describe("readFanProfile", () => {
  it("본인 줄이 있으면 네 칸", async () => {
    const p = await readFanProfile(client({ data: [{ nickname: "별빛", photo_path: null, bg_path: null, intro: "안녕" }], error: null }), "u");
    expect(p).toEqual({ nickname: "별빛", photoPath: null, bgPath: null, intro: "안녕" });
  });

  it("INV-A13 (실패경로): 남의 프로필(권한 오류 42501)이면 null", async () => {
    await expect(readFanProfile(client({ data: null, error: { code: "42501", message: "permission denied" } }), "other")).resolves.toBeNull();
  });

  it("줄이 없으면(팬이 아님) null", async () => {
    await expect(readFanProfile(client({ data: [], error: null }), "u")).resolves.toBeNull();
  });

  it("(실패경로) 그 밖의 오류는 던진다 — 연결 끊김을 「프로필 없음」으로 보이지 않게", async () => {
    await expect(readFanProfile(client({ data: null, error: { code: "08006", message: "connection failure" } }), "u")).rejects.toThrow("팬 프로필을 읽지 못했다");
  });
});
