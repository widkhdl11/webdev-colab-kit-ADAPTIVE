import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { decideSender } from "../model/sender-rule";
import { createCreatorRelationReader } from "./creator-relation";

// 선물 등록 서버 판정이 읽는 관계 — 받는 크리에이터가 채널 인증 전이면 팔로우를 읽지 않는다(creator-verification INV-V22: 인증 전 판정이 팔로우보다 먼저라 답이 바뀌지 않는다).

const SENDER = "00000000-0000-4000-b000-000000000001";
const OWNER = "00000000-0000-4000-b000-000000000002";
const CREATOR = "00000000-0000-4000-b000-000000000003";

/** creators 한 줄과 follows 수를 돌려주는 가짜 — 어느 표를 읽었는지 적어 둔다 */
function fakeAdmin(receiver: { profile_id: string; identity_verified: boolean }, followCount: number) {
  const tables: string[] = [];
  const chain = (result: unknown) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => result, then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
    return q;
  };
  const admin = {
    from: (table: string) => {
      tables.push(table);
      return table === "creators" ? chain({ data: receiver, error: null }) : chain({ count: followCount, error: null });
    },
  } as unknown as Pick<SupabaseClient, "from">;
  return { admin, tables };
}

describe("createCreatorRelationReader — 인증 전이면 팔로우 읽기를 건너뛴다 (INV-V22)", () => {
  it("INV-V22 (실패경로): 인증 전 크리에이터면 follows 표를 읽지 않고, 판정은 unverified", async () => {
    const { admin, tables } = fakeAdmin({ profile_id: OWNER, identity_verified: false }, 1);
    const relation = await createCreatorRelationReader(admin)(SENDER, CREATOR);
    expect(tables).toEqual(["creators"]);
    expect(decideSender("fan", relation)).toEqual({ ok: false, reason: "unverified" });
  });

  it("INV-V22·L9: 인증된 크리에이터면 팔로우를 읽는다 — 팔로우했으면 보낸다", async () => {
    const { admin, tables } = fakeAdmin({ profile_id: OWNER, identity_verified: true }, 1);
    const relation = await createCreatorRelationReader(admin)(SENDER, CREATOR);
    expect(tables).toEqual(["creators", "follows"]);
    expect(relation).toEqual({ receiverIsSelf: false, senderFollows: true, receiverVerified: true });
  });
});
