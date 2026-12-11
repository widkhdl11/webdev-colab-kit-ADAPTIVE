// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 메인의 「신규 크리에이터」 카드에 팔로우 버튼이 있다(라우터를 쓴다) — 메인을 그리는 시험은 라우터를 흉내 낸다(landing-ui 시험과 같게)
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import {
  EARLY_FACES_MAX,
  earlyBoardCards,
  earlyBoardState,
  earlyFaces,
  earlySeatsLeft,
  slidePages,
  foldCell,
  foldColumns,
  type EarlyBoardData,
} from "@/widgets/home/model/early-board";
import { EarlyCreatorBoard } from "@/widgets/home/ui/early-creator-board";
import { LandingPage } from "@/widgets/home/ui/landing-page";

// 메인 초기 크리에이터 판(home.md 요소 5 「안 A + 펼치기」, 상태 early-empty·early-open·early-full · revgift-box INV-GB24).
// 한도는 서버 값을 받는다 — 시험은 아무 한도(MAX)를 넣고 경계를 그 값에서 센다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const MAX = 50;
const creator = (i: number, extra: Partial<CreatorCard> = {}): CreatorCard => ({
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
  ...extra,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => creator(i + 1));
const data = (taken: number, cards: readonly CreatorCard[]): EarlyBoardData => ({ max: MAX, taken, ids: cards.map((c) => c.id) });

describe("초기 판 계산 (home.md 요소 5 · INV-GB24)", () => {
  it("INV-GB24 S24c: 상태는 찬 자리 0 → empty, 한도 − 1 → open, 한도 → full (넘어도 full)", () => {
    expect(earlyBoardState({ max: MAX, taken: 0 })).toBe("empty");
    expect(earlyBoardState({ max: MAX, taken: 1 })).toBe("open");
    expect(earlyBoardState({ max: MAX, taken: MAX - 1 })).toBe("open");
    expect(earlyBoardState({ max: MAX, taken: MAX })).toBe("full");
    expect(earlyBoardState({ max: MAX, taken: MAX + 1 })).toBe("full");
  });

  it("INV-GB24 S24c: 남은 자리 = 한도 − 찬 자리 수(0 · 한도−1 · 한도 → 한도 · 1 · 0), 음수가 되지 않는다", () => {
    expect(earlySeatsLeft({ max: MAX, taken: 0 })).toBe(MAX);
    expect(earlySeatsLeft({ max: MAX, taken: MAX - 1 })).toBe(1);
    expect(earlySeatsLeft({ max: MAX, taken: MAX })).toBe(0);
    expect(earlySeatsLeft({ max: MAX, taken: MAX + 3 })).toBe(0);
  });

  it("INV-GB24: 카드는 판이 준 순서대로, 카드 목록에 없는 ID 는 건너뛴다", () => {
    const [a, b, c] = many(3) as [CreatorCard, CreatorCard, CreatorCard];
    expect(earlyBoardCards([c.id, a.id, "00000000-0000-4000-b000-000000000099", b.id], [a, b, c]).map((x) => x.name)).toEqual(["크리3", "크리1", "크리2"]);
    expect(earlyBoardCards([], [a, b])).toEqual([]);
  });

  it("얼굴 묶음: 앞 6명 + 「+(찬 자리 − 보인 얼굴)」, 보일 얼굴이 없으면 묶음 없음", () => {
    const f = earlyFaces(many(9), 12);
    expect(f.shown).toHaveLength(EARLY_FACES_MAX);
    expect(f.more).toBe(12 - EARLY_FACES_MAX);
    expect(earlyFaces(many(2), 2)).toEqual({ shown: many(2), more: 0 });
    expect(earlyFaces(many(2), 5).more).toBe(3); // 숨은 세 명은 숫자로만
    expect(earlyFaces([], 4)).toEqual({ shown: [], more: 0 });
  });

  it("넘김 쪽 수: 한 화면 장수 = (보이는 폭 + 간격) ÷ (카드 + 간격), 전체 쪽 = 장수로 나눈 올림, 끝까지 넘기면 마지막 쪽", () => {
    const base = { count: 10, cardWidth: 300, gap: 24, viewWidth: 948, scrollWidth: 10 * 324 - 24 };
    expect(slidePages({ ...base, scrollLeft: 0 })).toEqual({ cur: 1, tot: 4, step: 3 * 324 });
    expect(slidePages({ ...base, scrollLeft: 3 * 324 }).cur).toBe(2);
    expect(slidePages({ ...base, scrollLeft: base.scrollWidth - base.viewWidth }).cur).toBe(4); // 끝 — 마지막 쪽
    expect(slidePages({ ...base, count: 3, scrollWidth: 948, scrollLeft: 0 })).toEqual({ cur: 1, tot: 1, step: 3 * 324 }); // 한 화면에 다 들어감
    expect(slidePages({ ...base, cardWidth: 0, scrollLeft: 0 })).toEqual({ cur: 1, tot: 1, step: 0 }); // 잴 수 없으면 한 쪽
    expect(slidePages({ ...base, count: 0, scrollLeft: 0 }).tot).toBe(1);
  });
});

let host: HTMLDivElement;
let root: Root;
const board = (d: EarlyBoardData, cards: readonly CreatorCard[], join: string | null = "/signup") =>
  act(() => root.render(<EarlyCreatorBoard data={d} cards={cards} looks={{}} join={join} />));
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const q = (sel: string) => host.querySelector(sel);
const items = () => [...host.querySelectorAll("#early-row > li")];
const cardItems = () => items().filter((li) => !li.hasAttribute("data-empty"));

describe("초기 판 화면 — 상태 셋 (home.md 상태표)", () => {
  it("early-open: 칩·제목·설명(한도) → 얼굴 6 + 「+n」 · 「n / 한도명 참여」 · 남은 자리 → 가입 버튼, 카드마다 「초기 크리에이터」 + 끝에 남은 자리 칸", () => {
    const cards = many(9);
    board(data(12, cards), cards);
    const section = q('section[aria-labelledby="early-title"]')!;
    expect(section.getAttribute("data-early")).toBe("open");
    expect(q("#early-title")!.textContent).toBe("초기 크리에이터");
    const head = q("#early-title")!.parentElement!;
    expect(head.firstElementChild!.textContent).toBe("오픈 이벤트");
    expect(q("#early-title")!.nextElementSibling!.textContent).toBe(`팬꾹과 처음부터 함께하는 크리에이터 ${MAX}명입니다.`);
    const faces = head.querySelector('[aria-hidden="true"]')!;
    expect(faces.querySelectorAll("span")).toHaveLength(EARLY_FACES_MAX);
    expect(faces.querySelector("b")!.textContent).toBe(`+${12 - EARLY_FACES_MAX}`);
    const num = faces.nextElementSibling!;
    expect(num.textContent).toBe(`12/ ${MAX}명 참여`);
    expect(num.nextElementSibling!.textContent).toBe(`남은 자리 ${MAX - 12}`);
    const join = head.querySelector("a.btn")!;
    expect(join.textContent).toBe("내 팬꾹 만들기");
    expect(join.getAttribute("href")).toBe("/signup");
    expect(cardItems()).toHaveLength(9);
    for (const li of cardItems()) expect(li.querySelector("[data-early-chip]")!.textContent).toBe("초기 크리에이터");
    const slot = items().at(-1)!;
    expect(slot.hasAttribute("data-empty")).toBe(true);
    expect(slot.textContent).toBe(`남은 자리 ${MAX - 12}다음 초기 크리에이터를 기다리고 있어요`);
    expect(slot.querySelector("a, button")).toBeNull(); // 남은 자리 칸에는 버튼이 없다(머리 버튼과 같은 일)
  });

  it("early-empty: 얼굴 없음 · 「0 / 한도명 참여」 · 남은 자리 한도 · 가입 버튼, 줄에는 남은 자리 칸 하나", () => {
    board(data(0, []), []);
    expect(q("section")!.getAttribute("data-early")).toBe("empty");
    expect(q("section [aria-hidden='true'] span")).toBeNull();
    expect(q("#early-title")!.parentElement!.querySelector("p b")!.textContent).toBe("0");
    expect(host.textContent).toContain(`남은 자리 ${MAX}`);
    expect(q("#early-title")!.parentElement!.querySelector("a.btn")).not.toBeNull();
    expect(items()).toHaveLength(1);
    expect(items()[0]!.hasAttribute("data-empty")).toBe(true);
  });

  it("early-full: 「한도 / 한도명 참여」만 — 남은 자리 알약·가입 버튼·남은 자리 칸 없음", () => {
    const cards = many(MAX);
    board(data(MAX, cards), cards);
    expect(q("section")!.getAttribute("data-early")).toBe("full");
    const head = q("#early-title")!.parentElement!;
    expect(head.textContent).toContain(`${MAX}/ ${MAX}명 참여`);
    expect(head.textContent).not.toContain("남은 자리");
    expect(head.querySelector("a")).toBeNull();
    expect(items()).toHaveLength(MAX);
    expect(host.querySelector("[data-empty]")).toBeNull();
  });

  it("INV-GB24 S24: 찾기에서 숨은 크리에이터는 카드·얼굴에 없고 참여 수에만 센다", () => {
    const shown = many(1);
    board({ max: MAX, taken: 3, ids: shown.map((c) => c.id) }, shown);
    expect(cardItems()).toHaveLength(1);
    expect(q("section [aria-hidden='true'] b")!.textContent).toBe("+2");
    expect(q("#early-title")!.parentElement!.querySelector("p b")!.textContent).toBe("3");
    expect(host.textContent).toContain(`남은 자리 ${MAX - 3}`);
  });

  it("크리에이터에게는(join 없음) 가입 버튼을 그리지 않는다", () => {
    board(data(2, many(2)), many(2), null);
    expect(q("#early-title")!.parentElement!.querySelector("a")).toBeNull();
  });

  it("줄 이름은 「초기 크리에이터」 — 「캐러셀」 묶음 표시는 달지 않는다(넘김 단추·쪽 수가 줄을 가리킨다)", () => {
    board(data(2, many(2)), many(2));
    expect(host.querySelector("[aria-roledescription]")).toBeNull();
    expect(q("#early-row")!.getAttribute("aria-label")).toBe("초기 크리에이터");
  });
});

describe("초기 판 넘기기·펼치기 (2026-12-10 슬라이드)", () => {
  // 줄 폭을 흉내 낸다 — 보이는 폭 948, 카드 300, 간격 24 → 한 화면 3장
  const fakeLayout = (count: number) => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.id === "early-row" ? 948 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.id === "early-row" ? count * 324 - 24 : 0;
    });
    vi.spyOn(window, "getComputedStyle").mockImplementation(() => ({ columnGap: "24px" }) as CSSStyleDeclaration);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const w = this.parentElement?.id === "early-row" ? 300 : 0;
      return { width: w, height: 0, top: 0, left: 0, right: w, bottom: 0, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    Element.prototype.scrollBy ??= function () {} as typeof Element.prototype.scrollBy;
    Element.prototype.scrollTo ??= function () {} as typeof Element.prototype.scrollTo;
  };
  const prev = () => q('[aria-label="이전 초기 크리에이터"]') as HTMLButtonElement | null;
  const next = () => q('[aria-label="다음 초기 크리에이터"]') as HTMLButtonElement | null;
  const fold = () => q("button[aria-expanded]") as HTMLButtonElement | null;

  it("한 화면을 넘으면 이전·쪽 수·다음 + 「펼치기」 — 첫 쪽은 이전을 누를 수 없고, 다음은 한 화면(3장)씩 옮긴다", () => {
    const cards = many(7);
    fakeLayout(8); // 카드 7 + 남은 자리 칸
    const by = vi.spyOn(Element.prototype, "scrollBy").mockImplementation(() => {});
    board(data(7, cards), cards);
    expect(q("[data-early-nav] [aria-live]")!.textContent).toBe("1 / 3");
    expect(prev()!.getAttribute("aria-disabled")).toBe("true");
    expect(next()!.getAttribute("aria-disabled")).toBe("false");
    expect(next()!.getAttribute("aria-controls")).toBe("early-row");
    act(() => prev()!.click());
    expect(by).not.toHaveBeenCalled(); // 첫 쪽에서 이전은 아무 일도 없다
    act(() => next()!.click());
    expect(by).toHaveBeenCalledWith({ left: 3 * 324, behavior: "smooth" });
    expect(fold()!.textContent).toBe("펼치기");
    expect(fold()!.getAttribute("aria-controls")).toBe("early-row");
  });

  it("펼치면 「접기」 · 한 쪽 4줄 격자(data-all) · 넘김 단추는 남고 맨 앞으로, 다시 누르면 줄로 돌아온다", () => {
    const cards = many(7);
    fakeLayout(8);
    const to = vi.spyOn(Element.prototype, "scrollTo").mockImplementation(() => {});
    board(data(7, cards), cards);
    act(() => fold()!.click());
    expect(fold()!.textContent).toBe("접기");
    expect(fold()!.getAttribute("aria-expanded")).toBe("true");
    expect(q("#early-row")!.hasAttribute("data-all")).toBe(true);
    // 칸 8개 · 한 줄 2칸 × 4줄 = 한 쪽 → 넘길 쪽이 없어 단추가 없다. 자리는 왼쪽→오른쪽, 위→아래
    expect(q("[data-early-nav]")).toBeNull();
    const cells = Array.from(q("#early-row")!.children).map((li) => `${(li as HTMLElement).style.gridRow}/${(li as HTMLElement).style.gridColumn}`);
    expect(cells).toEqual(["1/1", "1/2", "2/1", "2/2", "3/1", "3/2", "4/1", "4/2"]);
    expect(to).toHaveBeenCalledWith({ left: 0, top: 0, behavior: "auto" });
    act(() => fold()!.click());
    expect(fold()!.textContent).toBe("펼치기");
    expect(q("#early-row")!.hasAttribute("data-all")).toBe(false);
    expect(q("[data-early-nav]")).not.toBeNull();
    expect((q("#early-row")!.children[0] as HTMLElement).style.gridRow).toBe("");
  });

  it("펼친 격자가 한 쪽(2칸 × 4줄)을 넘으면 같은 단추로 쪽을 넘긴다", () => {
    const cards = many(20);
    fakeLayout(21);
    board(data(20, cards), cards);
    act(() => fold()!.click());
    // 칸 21개 → 8개씩 3쪽. 아홉째 칸은 둘째 쪽 첫 자리(1줄 3칸)
    expect(q("[data-early-nav] [aria-live]")!.textContent).toBe("1 / 3");
    const ninth = q("#early-row")!.children[8] as HTMLElement;
    expect(`${ninth.style.gridRow}/${ninth.style.gridColumn}`).toBe("1/3");
    expect(foldCell(8, 1)).toEqual({ row: 1, col: 3 }); // 한 줄 1칸(휴대폰) — 4장이 한 쪽
    expect(foldColumns(50, 2)).toBe(14); // 50장 · 2칸 → 7쪽
    expect(foldColumns(50, 1)).toBe(13); // 50장 · 1칸 → 13쪽
  });

  it("한 화면에 다 들어가면 넘김 단추·펼치기가 없다", () => {
    const cards = many(2);
    fakeLayout(3); // 카드 2 + 남은 자리 칸 = 3장
    board(data(2, cards), cards);
    expect(q("[data-early-nav]")).toBeNull();
    expect(fold()).toBeNull();
  });
});

