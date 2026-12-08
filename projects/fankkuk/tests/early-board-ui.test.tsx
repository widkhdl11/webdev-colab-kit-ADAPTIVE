// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 메인의 「신규 크리에이터」 카드에 팔로우 버튼이 있다(라우터를 쓴다) — 메인을 그리는 시험은 라우터를 흉내 낸다(landing-ui 시험과 같게)
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import {
  EARLY_FACES_MAX,
  FOLD_PEEK,
  earlyBoardCards,
  earlyBoardState,
  earlyFaces,
  earlySeatsLeft,
  foldMetrics,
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

  it("펼치기 높이: 한 줄이면 fits, 둘째 줄이 있으면 둘째 줄 위 + 56 · 두 줄 반(화면 80% 이하, 접힘 + 120 이상)", () => {
    expect(foldMetrics([], 800)).toEqual({ fits: true });
    expect(foldMetrics([8, 8, 9], 800)).toEqual({ fits: true }); // 1px 어긋남은 같은 줄
    expect(foldMetrics([8, 8, 8, 308, 308], 2000)).toEqual({ fits: false, secondIndex: 3, shut: 308 + FOLD_PEEK, open: 8 + 300 * 2.4 });
    expect(foldMetrics([8, 8, 8, 308], 700)).toEqual({ fits: false, secondIndex: 3, shut: 308 + FOLD_PEEK, open: 560 }); // 700 × 0.8
    expect(foldMetrics([8, 108], 200)).toEqual({ fits: false, secondIndex: 1, shut: 108 + FOLD_PEEK, open: 108 + FOLD_PEEK + 120 });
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
    for (const li of cardItems()) expect(li.firstElementChild!.textContent).toBe("초기 크리에이터");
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

  it("넘기는 줄이 아니다 — 「캐러셀」 표시 없음, 줄 이름은 「초기 크리에이터」", () => {
    board(data(2, many(2)), many(2));
    expect(host.querySelector("[aria-roledescription]")).toBeNull();
    expect(q("#early-row")!.getAttribute("aria-label")).toBe("초기 크리에이터");
  });
});

describe("초기 판 펼치기·접기 (home.md 요소 5)", () => {
  // 카드 위치를 흉내 낸다 — 한 줄에 PER 장, 줄 높이 300, 줄 안쪽 여백 8
  const PER = 3;
  const fakeLayout = () => {
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      if (this.tagName !== "LI" || !this.parentElement) return 0;
      const i = [...this.parentElement.children].indexOf(this);
      return 8 + Math.floor(i / PER) * 300;
    });
    Element.prototype.scrollTo ??= function () {} as typeof Element.prototype.scrollTo;
  };
  const btn = () => q("section > button") as HTMLButtonElement | null;
  const inertFlags = () => items().map((li) => li.hasAttribute("inert"));

  it("둘째 줄이 있으면 「펼치기」(aria-expanded·aria-controls) · 접힘은 둘째 줄 위 + 56 · 둘째 줄부터 탭 키가 들어가지 않는다", () => {
    fakeLayout();
    const cards = many(7);
    board(data(7, cards), cards); // 카드 7 + 남은 자리 칸 = 8칸, 세 줄
    const b = btn()!;
    expect(b.textContent).toBe("펼치기");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.getAttribute("aria-controls")).toBe("early-row");
    expect(b.className).toContain("btn--line");
    const row = q("#early-row") as HTMLElement;
    expect(row.style.maxHeight).toBe(`${308 + FOLD_PEEK}px`);
    expect(row.getAttribute("data-fold")).toBe("shut");
    expect(inertFlags()).toEqual([false, false, false, true, true, true, true, true]);
  });

  it("펼치면 「접기」 · 두 줄 반(화면 80% 이하) · 모든 카드에 탭 키가 들어간다 → 다시 접으면 맨 위로 돌아가고 둘째 줄부터 다시 막힌다", () => {
    fakeLayout();
    const scrollTo = vi.spyOn(Element.prototype, "scrollTo").mockImplementation(() => {});
    const cards = many(7);
    board(data(7, cards), cards);
    act(() => btn()!.click());
    expect(btn()!.textContent).toBe("접기");
    expect(btn()!.getAttribute("aria-expanded")).toBe("true");
    const row = q("#early-row") as HTMLElement;
    expect(row.getAttribute("data-fold")).toBe("open");
    expect(row.style.maxHeight).toBe(`${Math.max(Math.min(8 + 300 * 2.4, Math.round(window.innerHeight * 0.8)), 308 + FOLD_PEEK + 120)}px`);
    expect(inertFlags().every((f) => !f)).toBe(true);
    act(() => btn()!.click());
    expect(btn()!.textContent).toBe("펼치기");
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    expect(inertFlags()).toEqual([false, false, false, true, true, true, true, true]);
  });

  it("접어서 단추가 화면 위로 사라질 자리면 판 머리로 돌아오고, 화면 안에 남으면 그대로 둔다", () => {
    fakeLayout();
    vi.spyOn(Element.prototype, "scrollTo").mockImplementation(() => {});
    Element.prototype.scrollIntoView ??= function () {} as typeof Element.prototype.scrollIntoView;
    const into = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    const cards = many(7);
    board(data(7, cards), cards);
    act(() => btn()!.click()); // 펼침
    // 펼친 줄 높이 700 → 접힘 364 로 336 줄어든다
    const rect = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} }) as DOMRect;
    vi.spyOn(q("#early-row") as HTMLElement, "getBoundingClientRect").mockReturnValue(rect(-500, 700));
    const b = btn()!;
    vi.spyOn(b, "getBoundingClientRect").mockReturnValue(rect(300, 44)); // 300 − 336 < 0
    act(() => b.click());
    expect(into).toHaveBeenCalledTimes(1);
    expect(into.mock.contexts[0]).toBe(q('section[aria-labelledby="early-title"]'));
    act(() => btn()!.click()); // 다시 펼침
    vi.spyOn(btn()!, "getBoundingClientRect").mockReturnValue(rect(400, 44)); // 400 − 336 > 0
    act(() => btn()!.click());
    expect(into).toHaveBeenCalledTimes(1);
  });

  it("한 줄에 다 들어가면 단추·흐림·막힌 카드가 없다", () => {
    fakeLayout();
    const cards = many(2);
    board(data(2, cards), cards); // 카드 2 + 남은 자리 칸 = 한 줄
    expect(btn()).toBeNull();
    const row = q("#early-row") as HTMLElement;
    expect(row.hasAttribute("data-fold")).toBe(false);
    expect(row.style.maxHeight).toBe("");
    expect(inertFlags().some((f) => f)).toBe(false);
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
