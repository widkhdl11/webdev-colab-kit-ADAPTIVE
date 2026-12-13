import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
const send = vi.fn();
vi.mock("@/features/creator-verify/api/send-verification", () => ({ sendVerification: (...args: unknown[]) => send(...args) }));

import { CHANNEL_PLATFORMS, CHANNEL_URL_EXAMPLES, CHANNEL_URL_MESSAGE } from "@/entities/creator/model/channel-url";
import type { MyVerification, MyVerificationState } from "@/entities/creator/model/creator-verification";
import { CreatorChannelOwnerRow } from "@/widgets/creator-account/ui/creator-account-page";

// 「내 팬꾹 설정 > 채널 인증」 탭의 「본인 채널 인증」 카드 — 2026-12-07 배치 재작업
// (UX 명세 creator-profile 「2026-12-07 바뀌는 것」, 카드 fankkuk-20261207-2-d1·d2, design-prompt 9·16·17절).
// 카드 하나 · 번호 1·2 · 끝 줄의 「채널 인증 요청」. 확인 중 · 완료 · 링크 확인 필요는 값만. 요청 버튼은 늘 켜 두고 누를 때 판정한다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base: MyVerificationState = {
  creatorId: "c1",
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
const row = (patch: Partial<MyVerification>): MyVerification => ({
  id: "v1",
  platform: "youtube",
  channelUrl: "https://www.youtube.com/@haru",
  linkHandle: "haru",
  method: "link",
  status: "posted",
  issuedAt: "2026-12-04T03:00:00Z",
  reasonCode: null,
  remainingCount: 2,
  ...patch,
});
const verified: MyVerificationState = { ...base, verified: true, channelUrl: "https://www.youtube.com/@haru", verifiedAt: "2026-11-02T03:00:00Z", nextRecheckAt: "2027-01-31T03:00:00Z" };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  send.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(state: MyVerificationState = base, rows: MyVerification[] = []) {
  act(() => root.render(<CreatorChannelOwnerRow verification={{ state, rows, apiPlatforms: [], loginId: "qa_c1029a" }} />));
}
const card = () => host.querySelector<HTMLElement>("#verify")!;
const btn = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text && !b.closest("dialog"));
const headText = () => card().querySelector("h2")!.parentElement!.textContent;
const steps = () => [...card().querySelectorAll("ol > li h3")].map((h) => h.textContent?.trim());
/** 카드 안 채운 버튼(.btn 이면서 테두리 · 글자 버튼이 아닌 것) — 닫힌 확인 창 안은 뺀다 */
const filled = () =>
  [...card().querySelectorAll<HTMLElement>(".btn")].filter((b) => !b.closest("dialog") && !/btn--(line|text)/.test(b.className)).map((b) => b.textContent?.trim());
const input = () => card().querySelector<HTMLInputElement>("input[inputmode='url']")!;
function type(v: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), v);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const errText = () => document.getElementById(input().getAttribute("aria-describedby") ?? "")?.textContent ?? "";

