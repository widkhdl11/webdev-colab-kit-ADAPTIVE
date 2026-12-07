// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { LandingPage } from "@/widgets/home/ui/landing-page";

// 메인(`/`) 로그인 전 — 재구성 명세 docs/ux/pages/home.md(2026-12-07). 실제로 그려 DOM 으로 본다.
// 그 전 모양(시안 4, design-rules 34절)에서 그대로인 것: 첫 화면 글·그림, 바로가기 넷, 네 단계 띠의 내용, 요금 세 칸.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const prices = { small: { priceKrw: 5900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 7900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 9900, revgiftPriceKrw: 7400, returnShippingKrw: 6000 } };
const creator = (i: number): CreatorCard => ({
  id: `00000000-0000-4000-b000-0000000000${String(i).padStart(2, "0")}`,
  name: `크리${i}`,
  platform: "치지직",
  tags: [],
  channelTitle: "채널",
  intro: "소개",
  alias: "",
  approvalMinutes: 60,
  faceTone: "var(--face-1)",
  following: false,
  handle: `c${i}`,
  photoPath: null,
  verified: true,
});

let host: HTMLDivElement;
let root: Root;
const draw = (newest: readonly CreatorCard[] = []) =>
  act(() => root.render(<LandingPage prices={prices} newest={newest} looks={{}} notices={[]} banner={<div data-banner="">배너</div>} />));
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  draw();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const searchSection = () => host.querySelector('[aria-labelledby="search-title"]')!;
const hero = () => host.querySelector('[aria-labelledby="hero-title"]')!;

