import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BoxTiles, type BoxTileView } from "@/widgets/creator-profile/ui/box-tiles";
import { MyReplyCards } from "@/widgets/creator-profile/ui/my-reply-cards";

// 공개 페이지 진행 중인 선물함 — 폭이 정해진 줄을 가로로 넘긴다(2026-12-06 사용자 「여러 개면 넘겨서 보게」, design-rules 60절).
// 넘김 버튼은 줄이 넘칠 때만, 끝 쪽 버튼은 꺼진다. jsdom 은 배치를 하지 않으므로 줄 폭을 직접 정해 준다.
// 꺼짐은 aria-disabled 로 알린다 — disabled 로 끄면 눌러서 끝에 닿은 버튼에서 키보드 초점이 body 로 빠진다(2026-12-06 ux 리뷰 중간).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const box = (n: number): BoxTileView => ({ id: `b${n}`, name: `선물함${n}`, description: null, badge: null, actionLabel: "신청", href: `/gift-boxes/b${n}` });
let host: HTMLDivElement;
let root: Root;
let widths = { client: 0, scroll: 0 };
const saved = { client: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth"), scroll: Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth") };

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => widths.client });
  Object.defineProperty(Element.prototype, "scrollWidth", { configurable: true, get: () => widths.scroll });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (saved.client) Object.defineProperty(HTMLElement.prototype, "clientWidth", saved.client);
  if (saved.scroll) Object.defineProperty(Element.prototype, "scrollWidth", saved.scroll);
});

const arrows = () => [...host.querySelectorAll<HTMLButtonElement>('button[aria-controls="boxes-track"]')];

describe("진행 중인 선물함 가로 넘김", () => {
  it("줄이 넘치면 이전(꺼짐)·다음(켜짐) 버튼이 보이고, 줄에 키보드 초점이 간다", () => {
    widths = { client: 600, scroll: 1500 };
    act(() => root.render(<BoxTiles boxes={[1, 2, 3, 4, 5].map(box)} />));
    expect(arrows().map((b) => `${b.getAttribute("aria-label")}:${b.getAttribute("aria-disabled") === "true" ? "off" : "on"}`)).toEqual(["이전 선물함:off", "다음 선물함:on"]);
    expect(host.querySelector("#boxes-track")?.getAttribute("tabindex")).toBe("0");
    expect(host.querySelectorAll("#boxes-track > li")).toHaveLength(5);
  });
  it("끝까지 넘기면 다음 버튼이 꺼지고 이전 버튼이 켜진다", () => {
    widths = { client: 600, scroll: 1500 };
    act(() => root.render(<BoxTiles boxes={[1, 2, 3, 4, 5].map(box)} />));
    const track = host.querySelector<HTMLUListElement>("#boxes-track")!;
    Object.defineProperty(track, "scrollLeft", { configurable: true, get: () => 900 });
    act(() => track.dispatchEvent(new Event("scroll", { bubbles: true })));
    expect(arrows().map((b) => `${b.getAttribute("aria-label")}:${b.getAttribute("aria-disabled") === "true" ? "off" : "on"}`)).toEqual(["이전 선물함:on", "다음 선물함:off"]);
  });
  it("(실패경로) 줄이 다 보이면 넘김 버튼을 그리지 않고 줄도 초점을 받지 않는다", () => {
    widths = { client: 600, scroll: 600 };
    act(() => root.render(<BoxTiles boxes={[box(1)]} />));
    expect(arrows()).toHaveLength(0);
    expect(host.querySelector("#boxes-track")?.hasAttribute("tabindex")).toBe(false);
    expect(host.querySelector("h2#boxes-h")?.textContent).toBe("진행 중인 선물함");
  });
  it("(실패경로) 다음 버튼으로 끝에 닿아도 초점이 그 버튼에 남고, 꺼진 버튼을 눌러도 넘어가지 않는다", () => {
    widths = { client: 600, scroll: 1500 };
    act(() => root.render(<BoxTiles boxes={[1, 2, 3, 4, 5].map(box)} />));
    const track = host.querySelector<HTMLUListElement>("#boxes-track")!;
    let moved = 0;
    track.scrollBy = (() => { moved += 1; }) as typeof track.scrollBy;
    const next = arrows()[1]!;
    next.focus();
    Object.defineProperty(track, "scrollLeft", { configurable: true, get: () => 900 });
    act(() => track.dispatchEvent(new Event("scroll", { bubbles: true })));
    expect(next.disabled).toBe(false);
    expect(document.activeElement).toBe(next);
    act(() => next.click());
    expect(moved).toBe(0);
  });
});

describe("나에게 온 감사 카드 가로 넘김 — 같은 넘김", () => {
  it("(실패경로) 끝에서 꺼진 버튼도 초점을 잃지 않고, 누르면 넘어가지 않는다", () => {
    widths = { client: 600, scroll: 1500 };
    const cards = [1, 2, 3].map((n) => ({ creatorName: "하루", phrase: "thanks" as const, line: null, repliedOn: `2026-12-0${n}` }));
    act(() => root.render(<MyReplyCards cards={cards} creatorName="하루" photoUrl={null} faceTone="sky" />));
    const prev = host.querySelector<HTMLButtonElement>('button[aria-label="이전 감사 카드"]')!;
    const track = host.querySelector<HTMLUListElement>("#my-replies-track")!;
    let moved = 0;
    track.scrollBy = (() => { moved += 1; }) as typeof track.scrollBy;
    prev.focus();
    expect(prev.disabled).toBe(false);
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(prev);
    act(() => prev.click());
    expect(moved).toBe(0);
  });
});
