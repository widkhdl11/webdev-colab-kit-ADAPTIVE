import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { CreatorCard } from "@/entities/creator/model/creator-card";
import type { FollowMode } from "@/features/creator-follow/model/follow-mode";
import { sendAvailabilityOf, sendOnLinkPage, type LinkPageSend } from "@/features/gift-register/model/sender-rule";
import { CreatorProfilePage } from "@/widgets/creator-profile/ui/creator-profile-page";

// 공개 페이지 `unverified` (creator-verification INV-V22 · UX 명세 handle.md 「2026-12-04 인증 전 크리에이터 — 선물 보내기 자리」,
// 시안 channel-verify-gift-gate-20261204 C안). 팔로우 중이면 인증 완료와 같은 자리·모양의 「선물 보내기」를 옅게(누를 수 없음) + 바로 위 가운데 칩 「준비 중」,
// 팔로우 전이면 「팔로우」 위에 같은 칩. 운영자·본인·크리에이터끼리 선물 닫힘에는 칩이 없다. 이름 옆 인증 전 표시는 없다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card: CreatorCard = {
  id: "00000000-0000-4000-b000-000000000001",
  name: "하루",
  platform: "치지직",
  tags: [],
  channelTitle: "하루 채널",
  intro: "안녕하세요",
  alias: "",
  approvalMinutes: 60,
  faceTone: "var(--face-1)",
  following: false,
  handle: "haru",
  photoPath: null,
  verified: false,
};
const prices = { small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 10900, revgiftPriceKrw: 8400, returnShippingKrw: 6500 } };
const TODAY = { year: 2026, month: 12, day: 4 };
const CHIP = "준비 중";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  router.refresh.mockReset();
  router.push.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function renderProfile(send: LinkPageSend, followMode: FollowMode, opts: { following?: boolean; verified?: boolean; sendClosed?: boolean; selfVerifyWaiting?: boolean } = {}) {
  act(() =>
    root.render(
      <CreatorProfilePage
        creator={{ ...card, following: opts.following ?? false, verified: opts.verified ?? false, photoUrl: null }}
        others={[]}
        followMode={followMode}
        send={send}
        sendClosed={opts.sendClosed ?? false}
        selfVerifyWaiting={opts.selfVerifyWaiting ?? false}
        prices={prices}
        prohibited={[]}
        monthFans={0}
        today={TODAY}
      />,
    ),
  );
}
const head = () => host.querySelector("h1")!.closest("section")!;
const chips = () => [...host.querySelectorAll("[data-send-chip]")];
const giftLinks = () => [...host.querySelectorAll('a[href^="/gifts/new"]')];
/** 버튼 글자(아이콘 제외) — 「팔로우 중」 버튼은 겹쳐 그린 「팔로우 취소」가 CSS 라 글자에 없다 */
const buttonByText = (text: string) => [...host.querySelectorAll<HTMLElement>("button, a")].find((b) => b.textContent?.trim() === text);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe("공개 페이지 — 인증 전 크리에이터의 선물 보내기 자리 (creator-verification INV-V22)", () => {
  it("INV-V22 (S22b): 팔로우 중이면 「선물 보내기」가 같은 자리·모양으로 누를 수 없게 놓이고, 바로 위 칩 「준비 중」과 한 묶음이다", () => {
    renderProfile("unverified", "save", { following: true });
    const gift = buttonByText("선물 보내기")!;
    expect(gift.tagName).toBe("BUTTON");
    expect(gift.getAttribute("aria-disabled")).toBe("true");
    expect(gift.classList.contains("btn")).toBe(true);
    // 칩과 버튼이 한 묶음 — 묶음의 첫 자식이 칩, 마지막 자식이 버튼(칩이 버튼 바로 위)
    const stack = gift.closest("[data-gift-stack]")!;
    expect(stack).not.toBeNull();
    expect(stack.firstElementChild?.textContent).toBe(CHIP);
    expect(stack.firstElementChild?.hasAttribute("data-send-chip")).toBe(true);
    expect(stack.lastElementChild).toBe(gift);
    // 칩이 버튼을 설명한다(읽기 프로그램이 「준비 중」을 같이 읽는다)
    expect(gift.getAttribute("aria-describedby")).toBe(stack.firstElementChild?.id);
    // 보내기 화면으로 가는 링크는 없다
    expect(giftLinks()).toHaveLength(0);
    // 「팔로우 중」은 묶음 밖, 같은 버튼 줄
    const following = buttonByText("팔로우 중")!;
    expect(stack.contains(following)).toBe(false);
    expect(following.parentElement).toBe(stack.parentElement);
    expect(chips()).toHaveLength(1);
  });

  it("INV-V22 (S22b): 「선물 보내기」를 눌러도 아무 데로도 가지 않는다", () => {
    renderProfile("unverified", "save", { following: true });
    act(() => buttonByText("선물 보내기")!.click());
    expect(router.push).not.toHaveBeenCalled();
    expect(giftLinks()).toHaveLength(0);
  });

  // 2026-12-04 사용자 「팔로우 말고 선물 보내기 버튼 위에 준비중 배지가 있어야」 — 팔로우 전에도 칩은 옅은 「선물 보내기」 위, 「팔로우」는 묶음 밖 테두리 버튼
  const expectGiftStackWithFollowBeside = (follow: Element) => {
    const gift = buttonByText("선물 보내기")!;
    expect(gift.getAttribute("aria-disabled")).toBe("true");
    const stack = gift.closest("[data-gift-stack]")!;
    expect(stack.firstElementChild?.textContent).toBe(CHIP);
    expect(stack.lastElementChild).toBe(gift);
    expect(stack.contains(follow)).toBe(false);
    expect(follow.parentElement).toBe(stack.parentElement);
    expect(follow.classList.contains("btn--line")).toBe(true);
    expect(chips()).toHaveLength(1);
    expect(giftLinks()).toHaveLength(0);
  };

  it("INV-V22: 팔로우 전이면 칩 「준비 중」은 옅은 「선물 보내기」 위, 옆에 「팔로우」(테두리)", () => {
    renderProfile("unverified", "save", { following: false });
    expectGiftStackWithFollowBeside(buttonByText("팔로우")!);
  });

  it("INV-V22: 로그인 전도 같다 — 칩은 옅은 「선물 보내기」 위, 「팔로우」(로그인 링크, 테두리)는 옆", () => {
    renderProfile("unverified", "login");
    const follow = buttonByText("팔로우")!;
    expect(follow.getAttribute("href")).toBe("/login");
    expectGiftStackWithFollowBeside(follow);
  });

  it("INV-V22: 팔로우하면 그 자리에서 옅은 「선물 보내기」로 바뀌고 칩은 그대로 — 보내기 화면 링크는 생기지 않는다", async () => {
    renderProfile("unverified", "save", { following: false });
    act(() => buttonByText("팔로우")!.click());
    await flush();
    const gift = buttonByText("선물 보내기")!;
    expect(gift.getAttribute("aria-disabled")).toBe("true");
    expect(gift.closest("[data-gift-stack]")?.firstElementChild?.textContent).toBe(CHIP);
    expect(giftLinks()).toHaveLength(0);
  });

  it("INV-V22 (실패경로): 인증 완료면 칩이 없고 「선물 보내기」는 보내기 화면 링크다", () => {
    renderProfile("open", "save", { following: true, verified: true });
    expect(chips()).toHaveLength(0);
    expect(host.querySelector("[data-gift-stack]")).toBeNull();
    expect(giftLinks()).toHaveLength(1);
  });

  it("INV-V22 (실패경로): 운영자에게는 칩도 버튼도 없다", () => {
    renderProfile("unverified", "hidden");
    expect(chips()).toHaveLength(0);
    expect(buttonByText("선물 보내기")).toBeUndefined();
    expect(buttonByText("팔로우")).toBeUndefined();
  });

  it("INV-V22 (실패경로): 크리에이터끼리 선물을 닫아 둔 동안은 선물 보내기 자리를 비운다 — 칩도 없다", () => {
    renderProfile("unverified", "save", { following: true, sendClosed: true });
    expect(chips()).toHaveLength(0);
    expect(buttonByText("선물 보내기")).toBeUndefined();
    expect(buttonByText("팔로우 중")).toBeDefined();
  });

  it("INV-V22 (실패경로): 본인 페이지에는 칩이 없다", () => {
    renderProfile(sendOnLinkPage(sendAvailabilityOf({ viewerRole: "creator", creatorId: card.id, ownCreatorId: card.id, following: false }), { resting: false, linked: true, verified: false }), "hidden");
    expect(chips()).toHaveLength(0);
    expect(head().textContent).toContain("내 팬꾹");
  });

  it("INV-V22 ②: 이름·태그 줄에 인증 전 표시가 없다(옛 회색 태그 「채널 확인 전」 없음)", () => {
    renderProfile("unverified", "save", { following: true });
    expect(head().textContent).not.toContain("채널 확인 전");
    expect(head().textContent).not.toContain("채널 인증 전");
    expect([...head().querySelectorAll(".tag")].map((t) => t.textContent)).not.toContain("채널 확인 전");
  });

  it("INV-V22: 서버 판정(sendOnLinkPage)과 이어 붙여도 — 인증 전·승인 서명 연결 전이면 인증 전 모양(배지 「승인 수단 등록 전」 없음)", () => {
    const send = sendOnLinkPage(sendAvailabilityOf({ viewerRole: "fan", creatorId: card.id, ownCreatorId: null, following: true }), { resting: false, linked: false, verified: false });
    renderProfile(send, "save", { following: true });
    expect(chips()).toHaveLength(1);
    expect(host.textContent).not.toContain("승인 수단 등록 전");
  });
});

