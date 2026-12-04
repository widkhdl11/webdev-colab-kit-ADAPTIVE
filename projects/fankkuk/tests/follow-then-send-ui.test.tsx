import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { FollowThenSend } from "@/features/creator-follow/ui/follow-then-send";

// 「팔로우하고 선물 보내기」(FollowThenSend)의 겉 동작 — 팔로우를 저장한 뒤에만 그 크리에이터를 고른 보내기 화면으로 간다(session-login INV-L9).
// 저장 요청(/api/follows)은 fetch 를 바꿔 끼워 본다 — 부품·저장 훅·저장 함수는 진짜를 쓴다(tests/profile-single-send-ui.test.tsx 와 같은 방식).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CREATOR_ID = "00000000-0000-4000-b000-000000000001";

let host: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  router.refresh.mockReset();
  router.push.mockReset();
  fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function renderAndPress() {
  act(() => root.render(<FollowThenSend creatorId={CREATOR_ID} creatorName="하루" signedIn receiverVerified />));
  act(() => host.querySelector<HTMLButtonElement>("button")!.click());
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe("FollowThenSend — 팔로우하고 선물 보내기 (INV-L9)", () => {
  it("INV-L9: 팔로우 저장에 성공하면 그 크리에이터를 고른 선물 보내기 화면으로 간다", async () => {
    renderAndPress();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ creatorId: CREATOR_ID, following: true });
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith(`/gifts/new?creator=${CREATOR_ID}`);
  });

  it("INV-L9 (실패경로): 저장이 500 으로 실패하면 이동하지 않고 「팔로우 설정을 저장하지 못했습니다」를 알린다", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    renderAndPress();
    await flush();
    expect(router.push).not.toHaveBeenCalled();
    const status = host.querySelector<HTMLElement>('[role="status"]');
    expect(status?.textContent).toContain("팔로우 설정을 저장하지 못했습니다");
  });

  it("INV-L9 (실패경로): 세션이 끝나 401 이면 보내기 화면이 아니라 로그인 화면으로 간다", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    renderAndPress();
    await flush();
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/login");
  });
});

// creator-verification INV-V22: 인증 전 크리에이터는 선물을 받을 수 없다 — 팔로우만 저장하고 보내기 화면으로 넘기지 않는다(그 자리를 다시 그린다)
describe("FollowThenSend — 인증 전 크리에이터 (INV-V22)", () => {
  it("INV-V22: 버튼은 「팔로우」 — 저장에 성공해도 보내기 화면으로 가지 않고 화면만 다시 그린다", async () => {
    act(() => root.render(<FollowThenSend creatorId={CREATOR_ID} creatorName="하루" signedIn receiverVerified={false} />));
    // 팔로우 전에도 칩 「준비 중」은 옅은 「선물 보내기」 위, 「팔로우」는 그 묶음 밖 테두리 버튼(2026-12-04 사용자)
    const before = host.querySelector<HTMLButtonElement>('button[aria-disabled="true"]')!;
    expect(before.getAttribute("aria-label")).toBe("하루님 선물 보내기");
    expect(before.closest("[data-gift-stack]")?.firstElementChild?.textContent).toBe("준비 중");
    const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "팔로우")!;
    expect(button.closest("[data-gift-stack]")).toBeNull();
    expect(button.classList.contains("btn--line")).toBe(true);
    expect(button.getAttribute("aria-label")).toBe("하루님 팔로우");
    act(() => button.click());
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalledTimes(1);
    // 같은 자리가 곧바로 옅은 「선물 보내기」(누를 수 없음)로 바뀌고 키보드 초점이 그리로 옮겨 간다(UI 리뷰 — 초점이 사라지지 않게)
    const wait = host.querySelector<HTMLButtonElement>('button[aria-disabled="true"]');
    expect(wait?.getAttribute("aria-label")).toBe("하루님 선물 보내기");
    expect(document.activeElement).toBe(wait);
    expect(host.textContent).toContain("준비 중");
  });

  it("INV-V22 (실패경로): 로그인 전이면 「팔로우」가 로그인 링크", () => {
    act(() => root.render(<FollowThenSend creatorId={CREATOR_ID} creatorName="하루" signedIn={false} receiverVerified={false} />));
    const link = host.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/login");
    expect(link.textContent).toBe("팔로우");
    expect(link.closest("[data-gift-stack]")).toBeNull();
    expect(host.querySelector('[data-gift-stack] button[aria-disabled="true"]')?.getAttribute("aria-label")).toBe("하루님 선물 보내기");
  });
});
