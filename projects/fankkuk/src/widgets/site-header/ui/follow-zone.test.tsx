import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { FOLLOWING_HREF } from "../model/app-menu";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, FOLLOW_ZONE_VISIBLE, type FollowZone, type FollowZoneItem } from "../model/follow-zone";
import { FollowZoneSection } from "./follow-zone";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 사이드바 「팔로우한 크리에이터」 구역(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7·FZ8, UX 명세 signed-in-shell 상태표).

const people = (n: number): FollowZoneItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `크리에이터${i}`, href: `/c${i}`, photoUrl: null, faceTone: "var(--face-1)" }));

let host: HTMLDivElement;
let root: Root;
function render(follows: FollowZone, current?: string) {
  act(() => root.render(<FollowZoneSection follows={follows} current={current} onNavigate={() => {}} />));
}
const rowNames = () => [...host.querySelectorAll(".fz-row .sb-label")].map((e) => e.textContent);
const click = (el: Element | null) => act(() => (el as HTMLElement).click());

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute(FOLLOW_ZONE_CLOSED_ATTR);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("INV-FZ3: 앞 5명 + 그 자리 더보기/접기", () => {
  it("INV-FZ3 (S9): 7명이면 앞 FOLLOW_ZONE_VISIBLE 명과 「더보기」, 누르면 7명 다 + 「접기」, 다시 누르면 5명", () => {
    render({ status: "ok", items: people(7) });
    expect(FOLLOW_ZONE_VISIBLE).toBe(5);
    expect(rowNames()).toEqual(people(5).map((p) => p.name));
    const more = host.querySelector(".fz-more")!;
    expect([more.textContent, more.getAttribute("aria-expanded")]).toEqual(["더보기", "false"]);
    click(more);
    expect(rowNames()).toEqual(people(7).map((p) => p.name));
    expect([more.textContent, more.getAttribute("aria-expanded")]).toEqual(["접기", "true"]);
    click(more);
    expect(rowNames()).toHaveLength(5);
  });

  it("INV-FZ3 (실패경로): 정확히 5명이면 「더보기」가 없다", () => {
    render({ status: "ok", items: people(FOLLOW_ZONE_VISIBLE) });
    expect(rowNames()).toHaveLength(5);
    expect(host.querySelector(".fz-more")).toBeNull();
  });

  it("INV-FZ8 ②: 받은 순서 그대로 그린다 — 화면이 다시 정렬하지 않는다", () => {
    const items = [...people(3)].reverse();
    render({ status: "ok", items });
    expect(rowNames()).toEqual(items.map((p) => p.name));
  });

  it("줄은 크리에이터 페이지로 가는 링크, 제목은 목록 화면(/me/following) 링크 — 그 화면에서는 제목이 켜진다", () => {
    render({ status: "ok", items: people(1) }, FOLLOWING_HREF);
    expect(host.querySelector(".fz-row")!.getAttribute("href")).toBe("/c0");
    const title = host.querySelector(".fz-t")!;
    expect([title.getAttribute("href"), title.getAttribute("aria-current")]).toEqual([FOLLOWING_HREF, "page"]);
  });
});

describe("0명 · 읽기 실패", () => {
  it("(S10) 0명이면 「크리에이터 찾기」 한 줄(/creators)", () => {
    render({ status: "ok", items: [] });
    const links = [...host.querySelectorAll(".fz-list a")];
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["크리에이터 찾기", "/creators"]]);
  });

  it("INV-FZ7 (실패경로): 읽기 실패면 제목 줄만 — 목록·꺾쇠·「크리에이터 찾기」 줄이 없다(0명과 다르다)", () => {
    render({ status: "error" });
    expect(host.querySelector(".fz-t")).not.toBeNull();
    expect(host.querySelector(".fz-list")).toBeNull();
    expect(host.querySelector(".fz-tog")).toBeNull();
    expect(host.textContent).not.toContain("크리에이터 찾기");
  });
});

describe("INV-FZ4: 구역 닫힘은 브라우저에 「1」 하나만 기억한다", () => {
  it("INV-FZ4 (S12): 꺾쇠를 누르면 닫히고 저장소 키에 \"1\", html 에 닫힘 표시 — 다시 누르면 키를 지운다", () => {
    render({ status: "ok", items: people(2) });
    const tog = host.querySelector(".fz-tog")!;
    expect(tog.getAttribute("aria-expanded")).toBe("true");
    click(tog);
    expect(tog.getAttribute("aria-expanded")).toBe("false");
    expect(localStorage.getItem(FOLLOW_ZONE_CLOSED_KEY)).toBe("1");
    expect(document.documentElement.getAttribute(FOLLOW_ZONE_CLOSED_ATTR)).toBe("1");
    // 저장소에는 이 키 하나뿐 — 누구를 팔로우하는지는 남지 않는다
    expect(Object.keys(localStorage)).toEqual([FOLLOW_ZONE_CLOSED_KEY]);
    click(tog);
    expect(localStorage.getItem(FOLLOW_ZONE_CLOSED_KEY)).toBeNull();
    expect(document.documentElement.hasAttribute(FOLLOW_ZONE_CLOSED_ATTR)).toBe(false);
  });

  it("INV-FZ4 (S12): 그리기 전 스크립트가 닫힘 표시를 달아 두었으면 처음부터 닫힌 상태로 시작한다", () => {
    document.documentElement.setAttribute(FOLLOW_ZONE_CLOSED_ATTR, "1");
    render({ status: "ok", items: people(2) });
    expect(host.querySelector(".fz-tog")!.getAttribute("aria-expanded")).toBe("false");
  });
});
