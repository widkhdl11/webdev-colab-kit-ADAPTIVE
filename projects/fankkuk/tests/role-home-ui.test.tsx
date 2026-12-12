import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import { creatorTodoList, fanTodoList, HOME_TODO_ROWS, type HomeList, type HomeRow } from "@/widgets/home/model/member-home";
import { LandingPage } from "@/widgets/home/ui/landing-page";
import type { MemberStat } from "@/widgets/home/ui/member-card";
import { MemberHome } from "@/widgets/home/ui/member-home";

// 홈 — 로그인 전 첫 화면(LandingPage)과 로그인한 팬·크리에이터의 홈(`/` 의 MemberHome, 2026-12-09 옛 /home · /creator 를 합침).
// 로그인 홈은 역할별 구역(인사 + 수 세 칸 + 지금 할 일 · 진행 중인 선물 두 칸) → 배너 → 크리에이터 → 판 → 공지 순서다.

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const prices = { small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 10900, revgiftPriceKrw: 8400, returnShippingKrw: 6500 } };
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = (node: React.ReactNode) => act(() => root.render(node));

const PROGRESS_ALL = { href: "/creator/progress", label: "선물 현황 모두 보기" };
const list = (rows: readonly HomeRow[], count: number | null = rows.length, all = PROGRESS_ALL): HomeList => ({ count, rows, all });
const STATS: readonly MemberStat[] = [
  { label: "진행 중", href: "/creator/progress", count: 1 },
  { label: "받은 선물", href: "/creator/boxes", count: 0 },
  { label: "보낸 선물", href: "/gifts", count: 0 },
];
const creator = (props: Partial<React.ComponentProps<typeof MemberHome>> = {}) => (
  <MemberHome role="creator" nickname="하루" stats={STATS} todo={creatorTodoList([])} progress={list([])} {...props} />
);
const todoSection = () => host.querySelector('section[aria-labelledby="todo-title"]')!;
const progressSection = () => host.querySelector('section[aria-labelledby="progress-title"]')!;

