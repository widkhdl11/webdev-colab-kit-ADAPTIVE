import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { HeaderMemoryProvider } from "../model/header-memory";
import { SiteHeader } from "./site-header";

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
});

describe("메인(`/`)의 로그인 변형 상단 바 — 입구는 「내 홈」 하나(home.md 결정 4)", () => {
  function render(member?: { homeHref: string; viewerId: string }) {
    act(() =>
      root.render(
        <HeaderMemoryProvider>
          <SiteHeader role="guest" current="/" member={member} />
        </HeaderMemoryProvider>,
      ),
    );
  }

  it("상단 바와 펼친 메뉴 모두 「내 홈」 하나 — 로그인·회원가입이 없다", () => {
    render({ homeHref: "/home", viewerId: "A" });
    expect([...host.querySelectorAll(".header-actions .auth a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["내 홈", "/home"]]);
    expect([...host.querySelectorAll(".mobile-menu .btn-row a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["내 홈", "/home"]]);
    expect(host.querySelector('a[href="/login"], a[href="/signup"]')).toBeNull();
    // 주요 메뉴는 로그인 전과 같다 — 사이드바가 아니다
    expect(host.querySelector('nav[aria-label="주요 메뉴"]')).not.toBeNull();
  });

  it("session-login INV-L20: 로그인 변형 상단 바를 열면 다른 계정의 임시 저장을 지우고 내 것은 둔다", () => {
    const now = Date.now();
    localStorage.setItem("fk-draft:B:notice", JSON.stringify({ savedAt: now, values: {} }));
    localStorage.setItem("fk-draft:A:notice", JSON.stringify({ savedAt: now, values: {} }));
    render({ homeHref: "/creator", viewerId: "A" });
    expect(localStorage.getItem("fk-draft:B:notice")).toBeNull();
    expect(localStorage.getItem("fk-draft:A:notice")).not.toBeNull();
    localStorage.clear();
  });

  it("INV-L20 (실패경로): 손님 상단 바(로그인 안 함)는 남의 임시 저장을 계정으로 가르지 않는다", () => {
    const now = Date.now();
    localStorage.setItem("fk-draft:B:notice", JSON.stringify({ savedAt: now, values: {} }));
    render();
    expect(localStorage.getItem("fk-draft:B:notice")).not.toBeNull();
    localStorage.clear();
  });
});
