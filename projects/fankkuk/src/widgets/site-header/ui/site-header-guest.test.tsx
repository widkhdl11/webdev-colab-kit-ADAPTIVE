import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { HeaderMemoryProvider } from "../model/header-memory";
import { SiteHeader, type SiteHeaderProps } from "./site-header";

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

describe("로그인 전 휴대폰 상단 바·메뉴의 로그인·회원가입", () => {
  function render() {
    act(() =>
      root.render(
        <HeaderMemoryProvider>
          <SiteHeader role="guest" />
        </HeaderMemoryProvider>,
      ),
    );
  }

  it("로그인은 상단 바(메뉴 밖)에 하늘 채움 버튼으로 있다", () => {
    render();
    const login = host.querySelector<HTMLAnchorElement>('.header-actions .auth a[href="/login"]');
    expect(login?.textContent).toBe("로그인");
    expect(login?.classList.contains("login-btn")).toBe(true);
  });

  it("펼친 메뉴에도 로그인(하늘 채움)과 회원가입(회색 테두리)이 하나씩 — 두 버튼 모양이 다르다(design-prompt 1-3)", () => {
    render();
    const login = host.querySelectorAll<HTMLAnchorElement>('.mobile-menu a[href="/login"]');
    const signup = host.querySelectorAll<HTMLAnchorElement>('.mobile-menu a[href="/signup"]');
    expect(login).toHaveLength(1);
    expect(signup).toHaveLength(1);
    expect(login[0].className).toBe("btn");
    expect(signup[0].className).toBe("btn btn--line");
  });
  it("로그인 뒤 상단 바와 같은 배치 — ☰ · 로고 · 크리에이터 검색칸 · 안내 메뉴 · 로그인(크리에이터 찾기 글 메뉴는 휴대폰 메뉴에만)", () => {
    render();
    const inner = host.querySelector(".header-inner")!;
    const kids = [...inner.children].map((el) => el.className);
    expect(kids).toEqual(["menu-toggle", "logo", "ab-search", "ab-right header-actions"]);
    expect(inner.querySelector<HTMLFormElement>("form.ab-search")?.getAttribute("action")).toBe("/creators");
    const barLinks = [...inner.querySelectorAll<HTMLAnchorElement>(".ab-info a")].map((a) => a.getAttribute("href"));
    expect(barLinks).toEqual(["/gifts/new", "/notices", "/about", "/support"]);
    expect(host.querySelector('.mobile-menu a[href="/creators"]')?.textContent).toBe("크리에이터 찾기");
  });
});

// 로그인한 사람의 상단 바(2026-12-09 — 손님 바의 「내 홈」 변형을 없애고 `/` 도 팬·크리에이터 상단 바 + 사이드바).
// 그 바를 그리면 다른 계정의 폼 임시 저장을 지운다(session-login INV-L20).
describe("로그인한 팬·크리에이터 상단 바 — 다른 계정의 임시 저장 지우기(session-login INV-L20)", () => {
  beforeEach(() => {
    // 앱 상단 바가 폭(768 이하)을 matchMedia 로 본다 — jsdom 에는 없다
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => localStorage.clear());

  function render(props: SiteHeaderProps) {
    act(() =>
      root.render(
        <HeaderMemoryProvider>
          <SiteHeader {...props} />
        </HeaderMemoryProvider>,
      ),
    );
  }
  const seed = () => {
    const now = Date.now();
    localStorage.setItem("fk-draft:B:notice", JSON.stringify({ savedAt: now, values: {} }));
    localStorage.setItem("fk-draft:A:notice", JSON.stringify({ savedAt: now, values: {} }));
  };

  it("session-login INV-L20: 팬 상단 바를 열면 다른 계정의 임시 저장을 지우고 내 것은 둔다", () => {
    seed();
    render({ role: "fan", current: "/", nickname: "별빛", actionCount: 0, viewerId: "A" });
    expect(localStorage.getItem("fk-draft:B:notice")).toBeNull();
    expect(localStorage.getItem("fk-draft:A:notice")).not.toBeNull();
  });

  it("session-login INV-L20: 크리에이터 상단 바도 같다", () => {
    seed();
    render({ role: "creator", current: "/", nickname: "하루", actionCount: 0, viewerId: "A", myPageHref: null });
    expect(localStorage.getItem("fk-draft:B:notice")).toBeNull();
    expect(localStorage.getItem("fk-draft:A:notice")).not.toBeNull();
  });

  it("INV-L20 (실패경로): 손님 상단 바(로그인 안 함)는 남의 임시 저장을 계정으로 가르지 않는다", () => {
    seed();
    render({ role: "guest", current: "/" });
    expect(localStorage.getItem("fk-draft:B:notice")).not.toBeNull();
  });

});
