import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MyVerification, MyVerificationState } from "@/entities/creator/model/creator-verification";

// 본인 공개 페이지의 「채널 인증 확인 중」 배지 — 내 확인 단계를 기존 읽기 함수로 읽어 정한다(handle.md 2026-12-04, signup INV-U23 과 같은 판단).

const reads = vi.hoisted(() => ({ state: null as MyVerificationState | null, rows: [] as MyVerification[], fail: false }));
vi.mock("@/entities/creator/api/creator-verification-reads", () => ({
  readMyVerificationState: async () => {
    if (reads.fail) throw new Error("읽기 실패");
    return reads.state;
  },
  readMyVerifications: async () => reads.rows,
}));

const { readSelfVerifyWaiting } = await import("./self-verify-waiting");
const client = {} as Pick<SupabaseClient, "rpc">;

const state = (over: Partial<MyVerificationState> = {}): MyVerificationState => ({
  creatorId: "c1",
  name: "하루",
  channelTitle: "하루 채널",
  verified: false,
  platform: "youtube",
  channelUrl: "https://www.youtube.com/@haru",
  verifiedAt: null,
  operatorOnly: false,
  handle: "haru",
  nextRecheckAt: null,
  graceUntil: null,
  recheckRequestedAt: null,
  ...over,
});
const waitingRow: MyVerification = {
  id: "a1",
  platform: "youtube",
  channelUrl: "https://www.youtube.com/@haru",
  linkHandle: "haru",
  method: "link",
  status: "posted",
  issuedAt: "2026-12-04T00:00:00Z",
  reasonCode: null,
  remainingCount: 99,
};

beforeEach(() => {
  reads.state = state();
  reads.rows = [];
  reads.fail = false;
});

describe("readSelfVerifyWaiting — 본인 페이지 배지 (INV-V22 · INV-U23)", () => {
  it("INV-U23: 인증 전이고 확인 대기 요청이 있으면 true", async () => {
    reads.rows = [waitingRow];
    expect(await readSelfVerifyWaiting(client)).toBe(true);
  });

  it("INV-U23 (실패경로): 이미 인증된 크리에이터의 채널 이사 대기면 false", async () => {
    reads.state = state({ verified: true });
    reads.rows = [waitingRow];
    expect(await readSelfVerifyWaiting(client)).toBe(false);
  });

  it("INV-U23 (실패경로): 기다리는 요청이 없으면 false — 확인 전·인증 완료", async () => {
    expect(await readSelfVerifyWaiting(client)).toBe(false);
    reads.state = state({ verified: true });
    expect(await readSelfVerifyWaiting(client)).toBe(false);
  });

  it("크리에이터 줄이 없거나 읽기에 실패하면 false — 배지 하나로 페이지를 막지 않는다", async () => {
    reads.state = null;
    reads.rows = [waitingRow];
    expect(await readSelfVerifyWaiting(client)).toBe(false);
    reads.fail = true;
    expect(await readSelfVerifyWaiting(client)).toBe(false);
  });
});
