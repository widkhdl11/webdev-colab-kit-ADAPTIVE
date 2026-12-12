import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/creator";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, FOLLOW_ZONE_VISIBLE, type FanZone, type FanZoneItem } from "../model/follow-zone";
import { COPY_ANNOUNCE_GAP_MS, FanZoneSection } from "./fan-zone";
import { forgetStableOrders } from "./follow-zone";

/** 결과 줄은 비운 뒤 틈을 두고 채운다 — 그 틈만큼 기다린다 */
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, COPY_ANNOUNCE_GAP_MS + 20)); });
const status = () => host.querySelector("[role=status]");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 크리에이터 사이드바 「나를 팔로우한 팬」 구역(스펙 sidebar-follow-autocomplete INV-FF2 · FF3 · FF4 · FF5 · FF6, creator-fan-profile INV-CP6, UX 명세 signed-in-shell 2단계 상태표).

const DEFAULT_FACE = "/img/default-face/cat-silhouette.webp";
const fans = (n: number, photo: (i: number) => string | null = () => null): FanZoneItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: `팬${i}`, photoUrl: photo(i) }));

let host: HTMLDivElement;
let root: Root;
let navigated = 0;
let viewer: string | undefined = "creator-1";
function render(zone: FanZone, pageHref: string | null = "/haru", current?: string) {
  act(() => root.render(<FanZoneSection fans={zone} pageHref={pageHref} current={current} onNavigate={() => (navigated += 1)} viewerId={viewer} />));
}
/** 브라우저 저장소 셋(localStorage · sessionStorage · 쿠키)에 구역 사람이 남지 않았는지 — 닫힘 키("1")만 허용 */
function expectNothingStored(names: string[]) {
  const dump = [
    ...Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k)}`),
    ...Object.keys(sessionStorage).map((k) => `${k}=${sessionStorage.getItem(k)}`),
    document.cookie,
  ].join("\n");
  for (const n of names) expect(dump).not.toContain(n);
  expect(Object.keys(sessionStorage)).toEqual([]);
  expect(document.cookie).toBe("");
}

/** 「전체 보기」 줄 — 팔로워 전체 목록 링크 */
const allLink = () => [...host.querySelectorAll(".fz a")].find((a) => a.textContent === "전체 보기") ?? null;
const rowNames = () => [...host.querySelectorAll(".fz-row .sb-label")].map((e) => e.textContent);
const click = (el: Element | null) => act(() => (el as HTMLElement).click());

/** 새로 고침 없이 다른 화면으로 옮긴 것처럼 — 사이드바를 내렸다가 새로 올린다(모듈 메모리는 남는다) */
function remount() {
  act(() => root.unmount());
  root = createRoot(host);
}

beforeEach(() => {
  forgetStableOrders();
  viewer = "creator-1";
  sessionStorage.clear();
  pathname = "/creator";
  navigated = 0;
  localStorage.clear();
  document.documentElement.removeAttribute(FOLLOW_ZONE_CLOSED_ATTR);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("INV-FF2 · FF5: 줄 = 사진(없으면 기본 그림) + 닉네임, 누를 수 없다", () => {
  it("INV-FF2 (S20): 사진 주소가 있으면 그 사진, 없으면(시행 전 포함) 사이트 기본 그림 — 줄 글자는 닉네임뿐(첫 글자 동그라미 없음)", () => {
    render({ status: "ok", items: fans(3, (i) => (i === 0 ? "https://x/p.webp" : null)) });
    const imgs = [...host.querySelectorAll(".fz-row img")].map((i) => i.getAttribute("src"));
    expect(imgs).toEqual(["https://x/p.webp", DEFAULT_FACE, DEFAULT_FACE]);
    expect([...host.querySelectorAll(".fz-row")].map((r) => r.textContent)).toEqual(["팬0", "팬1", "팬2"]);
  });

  it("INV-FF5 · CP6 (S8): 팬 줄은 그 팬의 프로필 화면 링크(/creator/fans/{팬 id}) — 누르면 서랍을 닫는 처리를 부른다", () => {
    render({ status: "ok", items: fans(3) });
    const rows = [...host.querySelectorAll(".fz-row")];
    expect(rows.map((r) => r.tagName)).toEqual(["A", "A", "A"]);
    expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/creator/fans/f0", "/creator/fans/f1", "/creator/fans/f2"]);
    click(rows[1]!);
    expect(navigated).toBe(1);
  });

  it("INV-FF5 · CP6: 지금 보고 있는 팬의 줄에 현재 위치 표시, 목록 화면이면 「전체 보기」에", () => {
    render({ status: "ok", items: fans(3) }, "/haru", "/creator/fans/f2");
    expect([...host.querySelectorAll(".fz-row")].map((r) => r.getAttribute("aria-current"))).toEqual([null, null, "page"]);
    expect(allLink()?.getAttribute("aria-current")).toBeNull();
    render({ status: "ok", items: fans(3) }, "/haru", "/creator/fans");
    expect(allLink()?.getAttribute("aria-current")).toBe("page");
  });

  it("INV-FF5 · CP6: 구역 제목은 팔로워 전체 목록 링크", () => {
    render({ status: "ok", items: fans(3) });
    const title = host.querySelector(".fz-t")!;
    expect(title.textContent).toBe("나를 팔로우한 팬");
    expect(title.tagName).toBe("A");
    expect(title.getAttribute("href")).toBe("/creator/fans");
  });
});

describe("INV-CP6: 「전체 보기」는 팔로워 수와 관계없이 늘 보인다", () => {
  it("INV-CP6 (S8): 3명 · 0명(복사 줄 아래) · 0명이고 공개 페이지 없음 — 모두 구역 끝에 「전체 보기」 하나, /creator/fans 로", () => {
    for (const [zone, pageHref] of [
      [{ status: "ok", items: fans(3) }, "/haru"],
      [{ status: "ok", items: [] }, "/haru"],
      [{ status: "ok", items: [] }, null],
    ] as const) {
      render(zone as FanZone, pageHref);
      const links = [...host.querySelectorAll(".fz a")].filter((a) => a.textContent === "전체 보기");
      expect(links, JSON.stringify(zone)).toHaveLength(1);
      expect(links[0]!.getAttribute("href")).toBe("/creator/fans");
      expect(host.querySelector(".fz > ul:last-child > li:last-child a")).toBe(links[0]); // 구역 끝
      expect(links[0]!.closest(".fz-list")).toBeNull(); // 목록(닫으면 숨는 칸) 밖
    }
  });

  it("INV-CP6: 「전체 보기」를 누르면 서랍을 닫는 처리를 부른다, 접힘 64 말풍선 글자도 「전체 보기」", () => {
    render({ status: "ok", items: fans(2) });
    expect(allLink()?.getAttribute("data-tip")).toBe("전체 보기");
    click(allLink());
    expect(navigated).toBe(1);
  });

  it("INV-CP6 · FF5: 꺾쇠로 구역을 닫아도 「전체 보기」는 보인다 — 숨는 것은 팬 줄 목록뿐(실제 사이드바 CSS 로 잰다)", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(join(process.cwd(), "src/widgets/site-header/ui/site-header.css"), "utf8");
    document.head.appendChild(style);
    host.className = "sb-nav";
    try {
      render({ status: "ok", items: fans(3) });
      click(host.querySelector(".fz-tog"));
      expect(document.documentElement.getAttribute(FOLLOW_ZONE_CLOSED_ATTR)).toBe("1");
      // 대조: 같은 CSS 로 목록은 실제로 숨는다 — 이것이 통과해야 아래 「보인다」가 CSS 를 읽은 결과다
      expect(getComputedStyle(host.querySelector(".fz-list")!).display).toBe("none");
      const all = allLink()!;
      for (let el: Element | null = all; el && el !== host; el = el.parentElement) expect(getComputedStyle(el).display, el.className).not.toBe("none");
    } finally {
      style.remove();
      host.className = "";
    }
  });
});

describe("INV-FF4: 앞 5명 + 더보기(최대 10명), 0명이면 「내 팬꾹 링크 복사」", () => {
  it("INV-FF4 (S23): 7명이면 앞 FOLLOW_ZONE_VISIBLE 명과 「더보기」, 누르면 7명 + 「접기」", () => {
    render({ status: "ok", items: fans(7) });
    expect(rowNames()).toEqual(fans(FOLLOW_ZONE_VISIBLE).map((f) => f.name));
    const more = host.querySelector(".fz-more")!;
    expect(more.textContent).toBe("더보기");
    click(more);
    expect(rowNames()).toEqual(fans(7).map((f) => f.name));
    expect(more.textContent).toBe("접기");
  });

  it("INV-FF4 (실패경로): 서버가 상한보다 많이 보내도 펼친 줄은 FOLLOW_ZONE_MAX 명까지 — 나머지는 「전체 보기」로(INV-CP6)", () => {
    render({ status: "ok", items: fans(FOLLOW_ZONE_MAX + 2) });
    click(host.querySelector(".fz-more"));
    expect(rowNames()).toEqual(fans(FOLLOW_ZONE_MAX).map((f) => f.name));
    expect(allLink()).not.toBeNull();
  });

  it("INV-FF4 (S23): 0명이면 「내 팬꾹 링크 복사」 한 줄 — 누르면 내 팬꾹 주소를 복사하고 그 자리에 결과", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render({ status: "ok", items: [] });
    const btn = host.querySelector(".fz-list button")!;
    expect(btn.textContent).toBe("내 팬꾹 링크 복사");
    expect(host.querySelectorAll(".fz-row")).toHaveLength(0);
    // 알림 칸은 누르기 전부터 문서에 있다(낭독기가 미리 알아야 읽는다)
    expect(status()?.textContent).toBe("");
    await act(async () => (btn as HTMLElement).click());
    await settle();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/haru`);
    expect(status()?.textContent).toBe("링크를 복사했습니다.");
  });

  it("두 번째 눌러도 결과 줄을 비웠다가 다시 채운다 — 같은 문구라도 낭독기가 다시 읽는다", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn(() => Promise.resolve()) } });
    render({ status: "ok", items: [] });
    const btn = host.querySelector(".fz-list button") as HTMLElement;
    await act(async () => btn.click());
    await settle();
    expect(status()?.textContent).toBe("링크를 복사했습니다.");
    await act(async () => btn.click());
    expect(status()?.textContent).toBe("");
    await settle();
    expect(status()?.textContent).toBe("링크를 복사했습니다.");
  });

  it("INV-FF4 (실패경로): 복사가 막힌 브라우저면 실패를 알린다", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    render({ status: "ok", items: [] });
    await act(async () => (host.querySelector(".fz-list button") as HTMLElement).click());
    await settle();
    expect(status()?.textContent).toBe("링크를 복사하지 못했습니다.");
  });

  it("INV-FF4 · CP6: 0명이고 공개 페이지가 없으면 복사 줄 없이 「전체 보기」 한 줄 — 읽기 실패 모양(제목 줄만)과 다르다", () => {
    render({ status: "ok", items: [] }, null);
    expect(host.querySelector(".fz")).not.toBeNull();
    expect(host.textContent).not.toContain("링크 복사");
    expect([...host.querySelectorAll(".fz ul:not(.fz-fail) li")].map((li) => li.textContent)).toEqual(["전체 보기"]);
  });
});

