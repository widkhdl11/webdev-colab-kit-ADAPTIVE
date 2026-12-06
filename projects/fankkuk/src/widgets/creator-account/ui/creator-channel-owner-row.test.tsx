import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
// 안내 판 안쪽(VerificationPanel)은 그대로 쓰는 부품이라 여기서는 자리만 본다 — 안쪽 동작은 creator-verify 시험이 본다
vi.mock("@/features/creator-verify/ui/verification-panel", () => ({
  VerificationPanel: () => <div data-board="">안내 판</div>,
  VerificationStageTag: () => null,
}));

import type { MyVerificationState } from "@/entities/creator/model/creator-verification";
import { CreatorChannelOwnerRow } from "./creator-account-page";

// 프로필 수정 「채널」 탭 맨 위 인증 상태 (2026-12-06 v4, UX 명세 creator-profile 「v4」 상태 verify_done_line, design-rules 58절).
// 인증 완료면 초록 한 줄 「✓ 본인 채널 인증 완료 · 보기」, 아니면 지금 안내 판이 펼친 채로. 채널이 없으면 「내 팬꾹 만들기」.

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
  window.history.replaceState(null, "", "/");
});

const base: MyVerificationState = {
  creatorId: "00000000-0000-4000-b000-000000000001",
  name: "하루",
  channelTitle: "하루의 놀이터",
  verified: false,
  platform: null,
  channelUrl: null,
  verifiedAt: null,
  operatorOnly: false,
  handle: "haru",
  nextRecheckAt: null,
  graceUntil: null,
  recheckRequestedAt: null,
};

async function render(patch: Partial<MyVerificationState> = {}) {
  act(() => root.render(<CreatorChannelOwnerRow verification={{ state: { ...base, ...patch }, rows: [], apiPlatforms: [] }} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}
const toggle = () => host.querySelector<HTMLButtonElement>("#verify > p button[aria-expanded]");

describe("채널 탭 인증 상태 — 완료면 한 줄, 아니면 펼친 안내 판 (2026-12-06 v4)", () => {
  it("인증 완료면 「✓ 본인 채널 인증 완료」 한 줄 + 밑줄 「보기」 — 안내 판은 접혀 있고, 판 이름 h2 는 화면 낭독기용으로만", async () => {
    await render({ verified: true, platform: "chzzk", channelUrl: "https://chzzk.naver.com/abc" });
    const sec = host.querySelector("#verify")!;
    expect(sec.getAttribute("data-verify")).toBe("done");
    expect(sec.querySelector(":scope > p")?.textContent).toBe("✓본인 채널 인증 완료보기");
    expect(sec.querySelector("h2")?.closest(".sr-only")).not.toBeNull();
    expect(toggle()?.classList.contains("btn--text")).toBe(true);
    expect(host.querySelector("[data-board]")).toBeNull();
  });

  it("「보기」를 누르면 그 아래 안내 판이 열리고 버튼은 「닫기」", async () => {
    await render({ verified: true });
    await act(async () => toggle()!.click());
    expect(toggle()?.getAttribute("aria-expanded")).toBe("true");
    expect(toggle()?.textContent).toBe("닫기");
    expect(host.querySelector("[data-board]")).not.toBeNull();
  });

  it("주소가 #verify 면 인증 완료여도 안내 판을 펼친 채 연다(옛 안내 링크)", async () => {
    window.history.replaceState(null, "", "/creator/profile?tab=channel#verify");
    await render({ verified: true });
    expect(host.querySelector("[data-board]")).not.toBeNull();
  });

  it("(실패경로) 인증 전이면 완료 한 줄이 없고 「본인 채널 인증」 카드에 안내 판이 펼친 채로 — 여닫는 버튼이 없다", async () => {
    await render();
    const sec = host.querySelector("#verify")!;
    expect(sec.getAttribute("data-verify")).toBe("board");
    expect(sec.textContent).not.toContain("인증 완료");
    expect(sec.querySelector("h2")?.textContent).toBe("본인 채널 인증");
    expect(host.querySelector("[data-board]")).not.toBeNull();
    expect(toggle()).toBeNull();
  });

  it("(실패경로) 인증됐어도 재확인 유예 중(링크 확인 필요)이면 할 일이 남아 안내 판을 펼친다", async () => {
    await render({ verified: true, graceUntil: "2026-12-20T00:00:00Z" });
    expect(host.querySelector("#verify")?.getAttribute("data-verify")).toBe("board");
    expect(host.querySelector("[data-board]")).not.toBeNull();
  });

  it("채널이 없으면(signup INV-U21) 안내 판 대신 「내 팬꾹 만들기」", async () => {
    await render({ name: null });
    expect(host.querySelector("[data-board]")).toBeNull();
    expect([...host.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["내 팬꾹 만들기"]);
  });
});