describe("메인에서 판의 자리", () => {
  const prices = { small: { priceKrw: 5900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 7900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 9900, revgiftPriceKrw: 7400, returnShippingKrw: 6000 } };
  const landing = (early: Parameters<typeof LandingPage>[0]["early"]) =>
    act(() => root.render(<LandingPage prices={prices} newest={many(2)} looks={{}} notices={[]} early={early} />));

  it("크리에이터 줄 바로 다음, 「주소 공개 없이 전하는 선물」 띠 바로 앞 — 판 없음(null)이면 구역째 없다", () => {
    const cards = many(3);
    landing({ data: data(3, cards), cards, looks: {}, join: "/signup" });
    const early = q('section[aria-labelledby="early-title"]')!;
    const wrap = early.parentElement!;
    expect(wrap.previousElementSibling!.querySelector("#newest-title")).not.toBeNull();
    expect(wrap.nextElementSibling!.id).toBe("how");
    expect(early.querySelector("a.btn")!.getAttribute("href")).toBe("/signup");
    // 로그인한 사람(라우트가 join null 을 넘긴다) — 판은 그대로, 「내 팬꾹 만들기」만 없다
    landing({ data: data(3, cards), cards, looks: {}, join: null });
    expect(q('section[aria-labelledby="early-title"]')).not.toBeNull();
    expect(q('section[aria-labelledby="early-title"] a.btn:not([data-card-btn])')).toBeNull(); // 카드의 로그인 「팔로우」 링크(data-card-btn)는 빼고 「내 팬꾹 만들기」만
    landing(null);
    expect(q("#early-title")).toBeNull();
  });
});

describe("초기 판 카드 면 — 배경 사진 (2026-12-11 사용자 「배경사진 적용이 안됐다」)", () => {
  it("배경 사진을 올린 크리에이터는 카드 면이 그 사진, 안 올린 크리에이터는 파스텔 면 그대로", () => {
    const cards = many(2);
    const looks = {
      [cards[0].id]: { photoUrl: null, backgroundUrl: "https://example.test/bg-0.webp", symbolUrl: null, fanName: null },
    };
    act(() => root.render(<EarlyCreatorBoard data={data(2, cards)} cards={cards} looks={looks} join="/signup" />));
    const [withBg, noBg] = cardItems();
    expect(withBg.hasAttribute("data-photo")).toBe(true);
    expect(withBg.querySelector("img[alt='']")?.getAttribute("src")).toBe("https://example.test/bg-0.webp");
    expect(noBg.hasAttribute("data-photo")).toBe(false);
    expect(noBg.querySelector("img[width='1200']")).toBeNull();
  });
});
