import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { FAN_APP_MENU } from "../model/app-menu";
import { AppSidebar } from "./app-sidebar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 2026-12-09 사용자 「메뉴바를 사이드바랑 디자인 맞춰라. 기존디자인으로」 — PC 는 로고·접기가 사이드바 맨 위(상단 바가 아니다).
// 상단 바가 사이드바 폭을 따라 움직이는 것은 CSS(.app-bar left = --sb-cur)라 브라우저로 쟀다(review.md).
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  document.documentElement.removeAttribute("data-collapsed");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<AppSidebar role="fan" menu={FAN_APP_MENU} current="/" nickname="별빛" counts={{}} follows={{ status: "ok", fixed: 0, items: [] }} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("로그인 뒤 사이드바 맨 위 — 로고 · 접기", () => {
  it("로고·접기 버튼은 사이드바 맨 위 칸에 있고, 상단 바의 ☰·로고는 서랍용(768 이하)으로만 표시된다", () => {
    const top = host.querySelector("#app-sidebar > .sb-top")!;
    expect(top).not.toBeNull();
    expect(top.querySelector('a.logo[href="/"]')).not.toBeNull();
    expect(top.querySelector('button[aria-label="사이드바 접기"]')).not.toBeNull();
    expect(host.querySelector(".app-bar .ab-menu")).not.toBeNull();
    expect(host.querySelector(".app-bar .ab-logo")).not.toBeNull();
  });

  it("접기를 누르면 접힘(html data-collapsed)·초점은 펼치기 버튼, 펼치기를 누르면 다시 펼침·초점은 접기 버튼", () => {
    // 상단 바 ☰ 도 PC 에서는 같은 이름이라(CSS 로 숨김) 사이드바 맨 위 칸 안에서 고른다
    const fold = host.querySelector<HTMLButtonElement>('.sb-top button[aria-label="사이드바 접기"]')!;
    const mark = host.querySelector<HTMLButtonElement>('.sb-top button[aria-label="사이드바 펼치기"]')!;
    // 키보드로 쓰는 사람처럼 버튼에 초점을 둔 채 누른다
    fold.focus();
    act(() => fold.click());
    expect(document.documentElement.getAttribute("data-collapsed")).toBe("1");
    expect(document.activeElement).toBe(mark);
    expect(mark.getAttribute("aria-expanded")).toBe("false");
    act(() => mark.click());
    expect(document.documentElement.hasAttribute("data-collapsed")).toBe(false);
    expect(document.activeElement).toBe(fold);
  });

  it("상단 바는 로그인 전 바 배치 — 검색칸 바로 뒤에 안내 메뉴, 오른쪽 끝에 계정", () => {
    const bar = document.querySelector(".app-bar")!;
    const order = [...bar.children].map((el) => el.classList[el.classList.length - 1]);
    expect(order.slice(-3)).toEqual(["ab-search", "ab-info", "ab-right"]);
  });

  it("`[` 키로 접고 펴도 초점이 사이드바 맨 위 버튼에 남는다(숨는 버튼에 두지 않는다)", () => {
    const fold = host.querySelector<HTMLButtonElement>(".sb-top .sb-fold")!;
    const mark = host.querySelector<HTMLButtonElement>(".sb-top .sb-mark")!;
    fold.focus();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "[" })); });
    expect(document.documentElement.getAttribute("data-collapsed")).toBe("1");
    expect(document.activeElement).toBe(mark);
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "[" })); });
    expect(document.documentElement.hasAttribute("data-collapsed")).toBe(false);
    expect(document.activeElement).toBe(fold);
  });
});
