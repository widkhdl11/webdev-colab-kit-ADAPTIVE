import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/creator", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { creatorAppMenu, FAN_APP_MENU } from "../model/app-menu";
import { AppSidebar } from "./app-sidebar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 크리에이터 사이드바 CA-3 의 「나를 팔로우한 팬」 구역 자리(스펙 sidebar-follow-autocomplete INV-FZ5 · FF1, UX 명세 signed-in-shell 크리에이터 메뉴 CA-3).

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
