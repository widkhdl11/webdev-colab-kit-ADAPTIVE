import { beforeEach, describe, expect, it, vi } from "vitest";

// 「○○님과 함께한 시간」 읽기 — 선물 보내기 자리에 받는 크리에이터의 채널 인증 여부를 넣는다(creator-verification INV-V22).
// 인증 여부는 공개 페이지와 같은 공개 읽기(creator_by_id)의 확인됨 칸이다. 막는 것은 등록 때 서버·DB 다.

const state = vi.hoisted(() => ({ verified: true as boolean | null, following: true, resumeOn: null as string | null }));
const ID = "00000000-0000-4000-b000-000000000001";

vi.mock("@/entities/together/api/together-reads", () => ({
  readMyTogether: vi.fn(async () => [
    { creatorId: ID, creatorName: "하루", creatorHandle: "haru", creatorPhotoPath: null, giftCount: 1, replyCount: 0, firstGiftOn: "2026-10-01", dayCount: 14 },
  ]),
  readMyTogetherGifts: vi.fn(async () => []),
}));
vi.mock("@/entities/gift-reply/api/gift-reply-reads", () => ({ readMyGiftReplies: vi.fn(async () => []) }));
vi.mock("@/entities/creator/api/creator-link-reads", () => ({ readCreatorLinkExtras: vi.fn(async () => ({ fanName: null, channel: null })) }));
vi.mock("@/entities/creator/api/receiving-reads", () => ({
  readCreatorReceiving: vi.fn(async () => new Map([[ID, { resumeOn: state.resumeOn, birthday: null, anniversaries: [] }]])),
}));
vi.mock("@/entities/creator/api/creator-reads", () => ({
  readFollowsCreator: vi.fn(async () => state.following),
  readOwnCreatorId: vi.fn(async () => null),
  // 공개 읽기 한 명(creator_by_id) — 공개 조건이 아니면 빈 배열
  readCreatorCards: vi.fn(async (_c: unknown, opts: { onlyId?: string }) => (opts.onlyId === ID && state.verified !== null ? [{ id: ID, verified: state.verified }] : [])),
}));

import { readCreatorCards } from "@/entities/creator/api/creator-reads";
import { loadTogetherPage } from "./load-together";

const FAN = { userId: "f1", role: "fan" } as Parameters<typeof loadTogetherPage>[0]["viewer"];
const load = () => loadTogetherPage({ client: { rpc: vi.fn() }, viewer: FAN, creatorId: ID, photoBase: "" });

beforeEach(() => {
  state.verified = true;
  state.following = true;
  state.resumeOn = null;
});

describe("loadTogetherPage — 선물 보내기 자리 (INV-V22)", () => {
  it("INV-V22: 인증 전 크리에이터면 팔로우 여부와 상관없이 send 가 unverified, 팔로우 여부는 따로 넘긴다", async () => {
    state.verified = false;
    expect(await load()).toMatchObject({ send: "unverified", following: true });
    state.following = false;
    expect(await load()).toMatchObject({ send: "unverified", following: false });
    expect(vi.mocked(readCreatorCards)).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ onlyId: ID }));
  });

  it("INV-V22 (실패경로): 인증 완료면 open / needs_follow 그대로, 쉬는 중이면 hidden, 쉬는 중이어도 인증 전이면 unverified 가 먼저(handle.md 겹칠 때의 순서)", async () => {
    expect(await load()).toMatchObject({ send: "open", following: true });
    state.following = false;
    expect(await load()).toMatchObject({ send: "needs_follow" });
    state.resumeOn = "2099-12-31";
    expect(await load()).toMatchObject({ send: "hidden" });
    state.verified = false;
    expect(await load()).toMatchObject({ send: "unverified" });
  });

  it("INV-V22 (실패경로): 공개 읽기에 없는 크리에이터(공개 조건이 아님)는 인증 완료로 치지 않는다", async () => {
    state.verified = null;
    expect(await load()).toMatchObject({ send: "unverified" });
  });
});
