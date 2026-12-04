import { describe, expect, it } from "vitest";
import { checkoutRequesterId, decideSender, movingNotice, RECEIVER_BLOCK_ORDER, receiverBlock, refusalStatus, sendAvailabilityOf, sendList, sendOnLinkPage, SENDER_REFUSAL_MESSAGE } from "./sender-rule";

const OWN = "00000000-0000-4000-b000-000000000001";
const MOMO = "00000000-0000-4000-b000-000000000002";
const SAEBYEOK = "00000000-0000-4000-b000-000000000003";

describe("결제 확정을 요청한 사람 (INV-L3)", () => {
  it("팬·크리에이터는 자기 ID, 운영자·손님은 null", () => {
    expect(checkoutRequesterId({ userId: "f", role: "fan" })).toBe("f");
    expect(checkoutRequesterId({ userId: "c", role: "creator" })).toBe("c");
    expect(checkoutRequesterId({ userId: "o", role: "operator" })).toBeNull();
    expect(checkoutRequesterId(null)).toBeNull();
  });
});

describe("크리에이터 페이지의 선물 보내기 자리 (INV-L8·INV-L9 화면 표시)", () => {
  it("INV-L9: 팬·크리에이터 모두 — 팔로우했으면 열림, 아니면 팔로우 필요", () => {
    expect(sendAvailabilityOf({ viewerRole: "fan", creatorId: MOMO, ownCreatorId: null, following: true })).toBe("open");
    expect(sendAvailabilityOf({ viewerRole: "fan", creatorId: MOMO, ownCreatorId: null, following: false })).toBe("needs_follow");
    expect(sendAvailabilityOf({ viewerRole: "creator", creatorId: MOMO, ownCreatorId: OWN, following: true })).toBe("open");
    expect(sendAvailabilityOf({ viewerRole: "creator", creatorId: MOMO, ownCreatorId: OWN, following: false })).toBe("needs_follow");
  });
  it("손님은 팔로우할 수 없으니 팔로우 필요(누르면 로그인으로)", () => {
    expect(sendAvailabilityOf({ viewerRole: null, creatorId: MOMO, ownCreatorId: null, following: false })).toBe("needs_follow");
  });
  it("INV-L8: 크리에이터 자기 페이지는 팔로우와 상관없이 self", () => {
    expect(sendAvailabilityOf({ viewerRole: "creator", creatorId: OWN, ownCreatorId: OWN, following: true })).toBe("self");
  });
});

describe("선물 보내기 목록 (INV-L8·INV-L9)", () => {
  const cards = [
    { id: OWN, following: true },
    { id: MOMO, following: true },
    { id: SAEBYEOK, following: false },
  ];
  it("INV-L9: 팔로우한 사람만 — 팬은 자기 크리에이터 id 가 없다", () => {
    expect(sendList(cards, null).map((c) => c.id)).toEqual([OWN, MOMO]);
  });
  it("INV-L8: 크리에이터는 자기 자신을 뺀다", () => {
    expect(sendList(cards, OWN).map((c) => c.id)).toEqual([MOMO]);
  });
});

describe("채널 이사 중 안내 (creator-verification INV-V12 화면 표시)", () => {
  it("INV-V12: 고른 크리에이터가 이사 중이면 안내 문구, 아니면·안 골랐으면 null", () => {
    expect(movingNotice({ moving: true })).toContain("채널 변경 확인 중");
    expect(movingNotice({ moving: false })).toBeNull();
    expect(movingNotice({})).toBeNull();
    expect(movingNotice(undefined)).toBeNull();
  });

  it("INV-V12: 이사 중 거부는 409 — 없는 크리에이터(404)·보내는 사람 거부(403)와 다르다", () => {
    expect(refusalStatus("moving")).toBe(409);
    expect(refusalStatus("unknown_creator")).toBe(404);
    expect(refusalStatus("no_follow")).toBe(403);
  });
});

