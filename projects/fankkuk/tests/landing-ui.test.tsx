// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { FollowButton } from "@/features/creator-follow/ui/follow-button";
import { CreatorsSlot } from "@/widgets/home/ui/creator-tabs";
import { CreatorCardRow } from "@/widgets/home/ui/front-slots";
import { LandingPage } from "@/widgets/home/ui/landing-page";

// 「신규 크리에이터」 카드의 팔로우 버튼(2026-12-08)이 라우터를 쓴다 — 화면 구조만 보는 시험이라 빈 라우터로 둔다
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));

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

  it("공지 구역 제목은 「팬꾹 소식 & 공지사항」 — 왼쪽 큰 칸은 고정한 공지 중 가장 최근 것, 오른쪽은 그 밖의 최근 공지 줄, 꼬리표는 모두 「공지」(2026-12-09 참고 그림), 「전체 보기」는 공지 목록으로", () => {
    const notices = [
      { id: "n1", title: "연말 배송 안내", date: "2026-12-01", pinned: false },
      { id: "n2", title: "팬꾹 서비스 시작 안내", date: "2026-10-01", pinned: true },
      { id: "n3", title: "요금 안내", date: "2026-09-30", pinned: false },
    ];
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={notices} banner={<div data-banner="">배너</div>} />));
    const notice = host.querySelector('[aria-labelledby="notice-title"]')!;
    expect(notice.querySelector("#notice-title")!.textContent).toBe("팬꾹 소식 & 공지사항");
    const links = [...notice.querySelectorAll('a[href="/notices"]:not(.more-link)')];
    // 첫 링크(왼쪽 큰 칸) = 고정 공지 — 더 최근의 고정 안 한 공지보다 앞
    expect(links[0]!.textContent).toBe("공지팬꾹 서비스 시작 안내10.01");
    expect([...notice.querySelectorAll("li a")].map((a) => [...a.children].map((c) => c.textContent))).toEqual([
      ["공지", "연말 배송 안내", "12.01"],
      ["공지", "요금 안내", "09.30"],
    ]);
    expect(notice.querySelector('a.more-link[href="/notices"]')?.textContent).toBe("전체 보기");
    expect(notice.querySelector("[data-single]")).toBeNull();
  });

  it("공지가 하나뿐이면 큰 칸 하나(구역 폭 전체 — 오른쪽 목록 없음), 0건이면 빈 줄", () => {
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={[{ id: "n1", title: "하나", date: "2026-12-01", pinned: false }]} />));
    const notice = host.querySelector('[aria-labelledby="notice-title"]')!;
    expect(notice.querySelector("[data-single]")).not.toBeNull();
    expect(notice.querySelector("ul")).toBeNull();
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} />));
    expect(host.querySelector('[aria-labelledby="notice-title"]')!.textContent).toContain("등록된 공지사항이 없습니다.");
  });

  it("칸 순서: 검색 → 첫 화면 → 바로가기 → 배너 → 신규 크리에이터 → 소개 띠 → 요금 → 팬꾹 소식 & 공지사항(맨 끝)", () => {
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

  it("신규 크리에이터 카드마다 「팔로우」 — 로그인 전은 로그인으로, 팔로우 중은 찾기처럼 「선물 보내기」+「팔로우 취소」, 선물을 못 보내는 사람(canSend=false)은 「♥ 팔로우 중」 알약만, 본인 카드·운영자는 없음(design-rules 17-1)", () => {
    draw([creator(1), creator(2)]);
    const btns = () => [...host.querySelectorAll("#newest-row [data-card-btn]")];
    expect(btns().map((b) => b.getAttribute("aria-label"))).toEqual(["크리1 팔로우 — 로그인 필요", "크리2 팔로우 — 로그인 필요"]);
    expect(btns().every((b) => b.getAttribute("href") === "/login")).toBe(true);
    // 로그인한 팬 — 팔로우 중이면 찾기 카드처럼 「선물 보내기」 + 「팔로우 취소」(2026-12-09 사용자)
    act(() => root.render(<></>)); // 버튼은 처음 그릴 때의 팔로우 상태를 기억한다 — 비우고 새로 그린다
    act(() => root.render(<LandingPage prices={prices} newest={[{ ...creator(1), following: true }, creator(2)]} looks={{}} notices={[]} followMode="save" />));
    expect(btns().map((b) => b.getAttribute("aria-label"))).toEqual(["크리1 선물 보내기", "크리1 팔로우 취소", "크리2 팔로우"]);
    expect(host.querySelector('#newest-row a[href^="/gifts/new"]')).not.toBeNull();
    // 선물을 못 보내는 사람(크리에이터끼리 선물이 닫힌 때 — giftSendOpenFor) — 「♥ 팔로우 중」 알약만
    act(() => root.render(<></>));
    act(() => root.render(<LandingPage prices={prices} newest={[{ ...creator(1), following: true }, creator(2)]} looks={{}} notices={[]} followMode="save" canSend={false} />));
    expect(btns().map((b) => b.getAttribute("aria-label"))).toEqual(["크리1 팔로우 중", "크리2 팔로우"]);
    expect(host.querySelector('#newest-row a[href^="/gifts/new"]')).toBeNull();
    // 운영자는 어느 카드에도 없다
    act(() => root.render(<LandingPage prices={prices} newest={[creator(1)]} looks={{}} notices={[]} followMode="hidden" />));
    expect(host.querySelectorAll("#newest-row [data-card-actions]")).toHaveLength(0);
  });

  it("초기 크리에이터 판 카드는 오른쪽 위 팔로우 하나 — 「팔로우」는 빈 하트, 팔로우 중은 「팔로우 중」 하나(선물 보내기 없음 — 2026-12-10 재디자인 1안), 운영자는 없음", () => {
    const early = (cards: ReturnType<typeof creator>[]) => ({ data: { max: 50, taken: cards.length, ids: cards.map((c) => c.id) }, cards, looks: {}, join: null });
    const btns = () => [...host.querySelectorAll("#early-row [data-card-btn]")];
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} early={early([creator(1), creator(2)])} />));
    expect(btns().map((b) => b.getAttribute("aria-label"))).toEqual(["크리1 팔로우 — 로그인 필요", "크리2 팔로우 — 로그인 필요"]);
    expect(btns().every((b) => b.hasAttribute("data-follow-cta") && b.querySelector("svg[data-icon='heart']") !== null)).toBe(true);
    act(() => root.render(<></>));
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} followMode="save" early={early([{ ...creator(1), following: true }, creator(2)])} />));
    expect(btns().map((b) => [b.getAttribute("aria-label"), b.hasAttribute("data-follow-cta")])).toEqual([
      ["크리1 팔로우 중", false],
      ["크리2 팔로우", true],
    ]);
    expect(host.querySelector('#early-row a[href^="/gifts/new"]')).toBeNull();
    act(() => root.render(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} followMode="hidden" early={early([creator(1)])} />));
    expect(host.querySelectorAll("#early-row [data-card-actions]")).toHaveLength(0);
  });
});

