import { describe, expect, it } from "vitest";
import { recordSignupStop, type SignupStopDeps } from "./record-signup-stop";

// 가입 마지막 화면의 「나중에 하기」 기록 — 앱 서버 (creator-verification INV-V23).
// 화면이 보낼 수 있는 것은 나중에 하기 두 종류뿐 — 거절 기록(verify_refused)은 서버만 남긴다.

function setup(role: "fan" | "creator" | "operator" | null, error: { code: string } | null = null) {
  const calls: { fn: string; args: unknown }[] = [];
  const deps: SignupStopDeps = {
    session: { rpc: (async (fn: string, args: unknown) => (calls.push({ fn, args }), { data: null, error })) as never },
    viewer: role ? { userId: "11111111-2222-4333-8444-555555555555", role } : null,
  };
  return { deps, calls };
}

describe("INV-V23: 「나중에 하기」 기록", () => {
  it("INV-V23 (S23): 크리에이터가 보내면 본인 세션으로 그 종류 한 줄", async () => {
    for (const event of ["later_channel_new", "later_channel_made"] as const) {
      const s = setup("creator");
      expect((await recordSignupStop(s.deps, { event })).status).toBe(200);
      expect(s.calls).toEqual([{ fn: "record_creator_signup_stop", args: { p_event: event } }]);
    }
  });

  it("INV-V23 (S23a, 실패경로): 로그인 안 함 401 · 크리에이터가 아니면 403 — 부르지 않는다", async () => {
    const anon = setup(null);
    expect((await recordSignupStop(anon.deps, { event: "later_channel_new" })).status).toBe(401);
    const fan = setup("fan");
    expect((await recordSignupStop(fan.deps, { event: "later_channel_new" })).status).toBe(403);
    expect([...anon.calls, ...fan.calls]).toEqual([]);
  });

  it("INV-V23 (실패경로): 거절 기록·모르는 종류·다른 칸은 화면에서 받지 않는다(400)", async () => {
    const s = setup("creator");
    for (const body of [{ event: "verify_refused", code: "fkv06" }, { event: "verify_refused" }, { event: "x" }, { event: "later_channel_new", accountId: "x" }, null]) {
      expect((await recordSignupStop(s.deps, body)).status).toBe(400);
    }
    expect(s.calls).toEqual([]);
  });

  it("INV-V23 (실패경로): 기록이 실패해도 화면 이동을 막지 않게 200 — 실패는 서버 로그에 코드만", async () => {
    const s = setup("creator", { code: "42501" });
    expect((await recordSignupStop(s.deps, { event: "later_channel_made" })).status).toBe(200);
  });
});