describe("INV-B2: 선물 링크 페이지의 선물 보내기 자리 — 쉬는 중이면 숨김", () => {
  it("INV-B2 (실패경로): 쉬는 중이면 보낼 수 있던 자리(open·needs_follow)를 숨긴다", () => {
    expect(sendOnLinkPage("open", { resting: true, linked: true, verified: true })).toBe("hidden");
    expect(sendOnLinkPage("needs_follow", { resting: true, linked: true, verified: true })).toBe("hidden");
  });

  it("INV-B2: 받는 중이면 그대로, 자기 페이지는 쉬는 중이어도 그대로", () => {
    expect(sendOnLinkPage("open", { resting: false, linked: true, verified: true })).toBe("open");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: true, verified: true })).toBe("needs_follow");
    expect(sendOnLinkPage("self", { resting: true, linked: true, verified: true })).toBe("self");
  });
});

describe("INV-E15: 승인 서명 연결 전이면 선물 보내기 대신 「승인 수단 등록 전」", () => {
  it("INV-E15 S15 (실패경로): 연결 전이면 보낼 수 있던 자리(open·needs_follow)가 unsigned 가 된다", () => {
    expect(sendOnLinkPage("open", { resting: false, linked: false, verified: true })).toBe("unsigned");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: false, verified: true })).toBe("unsigned");
  });

  it("INV-E15 S15: 연결하면 선물 보내기가 돌아온다 — 쉬는 중이 먼저 이기고, 본인 화면은 그대로", () => {
    expect(sendOnLinkPage("open", { resting: false, linked: true, verified: true })).toBe("open");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: true, verified: true })).toBe("needs_follow");
    expect(sendOnLinkPage("open", { resting: true, linked: false, verified: true })).toBe("hidden");
    expect(sendOnLinkPage("self", { resting: false, linked: false, verified: true })).toBe("self");
  });

  it("INV-S16 S16b: DB 가 연결 전으로 거부한 등록은 409 와 그 문구", () => {
    expect(refusalStatus("unsigned")).toBe(409);
  });
});

describe("creator-verification INV-V22: 채널 인증 전 크리에이터에게는 선물을 보낼 수 없다", () => {
  const rel = (over: Partial<{ receiverIsSelf: boolean; senderFollows: boolean; receiverVerified: boolean }> = {}) => ({
    receiverIsSelf: false,
    senderFollows: true,
    receiverVerified: true,
    ...over,
  });

  it("INV-V22 (S22b, 실패경로): 받는 크리에이터가 인증 전이면 팬·크리에이터 모두 unverified 로 거부한다", () => {
    expect(decideSender("fan", rel({ receiverVerified: false }))).toEqual({ ok: false, reason: "unverified" });
    expect(decideSender("creator", rel({ receiverVerified: false }))).toEqual({ ok: false, reason: "unverified" });
  });

  it("INV-V22 (실패경로): 팔로우 전이어도 인증 전이 먼저다 — DB 등록 함수와 같은 순서", () => {
    expect(decideSender("fan", rel({ receiverVerified: false, senderFollows: false }))).toEqual({ ok: false, reason: "unverified" });
  });

  it("INV-V22 (S22f): 인증된 크리에이터면 지금 규칙 그대로 — 팔로우했으면 보낸다", () => {
    expect(decideSender("fan", rel())).toEqual({ ok: true });
    expect(decideSender("fan", rel({ senderFollows: false }))).toEqual({ ok: false, reason: "no_follow" });
  });

  it("INV-V22: 자기 자신이면 인증 여부와 상관없이 self 로 거부한다(INV-L8 문구가 더 정확하다)", () => {
    expect(decideSender("creator", rel({ receiverIsSelf: true, receiverVerified: false }))).toEqual({ ok: false, reason: "self" });
  });

  it("INV-V22: 거부는 409(인증되면 풀린다)와 사실 문장", () => {
    expect(refusalStatus("unverified")).toBe(409);
    expect(SENDER_REFUSAL_MESSAGE.unverified).toBe("채널 인증을 마친 크리에이터에게만 선물을 보낼 수 있습니다.");
  });

  it("INV-V22 (실패경로): 링크 페이지 — 인증 전이면 팔로우 여부와 상관없이 unverified", () => {
    expect(sendOnLinkPage("open", { resting: false, linked: true, verified: false })).toBe("unverified");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: true, verified: false })).toBe("unverified");
  });

  it("INV-V22: 링크 페이지 — 인증 전과 승인 서명 연결 전이 함께면 unverified 가 이긴다", () => {
    expect(sendOnLinkPage("open", { resting: false, linked: false, verified: false })).toBe("unverified");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: false, verified: false })).toBe("unverified");
  });

  it("INV-V22: 링크 페이지 — 인증 전이 쉬는 중보다 먼저(「준비 중」), 본인 화면은 그대로, 인증되면 원래 자리", () => {
    expect(sendOnLinkPage("open", { resting: true, linked: true, verified: false })).toBe("unverified");
    expect(sendOnLinkPage("needs_follow", { resting: true, linked: false, verified: false })).toBe("unverified");
    expect(sendOnLinkPage("self", { resting: false, linked: true, verified: false })).toBe("self");
    expect(sendOnLinkPage("open", { resting: false, linked: true, verified: true })).toBe("open");
    expect(sendOnLinkPage("needs_follow", { resting: false, linked: true, verified: true })).toBe("needs_follow");
  });
});

