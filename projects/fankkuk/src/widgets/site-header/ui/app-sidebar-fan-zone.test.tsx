import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/creator", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { creatorAppMenu, FAN_APP_MENU } from "../model/app-menu";
import { AppSidebar } from "./app-sidebar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 크리에이터 사이드바 CA-3 의 「나를 팔로우한 팬」 구역 자리(스펙 sidebar-follow-autocomplete INV-FZ5 · FF1 · creator-fan-profile INV-CP6, UX 명세 signed-in-shell 크리에이터 메뉴 CA-3).

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("INV-CP6: 크리에이터 팔로워 0명 · 공개 페이지 없음", () => {
  it("INV-CP6 (S8): 구역은 구분선 다음에 그대로 있고 「전체 보기」 줄이 팔로워 전체 목록으로 간다 — 구분선이 둘 붙지 않는다", () => {
    act(() =>
      root.render(<AppSidebar role="creator" menu={creatorAppMenu(null)} current="/creator" nickname="하루" counts={{}} fans={{ status: "ok", items: [] }} pageHref={null} />),
    );
    const zone = host.querySelector(".sb-nav > .fz")!;
    expect(zone).not.toBeNull();
    expect(zone.previousElementSibling?.tagName).toBe("HR");
    const all = [...zone.querySelectorAll("a")].find((a) => a.textContent === "전체 보기");
    expect(all?.getAttribute("href")).toBe("/creator/fans");
    expect(host.querySelectorAll(".sb-nav hr.sb-hr + hr.sb-hr, .sb-nav > hr.sb-hr + hr.sb-hr")).toHaveLength(0);
  });
});

describe("INV-FZ3: 팬 팔로우 0명", () => {
  it("(S12) 팔로우 0명이면 「팔로우한 크리에이터」 구역과 그 앞 구분선이 없고, 「크리에이터 찾기」는 큰 메뉴 줄 하나뿐", () => {
    act(() => root.render(<AppSidebar role="fan" menu={FAN_APP_MENU} current="/" nickname="별빛" counts={{}} follows={{ status: "ok", fixed: 0, items: [] }} />));
    expect(host.querySelector(".fz")).toBeNull();
    expect(host.querySelectorAll('#app-sidebar a[href="/creators"]')).toHaveLength(1);
    const navs = [...host.querySelectorAll("#app-sidebar .sb-nav:not(.sb-foot)")];
    // 메뉴 칸의 마지막이 구분선으로 끝나지 않는다(구역과 함께 접힘)
    expect(navs.at(-1)?.lastElementChild?.tagName).not.toBe("HR");
  });

  it("팔로우 1명이면 구역이 구분선 다음에 그려진다", () => {
    const follows = { status: "ok" as const, fixed: 0, items: [{ id: "c1", name: "하루", href: "/haru", photoUrl: null, faceTone: "var(--face-1)" }] };
    act(() => root.render(<AppSidebar role="fan" menu={FAN_APP_MENU} current="/" nickname="별빛" counts={{}} follows={follows} />));
    const zone = host.querySelector(".sb-nav > .fz")!;
    expect(zone).not.toBeNull();
    expect(zone.previousElementSibling?.tagName).toBe("HR");
  });
});

describe("INV-FZ5 · FF1: 구역 자리", () => {
  it("INV-FZ5 (CA-3): 크리에이터 사이드바에서 구역은 큰 메뉴 바로 아래 구분선 다음, 그다음 구분선 뒤에 나머지 묶음", () => {
    const fans = { status: "ok" as const, items: [{ id: "f1", name: "팬1", photoUrl: null }] };
    act(() =>
      root.render(<AppSidebar role="creator" menu={creatorAppMenu("/haru")} current="/creator" nickname="하루" counts={{}} fans={fans} pageHref="/haru" />),
    );
    const zone = host.querySelector(".sb-nav > .fz")!;
    expect(zone).not.toBeNull();
    expect(zone.querySelector(".fz-t")?.textContent).toBe("나를 팔로우한 팬");
    const before = zone.previousElementSibling!;
    expect(before.tagName).toBe("HR");
    expect(before.previousElementSibling?.className).toBe("sb-big");
    // 구역 다음 묶음은 자기 구분선으로 시작한다
    expect(zone.nextElementSibling?.firstElementChild?.tagName).toBe("HR");
  });

  it("INV-FF1 (실패경로): 팬 사이드바에는 「나를 팔로우한 팬」 구역이 없다", () => {
    act(() => root.render(<AppSidebar role="fan" menu={FAN_APP_MENU} current="/" nickname="별빛" counts={{}} follows={{ status: "ok", fixed: 0, items: [] }} />));
    expect(host.textContent).not.toContain("나를 팔로우한 팬");
  });
});
