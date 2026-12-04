import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/creators", useSearchParams: () => new URLSearchParams() }));

import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { FollowButton } from "@/features/creator-follow/ui/follow-button";
import { CreatorSearchPage } from "@/widgets/creator-search/ui/creator-search-page";

// 찾기·홈 카드의 선물 칸 — 인증 전 크리에이터(creator-verification INV-V22, 시안 channel-verify-gift-gate-20261204 [2] C안).
// 팔로우 중이면 「선물 보내기」 자리가 옅은 채움 + 선물 아이콘 + 「준비 중」(누를 수 없음, 읽히는 이름 「선물 보내기 준비 중」). 팔로우 전은 「팔로우」 그대로.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base: CreatorCard = {
  id: "00000000-0000-4000-b000-000000000001",
  name: "소담",
  platform: "유튜브",
  tags: [],
  channelTitle: "소담의 작업실",
  intro: "손으로 만든 작은 소품을 올리는 공방 채널입니다.",
  alias: "",
  approvalMinutes: 60,
  faceTone: "var(--face-1)",
  following: true,
  handle: "sodam",
  photoPath: null,
  verified: false,
};

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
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

const main = () => host.querySelector<HTMLElement>('[data-card-btn="main"]');
const giftLinks = () => host.querySelectorAll('a[href^="/gifts/new"]');
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

function renderCard(following: boolean, receiverVerified: boolean) {
  act(() => root.render(<FollowButton creatorId={base.id} creatorName={base.name} initialFollowing={following} variant="card" mode="save" receiverVerified={receiverVerified} />));
}

describe("카드 띠 — 인증 전 크리에이터의 선물 칸 (creator-verification INV-V22)", () => {
  it("INV-V22: 팔로우 중이면 선물 칸이 「준비 중」 — 누를 수 없고(aria-disabled) 읽히는 이름은 「선물 보내기 준비 중」, 보내기 화면 링크 없음", () => {
    renderCard(true, false);
    const m = main()!;
    expect(m.tagName).toBe("BUTTON");
    expect(m.getAttribute("aria-disabled")).toBe("true");
    expect(m.getAttribute("aria-label")).toBe(`${base.name} 선물 보내기 준비 중`);
    expect(m.textContent?.trim()).toBe("준비 중");
    expect(m.hasAttribute("data-send-wait")).toBe(true);
    // 선물 아이콘(띠의 「선물 보내기」와 같은 그림)
    expect(m.querySelector("svg")).not.toBeNull();
    expect(giftLinks()).toHaveLength(0);
    // 팔로우 취소(아이콘)는 그대로 옆에
    expect(host.querySelector('[data-card-btn="sub"]')?.getAttribute("aria-label")).toBe("소담 팔로우 취소");
  });

  it("INV-V22: 「준비 중」을 눌러도 아무 일도 없다(저장·이동 없음)", () => {
    renderCard(true, false);
    act(() => main()!.click());
    expect(fetch).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("INV-V22: 팔로우 전은 「팔로우」 그대로 — 누르면 그 자리에서 「준비 중」으로 바뀐다", async () => {
    renderCard(false, false);
    expect(main()?.textContent?.trim()).toBe("팔로우");
    act(() => main()!.click());
    await flush();
    expect(main()?.textContent?.trim()).toBe("준비 중");
    expect(giftLinks()).toHaveLength(0);
  });

  it("INV-V22 (실패경로): 인증 완료면 선물 칸은 보내기 화면 링크 「선물 보내기」", () => {
    renderCard(true, true);
    expect(main()?.tagName).toBe("A");
    expect(main()?.textContent?.trim()).toBe("선물 보내기");
    expect(main()?.hasAttribute("data-send-wait")).toBe(false);
    expect(giftLinks()).toHaveLength(1);
  });
});

describe("크리에이터 찾기 — 카드 데이터의 인증 여부를 띠에 넘긴다 (INV-V22)", () => {
  it("INV-V22: 인증 전 카드는 「준비 중」, 인증 완료 카드는 「선물 보내기」 링크", () => {
    const done: CreatorCard = { ...base, id: "00000000-0000-4000-b000-000000000002", name: "하루", handle: "haru", verified: true };
    act(() => root.render(<CreatorSearchPage creators={[base, done]} tagOptions={[]} followMode="save" />));
    const items = [...host.querySelectorAll("li")].filter((li) => li.querySelector("[data-card-btn]"));
    const byName = (name: string) => items.find((li) => li.textContent?.includes(name))!;
    expect(byName("소담").querySelector('[data-card-btn="main"]')?.getAttribute("aria-label")).toBe("소담 선물 보내기 준비 중");
    expect(byName("소담").querySelector('a[href^="/gifts/new"]')).toBeNull();
    expect(byName("하루").querySelector('a[href^="/gifts/new"]')).not.toBeNull();
  });

  it("머리 안내 문장은 「본인 채널 인증」 용어", () => {
    act(() => root.render(<CreatorSearchPage creators={[base]} tagOptions={[]} followMode="save" />));
    const headText = host.querySelector("header")?.textContent ?? "";
    expect(headText).toContain("이름 옆 체크는 본인 채널 인증을 마친 크리에이터입니다.");
    expect(headText).not.toContain("채널 소유자 확인");
  });
});
