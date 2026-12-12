import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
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
  pathname = "/";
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
    render({ status: "ok", fixed: 0, items: people(7) });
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

  it("INV-FZ3 (실패경로): 서버가 상한보다 많이 보내도 펼친 줄은 FOLLOW_ZONE_MAX 명까지 — 「전체 보기」 줄은 없고 전원은 제목 링크(목록 화면)로", () => {
    render({ status: "ok", fixed: 0, items: people(FOLLOW_ZONE_MAX + 2) });
    click(host.querySelector(".fz-more"));
    expect(rowNames()).toEqual(people(FOLLOW_ZONE_MAX).map((p) => p.name));
    expect(host.querySelectorAll(".fz-list a")).toHaveLength(FOLLOW_ZONE_MAX);
    expect(host.querySelector(".fz-t")?.getAttribute("href")).toBe(FOLLOWING_HREF);
  });

  it("INV-FZ3 (실패경로): 정확히 5명이면 「더보기」가 없다", () => {
    render({ status: "ok", fixed: 0, items: people(FOLLOW_ZONE_VISIBLE) });
    expect(rowNames()).toHaveLength(5);
    expect(host.querySelector(".fz-more")).toBeNull();
  });

  it("INV-FZ8 ②: 받은 순서 그대로 그린다 — 화면이 다시 정렬하지 않는다", () => {
    const items = [...people(3)].reverse();
    render({ status: "ok", fixed: 0, items });
    expect(rowNames()).toEqual(items.map((p) => p.name));
  });

  it("줄은 크리에이터 페이지로 가는 링크, 제목은 목록 화면(/me/following) 링크 — 그 화면에서는 제목이 켜진다", () => {
    render({ status: "ok", fixed: 0, items: people(1) }, FOLLOWING_HREF);
    expect(host.querySelector(".fz-row")!.getAttribute("href")).toBe("/c0");
    const title = host.querySelector(".fz-t")!;
    expect([title.getAttribute("href"), title.getAttribute("aria-current")]).toEqual([FOLLOWING_HREF, "page"]);
  });
});

describe("0명 · 읽기 실패", () => {
  it("(S10) 0명이면 「크리에이터 찾기」 한 줄(/creators)", () => {
    render({ status: "ok", fixed: 0, items: [] });
    const links = [...host.querySelectorAll(".fz-list a")];
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["크리에이터 찾기", "/creators"]]);
  });

  it("INV-FZ7 (실패경로): 읽기 실패면 제목 줄만 — 크리에이터 줄·꺾쇠·「크리에이터 찾기」 줄이 없다(0명과 다르다)", () => {
    render({ status: "error" });
    expect(host.querySelector(".fz-t")).not.toBeNull();
    expect(host.querySelector(".fz-row")).toBeNull();
    expect(host.querySelector(".fz-tog")).toBeNull();
    expect(host.querySelector("#sb-follows")).toBeNull();
    expect(host.textContent).not.toContain("크리에이터 찾기");
  });

  it("INV-FZ7: 읽기 실패면 접힘(64)용 하트 하나가 목록 화면으로 간다 — 접힘에서는 제목 글자가 숨어 빈자리가 되지 않게(CSS 가 접힘에서만 보인다)", () => {
    render({ status: "error" });
    const links = [...host.querySelectorAll(".fz-fail a")];
    expect(links.map((a) => [a.getAttribute("href"), a.getAttribute("data-tip")])).toEqual([[FOLLOWING_HREF, "팔로우한 크리에이터"]]);
  });

  it("INV-FZ4: 꺾쇠 그림은 하나(위쪽)이고 닫힘 방향은 CSS 가 html 닫힘 표시로 뒤집는다 — 첫 그림부터 맞게", () => {
    document.documentElement.setAttribute(FOLLOW_ZONE_CLOSED_ATTR, "1");
    render({ status: "ok", fixed: 0, items: people(2) });
    const svg = host.querySelector(".fz-tog svg")!.outerHTML;
    click(host.querySelector(".fz-tog"));
    expect(host.querySelector(".fz-tog svg")!.outerHTML).toBe(svg);
  });
});

describe("INV-FZ4: 구역 닫힘은 브라우저에 「1」 하나만 기억한다", () => {
  it("INV-FZ4 (S12): 꺾쇠를 누르면 닫히고 저장소 키에 \"1\", html 에 닫힘 표시 — 다시 누르면 키를 지운다", () => {
    render({ status: "ok", fixed: 0, items: people(2) });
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
    render({ status: "ok", fixed: 0, items: people(2) });
    expect(host.querySelector(".fz-tog")!.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("INV-FZ8 ②: 같은 화면에서 다시 그려도 순서가 그대로", () => {
  // 서버는 그릴 때마다 아래쪽을 섞어 보낸다 — router.refresh()(팔로우·선물 취소 버튼 등) 뒤에도 새로 섞인 값이 온다
  const p = people(7);
  const zone = (order: number[], fixed = 2): FollowZone => ({ status: "ok", fixed, items: order.map((i) => p[i]!) });
  const shownAll = () => {
    const more = host.querySelector(".fz-more");
    if (more && more.getAttribute("aria-expanded") === "false") click(more);
    return rowNames();
  };

  it("INV-FZ8 ② (실패경로): 같은 경로에서 아래쪽이 다르게 섞인 값을 받아도 직전에 그린 순서를 지킨다", () => {
    render(zone([0, 1, 2, 3, 4, 5, 6]));
    const first = shownAll();
    render(zone([0, 1, 6, 5, 4, 3, 2]));
    expect(shownAll()).toEqual(first);
  });

  it("INV-FZ8 ②: 경로가 바뀌면 받은 새 순서로 그린다(페이지 이동마다 섞기)", () => {
    render(zone([0, 1, 2, 3, 4, 5, 6]));
    pathname = "/gifts";
    render(zone([0, 1, 6, 5, 4, 3, 2]));
    expect(shownAll()).toEqual([0, 1, 6, 5, 4, 3, 2].map((i) => p[i]!.name));
  });

  it("INV-FZ8 ②: 위 고정 칸(선물한 사람)은 같은 경로에서도 늘 서버 순서 — 선물 취소로 바뀌면 바로 반영", () => {
    render(zone([0, 1, 2, 3, 4, 5, 6]));
    render(zone([1, 0, 2, 3, 4, 5, 6]));
    expect(shownAll().slice(0, 2)).toEqual([p[1]!.name, p[0]!.name]);
  });

  it("INV-FZ8 ② (실패경로): 같은 경로라도 사람이 바뀌면(팔로우 끊기·더하기) 받은 새 순서로 그린다", () => {
    render(zone([0, 1, 2, 3, 4, 5, 6]));
    render(zone([0, 1, 6, 5, 4, 3]));
    expect(shownAll()).toEqual([0, 1, 6, 5, 4, 3].map((i) => p[i]!.name));
  });
});