describe("받는 크리에이터 상태가 겹칠 때의 순서 — 한 곳에서 정한다(handle.md 2026-12-04, DB 등록 함수·서버 판정과 같다)", () => {
  const none = { verified: true, moving: false, resting: false, linked: true };

  it("INV-V22·V12·B2·S16: 순서는 인증 전 → 이사 중 → 쉬는 중 → 승인 서명 연결 전", () => {
    expect(RECEIVER_BLOCK_ORDER).toEqual(["unverified", "moving", "resting", "unsigned"]);
  });

  it("INV-V22 (실패경로): 모두 겹치면 인증 전, 하나씩 풀면 다음 것이 나온다", () => {
    const all = { verified: false, moving: true, resting: true, linked: false };
    expect(receiverBlock(all)).toBe("unverified");
    expect(receiverBlock({ ...all, verified: true })).toBe("moving");
    expect(receiverBlock({ ...all, verified: true, moving: false })).toBe("resting");
    expect(receiverBlock({ ...all, verified: true, moving: false, resting: false })).toBe("unsigned");
  });

  it("각 상태 하나만이면 그 이유, 아무것도 없으면 null", () => {
    expect(receiverBlock({ ...none, verified: false })).toBe("unverified");
    expect(receiverBlock({ ...none, moving: true })).toBe("moving");
    expect(receiverBlock({ ...none, resting: true })).toBe("resting");
    expect(receiverBlock({ ...none, linked: false })).toBe("unsigned");
    expect(receiverBlock(none)).toBeNull();
  });
});

describe("선물 보내기 목록에 인증 전 크리에이터 (INV-V22)", () => {
  const c = (id: string, following: boolean, verified: boolean) => ({ id, following, verified });

  it("INV-V22: 팔로우한 인증 전 크리에이터도 목록에 남는다 — 순서도 그대로", () => {
    expect(sendList([c("a", true, true), c("b", true, false), c("d", true, true)], null).map((x) => x.id)).toEqual(["a", "b", "d"]);
  });

  it("INV-L9·L8 (실패경로): 팔로우하지 않은 사람·자기 자신은 그대로 빠진다 — 인증 전이어도", () => {
    expect(sendList([c("a", false, true), c("own", true, true), c("d", true, true), c("e", false, false)], "own").map((x) => x.id)).toEqual(["d"]);
  });
});