describe("본인 페이지 — 채널 인증 요청을 보내 기다리는 동안 (handle.md 2026-12-04, 시안 [4])", () => {
  const SELF_WAIT = "채널 인증 확인 중";

  it("INV-V22: 본인이 인증 요청을 보내 확인 대기면 「내 팬꾹」 꼬리표 옆에 회색 배지 「채널 인증 확인 중」(누를 수 없음)", () => {
    renderProfile("self", "hidden", { selfVerifyWaiting: true });
    const tag = [...head().querySelectorAll(".tag")].find((x) => x.textContent === "내 팬꾹")!;
    const badge = tag.nextElementSibling;
    expect(badge?.textContent).toBe(SELF_WAIT);
    expect(badge?.tagName).toBe("SPAN");
    expect(chips()).toHaveLength(0);
  });

  it("INV-V22 (실패경로): 기다리는 요청이 없으면(인증 완료·이사 대기 포함) 배지가 없다", () => {
    renderProfile("self", "hidden", { selfVerifyWaiting: false });
    expect(head().textContent).toContain("내 팬꾹");
    expect(head().textContent).not.toContain(SELF_WAIT);
  });

  it("INV-V22 (실패경로): 본인 페이지가 아니면 값이 와도 배지가 없다", () => {
    renderProfile("unverified", "save", { following: true, selfVerifyWaiting: true });
    expect(host.textContent).not.toContain(SELF_WAIT);
  });
});