describe("메인 로그인 전 — 재구성(home.md)", () => {
  it("첫 화면: 헤드라인 아래 가치 문장 두 줄(핵심어만 굵게) — 검색 칸과 버튼·링크는 첫 화면 안에 없다(요소 1·1-0)", () => {
    const h1 = host.querySelector("#hero-title")!;
    const value = h1.nextElementSibling!;
    expect(value.tagName).toBe("P");
    expect([...value.children].map((c) => c.textContent)).toEqual(["주소를 몰라도 선물을 보낼 수 있어요.", "승인한 선물만 팬꾹이 검수해 전달해요."]);
    expect([...value.querySelectorAll("strong")].map((st) => st.textContent)).toEqual(["주소를 몰라도", "승인한 선물만"]);
    expect(value.nextElementSibling).toBeNull();
    expect(hero().querySelectorAll("form")).toHaveLength(0);
    expect(hero().querySelectorAll("a")).toHaveLength(0);
  });

  it("검색은 첫 화면 위 「크리에이터 검색」 구역 하나 — 제목은 화면 낭독기에만, 크리에이터 찾기로 q 를 보낸다(요소 2-1, 끝 검색 띠 없음)", () => {
    const forms = [...host.querySelectorAll<HTMLFormElement>('form[role="search"]')];
    expect(forms).toHaveLength(1);
    const form = forms[0]!;
    expect(searchSection().contains(form)).toBe(true);
    expect(searchSection().querySelector("h2")!.textContent).toBe("크리에이터 검색");
    expect(searchSection().querySelector("h2")!.classList.contains("sr-only")).toBe(true);
    expect(form.getAttribute("action")).toBe("/creators");
    const input = form.querySelector("input")!;
    expect(input.name).toBe("q");
    expect(input.placeholder).toBe("크리에이터 이름");
    expect(input.getAttribute("aria-keyshortcuts")).toBe("/");
    expect(form.querySelector(`label[for="${input.id}"]`)?.textContent).toBe("크리에이터 검색");
    const go = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(go.getAttribute("aria-label")).toBe("검색");
    expect(host.querySelector('[aria-labelledby="end-title"]')).toBeNull();
    expect(host.querySelector("#end-q")).toBeNull();
  });

  it("「/」를 누르면 검색 칸으로 — 글자를 쓰는 칸 안이거나 Ctrl 을 같이 누르면 그대로 둔다(요소 2-1)", () => {
    const input = host.querySelector<HTMLInputElement>("#hero-q")!;
    const press = (target: EventTarget, init: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true, ...init });
      act(() => {
        target.dispatchEvent(e);
      });
      return e;
    };
    expect(document.activeElement).not.toBe(input);
    const e = press(document.body);
    expect(document.activeElement).toBe(input);
    expect(e.defaultPrevented).toBe(true);

    input.blur();
    expect(press(document.body, { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(document.activeElement).not.toBe(input);

    const other = document.createElement("textarea");
    document.body.append(other);
    other.focus();
    expect(press(other).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(other);
    other.remove();
  });

  it("「주소 공개 없이 전하는 선물」 — 「선물」 두 글자만 따로 감싸고, 하늘 밑줄 띠 칸은 없다(요소 6, 제목 강조 A)", () => {
    const title = host.querySelector("#how-title")!;
    expect(title.textContent).toBe("주소 공개 없이 전하는 선물");
    const spans = title.querySelectorAll("span");
    expect(spans).toHaveLength(1);
    expect(spans[0]!.textContent).toBe("선물");
    expect(title.lastElementChild).toBe(spans[0]);
  });

  it("소개는 네 단계 흐름 — 번호 01~04 는 낭독기에서 빠지고 순서는 목록이 전한다", () => {
    const how = host.querySelector("#how")!;
    const steps = how.querySelector("ol")!.children; // 첫 목록 = 네 단계(둘째 목록은 진행 단계 칩)
    expect(steps).toHaveLength(4);
    expect([...steps].map((li) => li.querySelector("h3")!.textContent)).toEqual(["선물 등록·결제", "크리에이터 승인", "팬꾹 검수", "크리에이터에게 배송"]);
    const nums = [...steps].map((li) => li.querySelector("h3")!.previousElementSibling!);
    expect(nums.map((n) => n.textContent)).toEqual(["01", "02", "03", "04"]);
    expect(nums.every((n) => n.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(how.querySelectorAll('[aria-labelledby="stages-label"] > li')).toHaveLength(6);
  });

  it("배송 요금 세 칸 옆 카드 — 「크리에이터이신가요?」 가입(/signup) + 「선물을 보내려면」 크리에이터 찾기(요소 7)", () => {
    const price = host.querySelector("#price")!;
    const side = price.querySelector('aside[aria-labelledby="side-title"]')!;
    expect(side).not.toBeNull();
    expect(side.querySelector("#side-title")!.textContent).toBe("주소를 알리지 않고 팬의 선물을 받아 보세요");
    const links = [...side.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["내 팬꾹 만들기", "/signup"],
      ["선물 보낼 크리에이터 찾기", "/creators"],
    ]);
    // 요금 세 칸은 그대로 — 카드와 나란한 줄 안에서 앞자리
    expect(side.previousElementSibling!.querySelectorAll("article")).toHaveLength(3);
  });

  it("공지 구역 제목은 「팬꾹 소식」 — 종류 칩 없이 제목·날짜만, 「전체 보기」는 공지 목록으로(요소 8, 2026-12-07 d1)", () => {
    act(() =>
      root.render(
        <LandingPage prices={prices} newest={[]} looks={{}} notices={[{ id: "n1", title: "연말 배송 안내", date: "2026-12-01" }]} banner={<div data-banner="">배너</div>} />,
      ),
    );
    const notice = host.querySelector('[aria-labelledby="notice-title"]')!;
    expect(notice.querySelector("#notice-title")!.textContent).toBe("팬꾹 소식");
    const row = notice.querySelector("li a")!;
    expect([...row.children].map((c) => c.textContent)).toEqual(["연말 배송 안내", "12.01"]);
    expect(notice.querySelector('a.more-link[href="/notices"]')?.textContent).toBe("전체 보기");
  });

  it("칸 순서: 검색 → 첫 화면 → 바로가기 → 배너 → 신규 크리에이터 → 소개 띠 → 요금 → 팬꾹 소식(맨 끝)", () => {
    draw([creator(1), creator(2)]);
    const order = [
      '[aria-labelledby="search-title"]',
      '[aria-labelledby="hero-title"]',
      'ul[aria-label="바로가기"]',
      "[data-banner]",
      '[aria-labelledby="newest-title"]',
      "#how",
      "#price",
      '[aria-labelledby="notice-title"]',
    ].map((sel) => host.querySelector(sel));
    order.forEach((el) => expect(el).not.toBeNull());
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.querySelector("main")!.lastElementChild!.contains(order.at(-1)!)).toBe(true);
    expect(host.querySelectorAll("h1")).toHaveLength(1);
  });

  it("신규 크리에이터 줄은 「캐러셀」 묶음 — 0명이면 구역째 없다(요소 4)", () => {
    expect(host.querySelector('[aria-labelledby="newest-title"]')).toBeNull();
    draw([creator(1), creator(2), creator(3)]);
    const group = host.querySelector('[aria-labelledby="newest-title"] [role="group"]')!;
    expect(group.getAttribute("aria-roledescription")).toBe("캐러셀");
    expect(group.getAttribute("aria-label")).toBe("신규 크리에이터");
    expect(group.querySelector("#newest-row")!.children).toHaveLength(3);
  });
});