describe("홈 구성", () => {
  it("로그인 전 첫 화면은 히어로 다음 바로가기 네 개, 그다음 배너", () => {
    const banner = <div data-example-banner="">소개 배너</div>;
    draw(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} banner={banner} />);
    const hero = host.querySelector('[aria-labelledby="hero-title"]')!;
    const tiles = host.querySelector('ul[aria-label="바로가기"]')!;
    const shownBanner = host.querySelector("[data-example-banner]")!;
    expect(tiles.children).toHaveLength(4);
    expect(hero.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tiles.compareDocumentPosition(shownBanner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.querySelectorAll("h1")).toHaveLength(1);
  });

  it("로그인 홈(팬·크리에이터)은 h1 「OO님, 반가워요」 하나 → 수 세 칸 → 그다음 배너, 그 아래는 로그인 전 메인과 같은 구역(소개 띠·요금·「팬꾹 소식」), 첫 화면·바로가기·검색은 없다", () => {
    const banner = <div data-example-banner="">소개 배너</div>;
    for (const role of ["fan", "creator"] as const) {
      draw(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} banner={banner} top={creator({ role, nickname: "별빛" })} />);
      const h1s = host.querySelectorAll("h1");
      expect(h1s).toHaveLength(1);
      expect(h1s[0]!.textContent).toBe("별빛님, 반가워요");
      const mine = host.querySelector('section[aria-labelledby="hi"]')!;
      expect([...mine.querySelectorAll('ul[aria-label="내 선물 현황"] a')].map((a) => a.getAttribute("aria-label"))).toEqual(["진행 중 1건", "받은 선물 0건", "보낸 선물 0건"]);
      expect(mine.compareDocumentPosition(host.querySelector("[data-example-banner]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(host.querySelector("#notice-title")?.textContent).toBe("팬꾹 소식 & 공지사항");
      // 배너 아래는 로그인 전 메인과 같은 부품 — 소개 띠·요금이 있다
      expect(host.querySelector("#how-title")).not.toBeNull();
      expect(host.querySelector('[aria-labelledby="hero-title"]')).toBeNull();
      expect(host.querySelector('ul[aria-label="바로가기"]')).toBeNull();
      expect(host.querySelector('form[role="search"]')).toBeNull();
      // 요금 옆 카드 — 로그인한 사람에게 가입 권유는 없고 찾기 하나
      expect(host.querySelector('a[href="/signup"]')).toBeNull();
      expect(host.querySelector('aside a[href="/creators"]')?.textContent).toBe("선물 보낼 크리에이터 찾기");
    }
  });

  it("이름이 아직 없으면 인사는 「팬꾹에 오신 걸 환영해요」", () => {
    draw(creator({ role: "fan", nickname: "" }));
    expect(host.querySelector("h1")?.textContent).toBe("팬꾹에 오신 걸 환영해요");
  });

  it("진행 중인 선물은 한 칸 — 건수와 단계별 건수, 0건인 단계는 표시가 다르고, 누르면 선물 현황으로", () => {
    const stages = [{ label: "검수", count: 1 }, { label: "출고·배송", count: 0 }];
    draw(creator({ progress: { ...list([{ id: "FC-1", title: "별빛님이 보낸 선물", description: "목도리", status: "배송 중", tone: "info", href: "/creator/progress" }]), stages } }));
    const section = progressSection();
    expect(section.querySelector("h2")?.textContent).toBe("진행 중인 선물 1건");
    expect(section.querySelector("a")?.getAttribute("href")).toBe("/creator/progress");
    const cells = [...section.querySelectorAll("ol > li")];
    expect(cells.map((li) => li.textContent)).toEqual(["검수1", "출고·배송0"]);
    expect(cells.map((li) => li.hasAttribute("data-zero"))).toEqual([false, true]);
    // 선물 한 건씩의 줄은 홈에 없다 — 목록은 선물 현황 화면에서
    expect(section.textContent).not.toContain("별빛님이 보낸 선물");
    expect(todoSection().textContent).toContain("지금 할 일이 없습니다.");
  });

  it("팬은 지금 할 일이 0건이면 할 일 칸째 없고, 크리에이터는 「지금 할 일이 없습니다.」 한 줄", () => {
    const fanTodo: HomeList = { count: 0, rows: [], all: { href: "/me/actions", label: "지금 할 일 모두 보기" } };
    draw(creator({ role: "fan", todo: fanTodo }));
    expect(host.querySelector('section[aria-labelledby="todo-title"]')).toBeNull();
    draw(creator({ role: "creator" }));
    expect(todoSection().querySelector("p")?.textContent).toBe("지금 할 일이 없습니다.");
  });

  it("크리에이터 홈의 지금 할 일은 한 칸 — 전체 건수와 가장 급한 한 건, 여러 건이면 지금 할 일 화면으로", () => {
    const n = HOME_TODO_ROWS + 2;
    const actions: CreatorActionItem[] = Array.from({ length: n }, (_, index) => ({ kind: "approval", orderNo: `FC-${index}`, requestId: `req-${index}`, boxCount: 1, nickname: `팬${index}`, itemKind: "손편지", hasElectronicsOrMetal: false, sentAt: "2026-10-01T00:00:00Z" }) as CreatorActionItem);
    draw(creator({ todo: creatorTodoList(actions) }));
    const section = todoSection();
    expect(section.querySelector("h2")?.textContent).toBe(`지금 할 일 ${n}건`);
    expect(section.querySelectorAll("a")).toHaveLength(1);
    expect(section.querySelector("a")?.getAttribute("href")).toBe("/creator/actions");
    expect(section.textContent).toContain(`팬0님 · 승인 대기 외 ${n - 1}건`);
    expect(section.textContent).not.toContain("팬1님");
    expect(section.querySelector("li")).toBeNull();
    expect(section.querySelector("button")).toBeNull();
  });

  it("지금 할 일이 한 건뿐이면 「외 N건」 없이 그 일의 화면으로 바로 간다", () => {
    const todo = creatorTodoList([{ kind: "address_register" }]);
    draw(creator({ todo }));
    const link = todoSection().querySelector("a");
    expect(todo.rows[0]!.href).not.toBe("/creator/actions");
    expect(link?.getAttribute("href")).toBe(todo.rows[0]!.href);
    expect(todoSection().textContent).toBe("지금 할 일 1건배송지 등록 · 등록 전");
  });

  it("읽기 실패는 0건·빈 목록으로 오해시키지 않는다 — 목록은 「불러오지 못했습니다」, 수 칸은 숫자를 비운다", () => {
    const stats = STATS.map((s) => ({ ...s, count: null }));
    draw(creator({ todo: creatorTodoList(null), progress: list([], null), stats }));
    expect(todoSection().textContent).toContain("불러오지 못했습니다");
    expect(todoSection().textContent).not.toContain("지금 할 일이 없습니다");
    expect(progressSection().textContent).toContain("불러오지 못했습니다");
    expect(todoSection().querySelector("h2")?.textContent).toBe("지금 할 일");
    expect([...host.querySelectorAll('ul[aria-label="내 선물 현황"] a')].map((a) => a.getAttribute("aria-label"))).toEqual(["진행 중", "받은 선물", "보낸 선물"]);
    expect(host.querySelector('ul[aria-label="내 선물 현황"]')!.textContent).not.toContain("0");
  });

  it("팬: 할 일 0건이면 칸째 없고, 못 읽었으면 칸을 남겨 「불러오지 못했습니다」 — 실패가 0건처럼 보이지 않는다", () => {
    draw(creator({ role: "fan", todo: fanTodoList([]) }));
    expect(host.querySelector('section[aria-labelledby="todo-title"]')).toBeNull();
    draw(creator({ role: "fan", todo: fanTodoList(null) }));
    expect(todoSection().textContent).toContain("불러오지 못했습니다");
  });

});

// signup INV-U23 (2026-12-04 사용자 「A로 하자」, 시안 channel-verify-after-signup-20261204 A안): 채널 인증은 가입 뒤 보안 줄 — 연초록 면 + 방패, 맨 위.
// 문장은 2026-12-04 오후 시안 channel-verify-gift-gate-20261204 [3] B안(제목 + 보조 한 줄)·[4](확인 대기 「확인 중」).
// 2026-12-09 부터 홈(`/`) 역할별 구역의 「지금 할 일」 목록(creatorTodoList → MemberHome)에서 본다.
describe("홈(크리에이터) — 채널 인증 보안 줄 (signup INV-U23)", () => {
  const items = (stage: "idle" | "rejected" | "waiting"): CreatorActionItem[] => [{ kind: "channel_verify", stage }, { kind: "address_register" }];
  const rowsOf = () => [...host.querySelectorAll<HTMLAnchorElement>('section[aria-labelledby="todo-title"] > a')];

  it("INV-U23 (S23): 맨 위 줄은 제목 「사칭 방지를 위해 채널 인증을 해 주세요」 + 보조 「인증을 마치면 팬의 선물을 받을 수 있어요.」 · 방패 · 초록 「채널 인증 전」 뱃지 · 채널 탭으로", () => {
    draw(creator({ todo: creatorTodoList(items("idle")) }));
    const [verify, address] = rowsOf();
    expect(verify?.querySelector("b")?.textContent).toBe("사칭 방지를 위해 채널 인증을 해 주세요");
    // 좁은 화면에서 「해 주세요」만 다음 줄로 떨어지지 않게 — 「채널 인증을 해 주세요」를 한 덩어리로 묶는다(2026-12-05, 390 폭 확인)
    expect(verify?.querySelector("b [data-keep]")?.textContent).toBe("채널 인증을 해 주세요");
    // 보조 줄은 제목 바로 다음 칸
    expect(verify?.querySelector("b")?.nextElementSibling?.textContent).toBe("인증을 마치면 팬의 선물을 받을 수 있어요.");
    expect(verify?.querySelector("svg[data-shield]")).not.toBeNull();
    const badge = verify?.querySelector(".tag");
    expect(badge?.textContent).toBe("채널 인증 전");
    expect(badge?.getAttribute("data-tone")).toBe("success");
    expect(verify?.getAttribute("href")).toBe("/creator/profile?tab=channel#verify");
    // 다른 할 일은 홈에 줄로 나오지 않는다 — 건수로만 보인다(2026-12-12 두 칸)
    expect(address).toBeUndefined();
    expect(host.querySelector("#todo-title")?.textContent).toBe("지금 할 일 2건");
    expect(host.textContent).not.toContain("확인을 마치면 이름 옆에");
  });

  it("INV-U23 (실패경로): 반려면 같은 제목 · 보조 자리에 반려 안내 · 뱃지 「반려」", () => {
    draw(creator({ todo: creatorTodoList(items("rejected")) }));
    const [verify] = rowsOf();
    expect(verify?.querySelector("b")?.textContent).toBe("사칭 방지를 위해 채널 인증을 해 주세요");
    expect(verify?.querySelector("b")?.nextElementSibling?.textContent).toBe("지난 요청이 반려됐습니다. 사유를 확인하고 다시 요청해 주세요");
    expect(verify?.querySelector(".tag")?.textContent).toBe("반려");
  });

  it("INV-U23 (S23c): 요청을 보내 확인 대기면 제목 「본인 채널 인증 확인 중」 · 보조 「확인이 끝나면 선물을 받을 수 있습니다」 · 뱃지 「확인 중」, 같은 보안 줄 모양·같은 곳으로", () => {
    draw(creator({ todo: creatorTodoList(items("waiting")) }));
    const [verify] = rowsOf();
    expect(verify?.querySelector("svg[data-shield]")).not.toBeNull();
    expect(verify?.querySelector("b")?.textContent).toBe("본인 채널 인증 확인 중");
    expect(verify?.querySelector("b")?.nextElementSibling?.textContent).toBe("확인이 끝나면 선물을 받을 수 있습니다");
    expect(verify?.querySelector(".tag")?.textContent).toBe("확인 중");
    expect(verify?.getAttribute("href")).toBe("/creator/profile?tab=channel#verify");
  });
});

// revgift-box INV-GB25 · home.md member-early (카드 fankkuk-20261210-2-d1, 2026-12-10): 초기 크리에이터만 인사 바로 아래 한 줄. 대상이 아니면 줄 자체가 없다.
describe("홈(크리에이터) — 초기 크리에이터 혜택 한 줄 (INV-GB25)", () => {
  const early = () => host.querySelector("[data-early]");

  it("INV-GB25: 조각을 받으면 인사(h1) 바로 다음에 한 줄로, 첫 조각(순번)만 굵게", () => {
    draw(creator({ early: ["초기 크리에이터 3번", "팬에게 보내기 서비스료 300원", "이번 달 27건 남음"] }));
    const line = early();
    expect(line).not.toBeNull();
    expect(host.querySelector("h1#hi")?.nextElementSibling).toBe(line);
    expect([...line!.querySelectorAll(":scope > span")].map((s) => s.textContent)).toEqual(["초기 크리에이터 3번", "팬에게 보내기 서비스료 300원", "이번 달 27건 남음"]);
    expect(line!.querySelector("b")?.textContent).toBe("초기 크리에이터 3번");
  });

  it("INV-GB25 (실패경로): 대상이 아니거나 못 읽으면(null) · 넘기지 않으면 · 팬이면 줄이 없다", () => {
    draw(creator({ early: null }));
    expect(early()).toBeNull();
    draw(creator());
    expect(early()).toBeNull();
    draw(<MemberHome role="fan" nickname="별빛" stats={STATS} todo={list([], 0)} progress={list([])} />);
    expect(early()).toBeNull();
  });
});

// 2026-12-10 재디자인 2안 「사진 위 글자형」 — 맨 위 판에 배경 사진·프로필 사진(design-rules 「메인 세 구역 재디자인」)
describe("홈 — 맨 위 사진 판 (2026-12-10 재디자인 2안)", () => {
  const hero = () => host.querySelector("h1#hi")!.closest("[data-bg]")!;
  it("배경 사진이 있으면 PC(1024 이상)·휴대폰 주소를 나눠 싣고, 프로필 사진은 그 판 안 얼굴 자리에", () => {
    draw(creator({ photoUrl: "https://s.example/p.webp", background: { wide: "https://s.example/bg-1.webp", narrow: "https://s.example/bgm-1-m.webp" } }));
    expect(hero().getAttribute("data-bg")).toBe("on");
    const source = hero().querySelector("picture source")!;
    expect(source.getAttribute("media")).toBe("(min-width: 1024px)");
    expect(source.getAttribute("srcset")).toBe("https://s.example/bg-1.webp");
    expect(hero().querySelector("picture img")!.getAttribute("src")).toBe("https://s.example/bgm-1-m.webp");
    expect(hero().querySelector('img[src="https://s.example/p.webp"]')).not.toBeNull();
  });
  it("둘 다 없으면 사진 없이 기본 배너 면(data-bg off) · 기본 얼굴, 인사와 수 세 칸은 그대로", () => {
    draw(creator());
    expect(hero().getAttribute("data-bg")).toBe("off");
    expect(hero().querySelector("picture")).toBeNull();
    expect(hero().querySelector('img[src*="default-face"]')).not.toBeNull();
    expect(hero().querySelector("h1")!.textContent).toBe("하루님, 반가워요");
    expect(hero().querySelectorAll('ul[aria-label="내 선물 현황"] li')).toHaveLength(3);
  });
});
