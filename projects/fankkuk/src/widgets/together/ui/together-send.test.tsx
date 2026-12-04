import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import type { TogetherPageProps } from "../api/load-together";
import { TogetherPage } from "./together-page";

// 「○○님과 함께한 시간」의 다음 기념일 칸 선물 보내기 자리 — 받는 크리에이터가 채널 인증 전이면 공개 페이지와 같은 「준비 중」 처리
// (creator-verification INV-V22, UX 명세 handle.md 2026-12-04 절, 시안 channel-verify-gift-gate-20261204 C안).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const ID = "00000000-0000-4000-b000-000000000001";

function props(send: TogetherPageProps["send"], following: boolean): TogetherPageProps {
  return {
    summary: { creatorId: ID, creatorName: "하루", creatorHandle: "haru", creatorPhotoPath: null, giftCount: 1, replyCount: 0, firstGiftOn: "2026-10-01", dayCount: 14 },
    creatorPhotoUrl: null,
    path: "/gifts/with/haru",
    anniversary: { name: "생일", daysLeft: 3, resumeText: null },
    send,
    following,
    signedIn: true,
    recent: [],
    older: [],
    first: null,
    photoBase: "http://photo.test",
    channel: null,
  };
}

const spot = () => host.querySelector("#ann-h")?.closest("section");
const chip = () => spot()?.querySelector("[data-send-chip]");
const sendLink = () => spot()?.querySelector(`a[href^="/gifts/new"]`);

describe("INV-V22: 함께한 시간 — 인증 전 크리에이터의 선물 보내기 자리", () => {
  it("INV-V22: 팔로우 중이면 「선물 보내기」가 옅은 누를 수 없는 버튼(보내기 화면 링크 없음)이고 바로 위에 칩 「준비 중」", () => {
    act(() => root.render(<TogetherPage {...props("unverified", true)} />));
    expect(chip()?.textContent).toBe("준비 중");
    expect(sendLink()).toBeNull();
    const wait = [...(spot()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "선물 보내기");
    expect(wait?.getAttribute("aria-disabled")).toBe("true");
    expect(wait?.getAttribute("aria-describedby")).toBe(chip()?.id);
    // 칩과 버튼이 한 묶음 — 칩 바로 다음이 그 버튼
    expect(chip()?.nextElementSibling).toBe(wait);
    // 공개 페이지와 같은 모양 — 선물 상자 아이콘(꾸밈이라 읽지 않는다, 시안 C안)
    expect(wait?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("INV-V22: 팔로우 전이면 「팔로우하고 선물 보내기」 대신 「팔로우」(테두리) — 칩 「준비 중」은 옅은 「선물 보내기」 위(2026-12-04 사용자)", () => {
    act(() => root.render(<TogetherPage {...props("unverified", false)} />));
    expect(chip()?.textContent).toBe("준비 중");
    expect(spot()?.textContent).not.toContain("팔로우하고 선물 보내기");
    const gift = chip()?.nextElementSibling;
    expect(gift?.getAttribute("aria-disabled")).toBe("true");
    expect(gift?.textContent).toContain("선물 보내기");
    const follow = [...(spot()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "팔로우");
    expect(follow?.closest("[data-gift-stack]")).toBeNull();
    expect(follow?.classList.contains("btn--line")).toBe(true);
  });

  it("INV-V22 (실패경로): 인증 완료면 칩이 없고 「선물 보내기」는 보내기 화면 링크, 팔로우 전이면 「팔로우하고 선물 보내기」", () => {
    act(() => root.render(<TogetherPage {...props("open", true)} />));
    expect(chip()).toBeFalsy();
    expect(sendLink()?.textContent).toBe("선물 보내기");
    act(() => root.render(<TogetherPage {...props("needs_follow", false)} />));
    expect(chip()).toBeFalsy();
    expect(spot()?.textContent).toContain("팔로우하고 선물 보내기");
  });
});