describe("INV-FF6: 읽기 실패 · 닫힘", () => {
  it("INV-FF6 (S25, 실패경로): 읽기 실패면 제목 줄(목록 링크)만 — 0명 모양(복사 줄)으로 바꾸지 않는다. 접힘 64 에서만 보이는 「전체 보기」 줄이 목록으로 가는 길", () => {
    render({ status: "error" });
    expect(host.querySelector(".fz-t")?.textContent).toBe("나를 팔로우한 팬");
    expect(host.querySelector(".fz-t")?.getAttribute("href")).toBe("/creator/fans");
    expect(host.querySelectorAll(".fz-row")).toHaveLength(0);
    expect(host.textContent).not.toContain("링크 복사");
    expect(host.querySelector(".fz-tog")).toBeNull();
    const fail = host.querySelector("ul.fz-fail a");
    expect(fail?.getAttribute("href")).toBe("/creator/fans");
    expect(fail?.getAttribute("data-tip")).toBe("전체 보기");
  });

  it("INV-FF6: 꺾쇠로 닫으면 저장소에 키 하나 「1」만 — 닉네임·사진은 남기지 않는다", () => {
    render({ status: "ok", items: fans(3, () => "https://x/p.webp") });
    const tog = host.querySelector(".fz-tog")!;
    expect(tog.getAttribute("aria-expanded")).toBe("true");
    click(tog);
    expect(tog.getAttribute("aria-expanded")).toBe("false");
    expect(document.documentElement.getAttribute(FOLLOW_ZONE_CLOSED_ATTR)).toBe("1");
    expect(Object.keys(localStorage)).toEqual([FOLLOW_ZONE_CLOSED_KEY]);
    expect(localStorage.getItem(FOLLOW_ZONE_CLOSED_KEY)).toBe("1");
  });
});