describe("채널 인증 전 — 카드 하나에 번호 1·2 와 끝 줄", () => {
  it("INV-V17·INV-V22: 제목 옆 「채널 인증 전」, 아래 한 줄은 선물 조건, 번호는 1 · 2 둘(옛 3 「팬꾹 확인 및 승인」 없음)", () => {
    render();
    expect(headText()).toBe("본인 채널 인증채널 인증 전");
    expect(card().textContent).toContain("인증을 마쳐야 선물을 받을 수 있습니다.");
    expect(steps()).toEqual(["활동 채널에 팬꾹 링크 올리기", "링크를 올린 활동 채널 주소 알려 주기"]);
    expect(card().textContent).not.toContain("팬꾹 확인 및 승인");
    // 끝 줄 — 왼쪽 한 줄 · 오른쪽 요청, 번호 목록 뒤
    const req = btn("채널 인증 요청")!;
    expect(card().querySelector("ol")!.compareDocumentPosition(req) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(req.parentElement!.parentElement!.textContent).toContain("요청하면 운영자가 채널에서 링크를 확인해요.");
  });

  it("1번 줄은 로그인한 크리에이터의 「내 팬꾹 링크」 · 밑줄 글자 「복사」(58절), 채운 버튼은 「채널 인증 요청」 하나", () => {
    render();
    expect(card().textContent).toContain("내 팬꾹 링크");
    expect(card().textContent).toContain("fankkuk.com/haru");
    const copy = card().querySelector<HTMLButtonElement>('button[aria-label="팬꾹 링크 복사"]')!;
    expect(copy.className).toContain("btn--text");
    expect(filled()).toEqual(["채널 인증 요청"]);
  });

  it("「예시 보기」는 처음 닫혀 있고, 열면 「예시」 표시가 붙은 상자에 두 칸 — 크리에이터 본인 링크로 보인다", () => {
    render();
    const t = btn("예시 보기")!;
    expect(t.getAttribute("aria-expanded")).toBe("false");
    expect(card().querySelector("figure")).toBeNull();
    act(() => t.click());
    expect(btn("예시 닫기")!.getAttribute("aria-expanded")).toBe("true");
    const fig = card().querySelector("figure")!;
    expect(document.getElementById(btn("예시 닫기")!.getAttribute("aria-controls")!)).toBe(fig);
    expect(fig.textContent).toContain("예시");
    // 두 곳: A 프로필 소개 · B 정보 탭의 링크
    expect(fig.textContent).toContain("A소개에 팬꾹 링크");
    expect(fig.textContent).toContain("B링크로 추가해도 돼요");
    expect(fig.textContent).toContain("fankkuk.com/haru");
    act(() => btn("예시 닫기")!.click());
    expect(card().querySelector("figure")).toBeNull();
  });

  it("INV-V2: 주소 칸 아래 「주소 예시」 글자 버튼 넷(코드 값, 치지직 먼저)이 칸 예시 글자를 바꾸고, 맞는 주소를 넣으면 따라간다", () => {
    render();
    // 고르는 칸이 아니라 예시 — 주소 칸 뒤에 「주소 예시」 이름표와 함께 온다
    const group = card().querySelector('[role="group"]')!;
    expect(group.getAttribute("aria-label")).toBe("주소 예시");
    expect(group.textContent!.startsWith("주소 예시")).toBe(true);
    expect(input()!.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const chips = [...card().querySelectorAll<HTMLButtonElement>('[role="group"] button')];
    expect(chips.map((c) => c.textContent)).toEqual(["치지직", "유튜브", "SOOP", "인스타그램"]);
    expect(chips).toHaveLength(CHANNEL_PLATFORMS.length);
    expect(chips[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(input().placeholder).toBe(CHANNEL_URL_EXAMPLES[0]!.example);
    act(() => chips[3]!.click());
    expect(input().placeholder).toBe("https://www.instagram.com/사용자이름");
    type("https://www.youtube.com/@haru");
    const pressed = [...card().querySelectorAll('[role="group"] button[aria-pressed="true"]')].map((c) => c.textContent);
    expect(pressed).toEqual(["유튜브"]);
  });
});

describe("요청 — 버튼은 늘 켜 두고 누를 때 판정 (17-3의 4)·5))", () => {
  it("INV-V2 (실패경로): 빈 칸으로 요청하면 칸 아래에 「링크를 올린 채널 주소를 입력해 주세요.」, 서버에 보내지 않는다", () => {
    render();
    const req = btn("채널 인증 요청")!;
    expect(req.getAttribute("aria-disabled")).toBe("false");
    expect(input().getAttribute("aria-invalid")).toBe("false");
    act(() => req.click());
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(errText()).toContain("링크를 올린 채널 주소를 입력해 주세요.");
    expect(send).not.toHaveBeenCalled();
  });

  it("INV-V2 (실패경로): 입력하는 동안에는 오류를 보이지 않고, 요청한 뒤에 팬꾹 주소 · 받지 않는 플랫폼 · 형식 틀림을 가른다. 고치면 지운다", () => {
    render();
    type("https://fankkuk.com/sample");
    expect(input().getAttribute("aria-invalid")).toBe("false");
    act(() => btn("채널 인증 요청")!.click());
    expect(errText()).toContain(CHANNEL_URL_MESSAGE.fankkuk);
    type("https://fankkuk.com.example.org/sample");
    expect(errText()).toContain(CHANNEL_URL_MESSAGE.unsupported);
    type("https://chzzk.naver.com/");
    expect(errText()).toContain("채널 주소 형식을 확인해 주세요. 예: https://chzzk.naver.com/채널ID");
    type("https://www.youtube.com/@haru");
    expect(input().getAttribute("aria-invalid")).toBe("false");
    expect(input().getAttribute("aria-describedby")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("INV-V2: 맞는 주소로 요청하면 주소에서 알아낸 채널 주소 하나를 보낸다(칩 값은 보내지 않는다)", async () => {
    send.mockResolvedValue({ kind: "ok" });
    render();
    type("https://m.youtube.com/@Haru/videos");
    await act(async () => {
      btn("채널 인증 요청")!.click();
      await Promise.resolve();
    });
    expect(send).toHaveBeenCalledWith({ action: "request", channelUrl: "https://www.youtube.com/@haru" });
  });

  it("INV-V2: 주소를 넣은 뒤 칩을 다른 플랫폼으로 바꿔도 주소 하나만 보내고 칩 때문에 막지 않는다", async () => {
    send.mockResolvedValue({ kind: "ok" });
    render();
    type("https://www.youtube.com/@haru");
    act(() => [...card().querySelectorAll<HTMLButtonElement>('[role="group"] button')].find((c) => c.textContent === "인스타그램")!.click());
    await act(async () => {
      btn("채널 인증 요청")!.click();
      await Promise.resolve();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ action: "request", channelUrl: "https://www.youtube.com/@haru" });
  });
});

describe("상태마다 카드가 바뀐다", () => {
  it("INV-V17: 팬꾹 링크가 없으면 1 자리에 링크 만들기만 — 2 · 요청 줄은 만든 뒤에", () => {
    render({ ...base, handle: null });
    expect(steps()).toEqual(["팬꾹 링크 만들기"]);
    expect(card().querySelector("input[placeholder='haru']")).not.toBeNull();
    expect(input()).toBeNull();
    expect(btn("채널 인증 요청")).toBeUndefined();
    // 빈 칸에서 「만들기」를 누르면 칸 아래에 이유가 보인다(꺼진 버튼으로 숨기지 않는다)
    act(() => btn("만들기")!.click());
    expect(card().querySelector('[id$="-link-line"]')!.textContent).toContain("만들 팬꾹 링크 주소를 입력해 주세요.");
  });

  it("INV-U14 (S14e, 실패경로): 링크 만들기 칸에 로그인 아이디와 같은 값(대소문자만 다름)을 넣으면 서버에 묻지 않고 「로그인 아이디와 다르게 정해 주세요.」", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ result: "available" })));
    vi.stubGlobal("fetch", fetchSpy);
    try {
      act(() => root.render(<CreatorChannelOwnerRow verification={{ state: { ...base, handle: null }, rows: [], apiPlatforms: [], loginId: "qa_c1029a" }} />));
      const link = card().querySelector<HTMLInputElement>("input[placeholder='haru']")!;
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      const typeLink = async (v: string) => {
        act(() => {
          setValue.call(link, v);
          link.dispatchEvent(new Event("input", { bubbles: true }));
        });
        await act(async () => {
          vi.advanceTimersByTime(1000);
          await Promise.resolve();
        });
      };
      await typeLink("QA_C1029A");
      // 칸 아래 안내 칸 하나만 본다 — 고정 안내가 같은 문장으로 시작해 카드 전체로 보면 늘 통과한다
      const lineBox = document.getElementById(link.getAttribute("aria-describedby")!.split(" ")[0]!)!;
      expect(lineBox.id.endsWith("-link-line")).toBe(true);
      expect(lineBox.textContent).toContain("로그인 아이디와 다르게 정해 주세요.");
      // 「만들기」는 늘 켜져 있고(17-3의 5)) 눌러도 확인 창이 열리지 않는다
      expect(btn("만들기")?.getAttribute("aria-disabled")).toBe("false");
      act(() => btn("만들기")!.click());
      expect(host.querySelector("dialog[open]")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
      // 다른 값이면 서버에 묻는다 — 위 단언이 「아무 값도 묻지 않음」으로 통과하지 않게
      await typeLink("qalink1029");
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("INV-V17·INV-V22: 확인 중이면 값만(채널 주소 · 내 팬꾹 링크) + 선물 조건 한 줄 + 테두리 「요청 취소」 — 입력 칸 · 번호 · 닉네임 없음", () => {
    render(base, [row({})]);
    expect(headText()).toBe("본인 채널 인증확인 중");
    const t = card().textContent!;
    expect(t).toContain("https://www.youtube.com/@haru");
    expect(t).toContain("fankkuk.com/haru");
    expect(t).toContain("운영자가 확인하면 채널 인증이 끝나고, 그때부터 선물을 받을 수 있습니다.");
    expect(t).not.toContain("닉네임");
    expect(card().querySelector("input")).toBeNull();
    expect(card().querySelector("ol")).toBeNull();
    expect(btn("요청 취소")!.className).toContain("btn--line");
    expect(filled()).toEqual([]);
  });

  it("INV-V20: 채널 인증 완료는 접지 않고 값(채널 주소 · 인증한 날 · 다음 재확인)을 보인다. 「채널 변경」을 누르면 1·2 가 열린다", () => {
    render(verified);
    expect(headText()).toBe("본인 채널 인증채널 인증 완료");
    const t = card().textContent!;
    expect(card().querySelector<HTMLAnchorElement>('a[href="https://www.youtube.com/@haru"]')?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(t).toContain("2026.11.02");
    expect(t).toContain("2027.01.31");
    expect(t).not.toContain("선물을 받을 수");
    expect(card().querySelector("ol")).toBeNull();
    const change = btn("채널 변경")!;
    expect(change.className).toContain("btn--line");
    act(() => change.click());
    const moved = document.getElementById(btn("닫기")!.getAttribute("aria-controls")!)!;
    expect(card().contains(moved)).toBe(true);
    expect(moved.textContent).toContain("새 채널로 다시 인증받아야 해요.");
    expect(steps()).toEqual(["활동 채널에 팬꾹 링크 올리기", "링크를 올린 활동 채널 주소 알려 주기"]);
  });

  it("INV-V19: 반려면 사유 한 줄 상자 + 같은 1·2 + 「채널 인증 재요청」", () => {
    render(base, [row({ status: "rejected", reasonCode: "link_not_found", remainingCount: 7 })]);
    expect(headText()).toBe("본인 채널 인증반려");
    // INV-V15: 남은 횟수(7)는 반려 화면 어디에도 없다
    expect(card().textContent).not.toContain("7");
    // 사용자 12-07 「사유가 눈에 잘 띄게」 — 제목 줄과 사유 줄을 따로, 상자는 카드 안내 한 줄보다 먼저
    const box = card().querySelector('[role="alert"]')!;
    expect([...box.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["반려 사유", "팬꾹 링크를 찾지 못함"]);
    expect(box.compareDocumentPosition([...card().querySelectorAll("p")].find((p) => p.textContent?.startsWith("인증을 마쳐야"))!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(steps()).toHaveLength(2);
    expect(filled()).toEqual(["채널 인증 재요청"]);
  });

  it("INV-V15: 신청 마감이면 스펙 문장 상자 + 「1:1 문의」, 다른 채널로 낼 수 있게 1·2 는 남는다 — 남은 횟수는 없다", () => {
    render(base, [row({ status: "rejected", reasonCode: "link_not_found", remainingCount: 0 })]);
    expect(headText()).toBe("본인 채널 인증신청 마감");
    expect(card().querySelector('[role="alert"]')!.textContent).toContain("이 채널로는 더 요청할 수 없습니다. 1:1 문의를 이용해 주세요.");
    expect([...card().querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toContainEqual(["1:1 문의", "/support/inquiry"]);
    expect(steps()).toHaveLength(2);
    expect(card().textContent).not.toMatch(/남은|[0-9]+ *(번|회)/);
  });

  it("INV-V20: 링크 확인 필요면 날짜가 든 경고 · 1번 그대로 · 2번 자리에 지금 채널 주소 값 · 「채널 인증 재요청」", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T00:00:00Z"));
    try {
      render({ ...verified, graceUntil: "2026-12-21T03:00:00Z" });
      expect(headText()).toBe("본인 채널 인증링크 확인 필요");
      const warnBox = card().querySelector('[role="alert"]')!;
      expect([...warnBox.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["활동 중인 채널에서 팬꾹 링크를 찾지 못했습니다.", "12월 21일까지 다시 올려 주세요"]);
      expect(steps()).toEqual(["활동 채널에 팬꾹 링크 올리기", "링크를 올린 활동 채널 주소"]);
      expect(input()).toBeNull();
      expect(card().querySelectorAll("ol > li")[1]!.textContent).toContain("https://www.youtube.com/@haru");
      expect(filled()).toEqual(["채널 인증 재요청"]);
      send.mockResolvedValue({ kind: "ok" });
      act(() => btn("채널 인증 재요청")!.click());
      expect(send).toHaveBeenCalledWith({ action: "recheck_request" });
      render({ ...verified, graceUntil: "2026-12-21T03:00:00Z", recheckRequestedAt: "2026-12-06T03:00:00Z" });
      expect(btn("채널 인증 재요청")).toBeUndefined();
      expect(card().textContent).toContain("다시 요청했어요 · 12월 6일");
    } finally {
      vi.useRealTimers();
    }
  });
});
