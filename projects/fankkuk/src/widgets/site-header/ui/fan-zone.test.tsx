import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/creator";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, FOLLOW_ZONE_VISIBLE, type FanZone, type FanZoneItem } from "../model/follow-zone";
import { COPY_ANNOUNCE_GAP_MS, FanZoneSection } from "./fan-zone";

/** 결과 줄은 비운 뒤 틈을 두고 채운다 — 그 틈만큼 기다린다 */
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, COPY_ANNOUNCE_GAP_MS + 20)); });
const status = () => host.querySelector("[role=status]");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 크리에이터 사이드바 「나를 팔로우한 팬」 구역(스펙 sidebar-follow-autocomplete INV-FF2 · FF3 · FF4 · FF5 · FF6, UX 명세 signed-in-shell 2단계 상태표).

const DEFAULT_FACE = "/img/default-face/cat-silhouette.webp";
const fans = (n: number, photo: (i: number) => string | null = () => null): FanZoneItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: `팬${i}`, photoUrl: photo(i) }));

let host: HTMLDivElement;
let root: Root;
function render(zone: FanZone, pageHref: string | null = "/haru") {
  act(() => root.render(<FanZoneSection fans={zone} pageHref={pageHref} />));
}
const rowNames = () => [...host.querySelectorAll(".fz-row .sb-label")].map((e) => e.textContent);
const click = (el: Element | null) => act(() => (el as HTMLElement).click());

beforeEach(() => {
  pathname = "/creator";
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

  it("INV-FF5 (S24, 실패경로): 팬 줄 안에 링크·버튼이 없고 초점이 가지 않는다. 구역 제목도 링크가 아니다", () => {
    render({ status: "ok", items: fans(3) });
    for (const row of host.querySelectorAll(".fz-row")) {
      expect(row.tagName).not.toBe("A");
      expect(row.tagName).not.toBe("BUTTON");
      expect(row.querySelector("a, button, [tabindex]")).toBeNull();
      expect(row.hasAttribute("tabindex")).toBe(false);
    }
    const title = host.querySelector(".fz-t")!;
    expect(title.textContent).toBe("나를 팔로우한 팬");
    expect(title.closest("a")).toBeNull();
    expect(host.querySelector(".fz-head a")).toBeNull();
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

  it("INV-FF4 (실패경로): 서버가 상한보다 많이 보내도 펼친 줄은 FOLLOW_ZONE_MAX 명까지 — 「전체 보기」 줄은 없다", () => {
    render({ status: "ok", items: fans(FOLLOW_ZONE_MAX + 2) });
    click(host.querySelector(".fz-more"));
    expect(rowNames()).toEqual(fans(FOLLOW_ZONE_MAX).map((f) => f.name));
    expect(host.textContent).not.toContain("전체 보기");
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

  it("INV-FF4 (실패경로): 공개 페이지가 없으면 0명이어도 복사 줄이 없다(복사할 주소가 없다)", () => {
    render({ status: "ok", items: [] }, null);
    expect(host.querySelector(".fz-list button")).toBeNull();
    expect(host.querySelector(".fz-t")?.textContent).toBe("나를 팔로우한 팬");
  });
});

describe("INV-FF6: 읽기 실패 · 닫힘", () => {
  it("INV-FF6 (S25, 실패경로): 읽기 실패면 제목 줄만 — 0명 모양(복사 줄)으로 바꾸지 않는다", () => {
    render({ status: "error" });
    expect(host.querySelector(".fz-t")?.textContent).toBe("나를 팔로우한 팬");
    expect(host.querySelectorAll(".fz-row")).toHaveLength(0);
    expect(host.textContent).not.toContain("링크 복사");
    expect(host.querySelector(".fz-tog")).toBeNull();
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

describe("INV-FF3: 같은 화면 안에서는 직전 순서를 지킨다", () => {
  it("INV-FF3: 같은 경로에서 같은 사람이 다른 순서로 다시 오면 직전 순서, 경로가 바뀌면 받은 순서", () => {
    const a = fans(4);
    render({ status: "ok", items: a });
    render({ status: "ok", items: [a[2]!, a[0]!, a[3]!, a[1]!] });
    expect(rowNames()).toEqual(["팬0", "팬1", "팬2", "팬3"]);
    pathname = "/creator/requests";
    render({ status: "ok", items: [a[2]!, a[0]!, a[3]!, a[1]!] });
    expect(rowNames()).toEqual(["팬2", "팬0", "팬3", "팬1"]);
  });
});