describe("메인 로그인 전 — 첫 화면 그림", () => {
  it("로그인 전에는 첫 화면 오른쪽이 그림이고 개인 카드가 없다", () => {
    expect(hero().querySelector('img[src="/images/home/creator-cat.webp"]')).not.toBeNull();
    expect(hero().querySelector('[aria-labelledby="me-title"]')).toBeNull();
  });
});

// 크리에이터 구역 탭(CreatorsSlot) — 탭은 로그인한 홈(MemberHome)에만 뜬다. 메인 첫 화면은 탭 없는 「신규 크리에이터」 하나라 부품을 직접 그려 본다
describe("크리에이터 구역 탭 — 3단계 요소 6(home.md 요소 4·6, 상태 follow-none)", () => {
  const followedCards = [creator(31), creator(32)].map((c) => ({ ...c, following: true }));
  const newestCards = [creator(1), creator(2), creator(3)];
  // 카드 버튼은 로그인한 홈과 같은 팔로우 버튼(초점 시험이 카드 안 버튼을 누른다)
  const action = (c: CreatorCard) => <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode="save" receiverVerified={c.verified} canSend />;
  const drawTabs = (followed: { cards: readonly CreatorCard[]; looks: Record<string, never> } | null, newest: readonly CreatorCard[] = newestCards) =>
    act(() =>
      root.render(
        <CreatorsSlot
          className=""
          more={{ href: "/creators", label: "크리에이터 찾기" }}
          follow={followed && followed.cards.length > 0 ? <CreatorCardRow id="follow-row" label="팔로우한 크리에이터" creators={followed.cards} looks={followed.looks} scroll main action={action} /> : null}
          newest={newest.length > 0 ? <CreatorCardRow id="newest-row" label="신규 크리에이터" creators={newest} looks={{}} scroll main action={action} /> : null}
        />,
      ),
    );
  const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tablist"] [role="tab"]')];
  // 구역은 처음 그릴 때의 모양을 기억한다 — 시험마다 메인을 새로 연 것처럼 앞에서 그려 둔 것을 지우고 시작한다(같은 root 에 다시 그리면 「보는 중에 바뀐 것」이 된다)
  beforeEach(() => {
    act(() => root.unmount());
    root = createRoot(host);
  });
  const panel = (key: string) => host.querySelector<HTMLElement>(`#creators-panel-${key}`)!;

  it("팔로우가 있으면 제목 「크리에이터」 + 탭 팔로우·신규 — 처음은 신규가 골라져 있고 신규 카드만 보인다(2026-12-13 사용자 「기본을 신규 크리에이터로」)", () => {
    drawTabs({ cards: followedCards, looks: {} });
    expect(host.querySelector("#creators-title")!.textContent).toBe("크리에이터");
    expect(host.querySelector("#newest-title")).toBeNull();
    expect(tabs().map((t) => [t.textContent, t.getAttribute("aria-selected"), t.tabIndex])).toEqual([
      ["팔로우", "false", -1],
      ["신규", "true", 0],
    ]);
    expect(panel("follow").hidden).toBe(true);
    expect(panel("newest").hidden).toBe(false);
    expect(panel("follow").querySelectorAll("li")).toHaveLength(2);
    expect(panel("follow").textContent).toContain("크리31");
    expect(panel("newest").querySelectorAll("li")).toHaveLength(3);
    // 탭과 패널이 서로 가리킨다
    expect(tabs()[0]!.getAttribute("aria-controls")).toBe("creators-panel-follow");
    expect(panel("follow").getAttribute("aria-labelledby")).toBe(tabs()[0]!.id);
    // 「크리에이터 찾기」는 그대로
    expect(host.querySelector('[aria-labelledby="creators-title"] a.more-link')!.getAttribute("href")).toBe("/creators");
  });

  it("「팔로우」를 누르면 팔로우 줄로 바뀌고, 좌우 화살표로 옮겨 가면 고른 탭에 초점이 간다", () => {
    drawTabs({ cards: followedCards, looks: {} });
    act(() => tabs()[0]!.click());
    expect(panel("follow").hidden).toBe(false);
    expect(panel("newest").hidden).toBe(true);
    expect(tabs().map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    act(() => {
      tabs()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(tabs().map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true"]);
    expect(document.activeElement).toBe(tabs()[1]);
    expect(panel("newest").hidden).toBe(false);
  });

  it("follow-none: 로그인했어도 팔로우가 0명이면 탭 없이 「신규 크리에이터」 제목만 — 손님(null)도 같다", () => {
    for (const followed of [{ cards: [], looks: {} }, null]) {
      drawTabs(followed);
      expect(host.querySelector('[role="tablist"]')).toBeNull();
      expect(host.querySelector("#newest-title")!.textContent).toBe("신규 크리에이터");
      expect(host.querySelectorAll("#newest-row li")).toHaveLength(3);
    }
  });

  it("신규가 0명이고 팔로우만 있으면 고를 것이 하나라 탭 없이 팔로우 줄만 — 제목은 팬 홈과 같은 「팔로우한 크리에이터」(design-prompt 9-6)", () => {
    drawTabs({ cards: followedCards, looks: {} }, []);
    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(host.querySelector("#follow-title")!.textContent).toBe("팔로우한 크리에이터");
    expect(host.querySelectorAll("#follow-row li")).toHaveLength(2);
    drawTabs(null, []);
    expect(host.querySelector("#follow-title")).toBeNull();
  });

  it("보는 중에 첫 팔로우를 해도(새로고침으로 팔로우 1명이 들어와도) 탭이 새로 생기지 않는다 — 신규 줄이 그대로 남는다(새로 그리지 않아 누른 버튼의 초점이 남는다)", () => {
    drawTabs({ cards: [], looks: {} });
    const row = host.querySelector("#newest-row");
    drawTabs({ cards: followedCards.slice(0, 1), looks: {} });
    expect(host.querySelector("#newest-row")).toBe(row);
    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(host.querySelector("#newest-title")!.textContent).toBe("신규 크리에이터");
    expect(host.querySelectorAll("#newest-row li")).toHaveLength(3);
  });

  it("「팔로우」 탭에서 취소한 카드가 새로고침 뒤 빠지면 초점이 고른 탭으로, 마지막 한 명이면 탭이 걷히고 구역 제목으로 — 페이지 맨 앞으로 가지 않는다", () => {
    drawTabs({ cards: followedCards, looks: {} });
    act(() => tabs()[0]!.click()); // 처음은 신규 탭이라 팔로우 탭을 먼저 연다
    const first = panel("follow").querySelector<HTMLButtonElement>("li button")!;
    act(() => first.focus());
    drawTabs({ cards: followedCards.slice(1), looks: {} });
    expect(document.activeElement).toBe(tabs()[0]);
    const last = panel("follow").querySelector<HTMLButtonElement>("li button")!;
    act(() => last.focus());
    drawTabs({ cards: [], looks: {} });
    expect(document.activeElement).toBe(host.querySelector("#newest-title"));
  });

  it("(실패경로) 초점이 이미 구역 밖 다른 곳에 가 있으면 카드가 빠져도 초점을 가져오지 않는다", () => {
    drawTabs({ cards: followedCards, looks: {} });
    act(() => tabs()[0]!.click());
    act(() => panel("follow").querySelector<HTMLButtonElement>("li button")!.focus());
    const outside = document.createElement("button");
    document.body.append(outside);
    act(() => outside.focus());
    drawTabs({ cards: followedCards.slice(1), looks: {} });
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("탭으로 열었다가 팔로우를 다 취소하면 탭을 거두고 신규 줄만 — 신규 줄은 새로 그리지 않고, 그 줄에서 다시 팔로우하면 보던 「신규」가 골라진 채 탭이 돌아온다", () => {
    drawTabs({ cards: followedCards, looks: {} });
    const row = host.querySelector("#newest-row");
    drawTabs({ cards: [], looks: {} });
    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(host.querySelector("#newest-title")!.textContent).toBe("신규 크리에이터");
    expect(host.querySelector("#newest-row")).toBe(row);
    expect(row!.closest("[hidden]")).toBeNull();
    drawTabs({ cards: followedCards, looks: {} });
    expect(tabs().map((b) => [b.textContent, b.getAttribute("aria-selected")])).toEqual([
      ["팔로우", "false"],
      ["신규", "true"],
    ]);
    expect(host.querySelector("#newest-row")).toBe(row);
    expect(row!.closest("[hidden]")).toBeNull();
  });
});