describe("INV-FF3 (개정 2026-12-12, S22): 새로 불러오기 전까지 직전 순서를 지킨다", () => {
  it("INV-FF3: 같은 사람이 다른 순서로 다시 오면 직전 순서 — 다른 화면으로 옮겨 사이드바가 새로 그려져도", () => {
    const a = fans(4);
    render({ status: "ok", items: a });
    render({ status: "ok", items: [a[2]!, a[0]!, a[3]!, a[1]!] });
    expect(rowNames()).toEqual(["팬0", "팬1", "팬2", "팬3"]);
    remount();
    pathname = "/creator/fans/f3";
    render({ status: "ok", items: [a[2]!, a[0]!, a[3]!, a[1]!] });
    expect(rowNames()).toEqual(["팬0", "팬1", "팬2", "팬3"]);
  });

  it("INV-FF3 (실패경로): 사람이 바뀌면 받은 새 순서, 페이지를 새로 불러오면(기억 없음) 받은 새 순서", () => {
    const a = fans(5);
    render({ status: "ok", items: a.slice(0, 4) });
    pathname = "/creator/requests";
    render({ status: "ok", items: [a[4]!, a[2]!, a[0]!, a[3]!] });
    expect(rowNames()).toEqual(["팬4", "팬2", "팬0", "팬3"]);
    remount();
    forgetStableOrders();
    render({ status: "ok", items: [a[3]!, a[0]!, a[2]!, a[4]!] });
    expect(rowNames()).toEqual(["팬3", "팬0", "팬2", "팬4"]);
  });

  it("INV-FF6: 직전에 그린 구역은 브라우저 저장소(localStorage · sessionStorage · 쿠키)에 남지 않는다(닉네임·id·사진 모두)", () => {
    const a = fans(12, (i) => `https://x/p${i}.webp`);
    render({ status: "ok", items: a.slice(0, FOLLOW_ZONE_MAX) });
    render({ status: "ok", items: a.slice(2) });
    click(host.querySelector(".fz-tog"));
    expectNothingStored([...a.map((x) => x.name), ...a.map((x) => x.id), "p0.webp"]);
  });

  it("INV-FF3 (S22, 카드 d3): 팔로워가 상한을 넘어 서버가 다른 팬을 골라 와도 — 팬 줄을 눌러 옮긴 뒤 그 팬이 구역에 남는다", () => {
    const a = fans(2 * FOLLOW_ZONE_MAX);
    render({ status: "ok", items: a.slice(0, FOLLOW_ZONE_MAX) });
    click(host.querySelectorAll(".fz-row")[4]!);
    remount();
    pathname = "/creator/fans/f4";
    render({ status: "ok", items: a.slice(FOLLOW_ZONE_MAX) }, "/haru", "/creator/fans/f4");
    expect(rowNames()).toEqual(["팬0", "팬1", "팬2", "팬3", "팬4"]);
    expect(host.querySelector(".fz-row[aria-current=page]")?.textContent).toBe("팬4");
  });

  it("INV-FZ1 · FZ6 (실패경로): 다른 계정으로 로그인하면 앞 사람이 그린 구역을 쓰지 않고 서버 값", () => {
    const a = fans(2 * FOLLOW_ZONE_MAX);
    render({ status: "ok", items: a.slice(0, FOLLOW_ZONE_MAX) });
    remount();
    viewer = "creator-2";
    render({ status: "ok", items: a.slice(FOLLOW_ZONE_MAX) });
    expect(rowNames()).toEqual(a.slice(FOLLOW_ZONE_MAX, FOLLOW_ZONE_MAX + FOLLOW_ZONE_VISIBLE).map((x) => x.name));
  });

  it("INV-FF6 (실패경로): 읽기 실패는 직전 값이 있어도 읽기 실패 모양(제목 줄만)", () => {
    render({ status: "ok", items: fans(4) });
    render({ status: "error" });
    expect(rowNames()).toEqual([]);
    expect(host.querySelector("ul.fz-fail")).not.toBeNull();
  });
});
