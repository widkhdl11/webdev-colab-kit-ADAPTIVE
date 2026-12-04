import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import { CreatorHomePage, type CreatorHomeProfile } from "@/widgets/home/ui/creator-home-page";
import { HomePage } from "@/widgets/home/ui/home-page";
import { LandingPage } from "@/widgets/home/ui/landing-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const prices = { small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 10900, revgiftPriceKrw: 8400, returnShippingKrw: 6500 } };
const profile: CreatorHomeProfile = { name: "하루", intro: "게임과 이야기", photoUrl: null, initial: "하", backgroundUrl: null, colors: { personal: null }, fanName: "하늘별", symbolUrl: null };
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = (node: React.ReactNode) => act(() => root.render(node));
const creator = (props: Partial<React.ComponentProps<typeof CreatorHomePage>> = {}) => <CreatorHomePage profile={profile} accountHref="/creator/account" notices={[]} actionCount={0} accessLog={[]} ongoingCount={0} sentGifts={[]} {...props} />;

describe("승인된 세 역할 홈", () => {
  it("세 역할 모두 히어로 다음 바로가기 네 개, 그다음 배너이며 역할별 링크가 유지된다", () => {
    const banner = <div data-example-banner="">소개 배너</div>;
    const views = [
      <LandingPage prices={prices} newest={[]} looks={{}} notices={[]} banner={banner} />,
      <HomePage nickname="별빛" gifts={[]} following={[]} looks={{}} faceToneByName={{}} notices={[]} prices={prices} actionCount={2} receivedCount={1} banner={banner} />,
      creator({ banner }),
    ];
    for (const view of views) {
      draw(view);
      const hero = host.querySelector('[aria-labelledby="hero-title"]')!;
      const tiles = host.querySelector('ul[aria-label="바로가기"],ul[aria-label="내 바로가기"]')!;
      const shownBanner = host.querySelector("[data-example-banner]")!;
      expect(tiles.children).toHaveLength(4);
      expect(hero.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(tiles.compareDocumentPosition(shownBanner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(host.querySelectorAll("h1")).toHaveLength(1);
    }
    expect(host.querySelector('a[href="/creator/actions"]')).not.toBeNull();
    expect(host.querySelector('a[href="/creator/log"]')).not.toBeNull();
  });

  it("팬 홈 첫 화면에는 「선물 보내기」「크리에이터 찾기」 버튼이 없고 검색 하나만 둔다(design-rules 35절 — 바로 아래 바로가기·검색과 같은 일이라 2026-11-01 승인으로 뺐다)", () => {
    draw(<HomePage nickname="별빛" gifts={[]} following={[]} looks={{}} faceToneByName={{}} notices={[]} prices={prices} actionCount={0} receivedCount={0} />);
    const hero = host.querySelector('[aria-labelledby="hero-title"]')!;
    expect(hero.querySelector('form[role="search"][action="/creators"]')).not.toBeNull();
    expect(hero.querySelectorAll("a")).toHaveLength(0);
    expect(host.querySelector('ul[aria-label="내 바로가기"] a[href="/gifts/new"]')).not.toBeNull();
  });

  it("진행 상태는 색 갈래가 붙은 뱃지, 빈 상태는 같은 문구 그대로(35절)", () => {
    draw(creator({ progressRows: [{ id: "FC-1", title: "별빛님이 보낸 선물", description: "목도리", status: "배송 중", tone: "info" }], ongoingCount: 1 }));
    expect(host.querySelector('[aria-labelledby="creator-progress-title"] [data-tone="info"]')?.textContent).toBe("배송 중");
    expect(host.querySelector('[aria-labelledby="creator-actions-title"]')!.textContent).toContain("지금 할 일이 없습니다.");
    expect(host.querySelector('[aria-labelledby="creator-log-title"]')!.textContent).toContain("주소 열람 기록이 없습니다.");
  });

  it("공지 0건: 두 역할 홈은 같은 문구를 흰 카드 안에(35절), 로그인 전 메인은 기존 빈 판 그대로(34절)", () => {
    const emptyNotice = () => [...host.querySelectorAll('[aria-labelledby="notice-title"] *')].find((el) => el.childElementCount === 0 && el.textContent === "등록된 공지사항이 없습니다.");
    for (const page of [
      <HomePage key="fan" nickname="별빛" gifts={[]} following={[]} looks={{}} faceToneByName={{}} notices={[]} prices={prices} actionCount={0} receivedCount={0} />,
      creator(),
    ]) {
      draw(page);
      expect(emptyNotice()).toBeDefined();
      expect(emptyNotice()!.closest("p.empty")).toBeNull();
    }
    draw(<LandingPage prices={prices} newest={[]} looks={{}} notices={[]} banner={null} />);
    expect(emptyNotice()?.matches("p.empty")).toBe(true);
  });
  it("크리에이터 홈에는 처리할 일 앞 세 줄만 보이지만 전체 건수와 모두 보기 링크를 유지한다", () => {
    const actions: CreatorActionItem[] = Array.from({ length: 4 }, (_, index) => ({ kind: "approval", orderNo: `FC-${index}`, requestId: `req-${index}`, boxCount: 1, nickname: `팬${index}`, itemKind: "손편지", hasElectronicsOrMetal: false, sentAt: "2026-10-20T00:00:00Z", receivedAt: null, dueAt: "2026-10-27T00:00:00Z", priorHistory: { gifts: 0, passed: 0, returned: 0 } }));
    draw(creator({ actions, actionCount: 4 }));
    const section = host.querySelector('[aria-labelledby="creator-actions-title"]')!;
    expect(section.querySelectorAll("li")).toHaveLength(3);
    expect(section.textContent).toContain("4건");
    expect(section.textContent).toContain("팬0님");
    expect(section.textContent).not.toContain("팬3님");
    expect(section.querySelector('a[href="/creator/actions"]')).not.toBeNull();
    expect(section.querySelector("button")).toBeNull();
  });

  it("읽기 실패는 0건·빈 목록으로 오해시키지 않는다 — 홈 본문에는 내 페이지 링크가 없다(사이드바 「내 페이지」 칸, 카드 d6)", () => {
    draw(creator({ actions: null, actionCount: null, ongoingCount: null }));
    expect(host.querySelector('[aria-labelledby="creator-actions-title"]')!.textContent).toContain("불러오지 못했습니다");
    expect(host.querySelector('[aria-labelledby="creator-progress-title"]')!.textContent).toContain("불러오지 못했습니다");
    expect(host.querySelector('ul[aria-label="내 바로가기"]')!.children[0]!.textContent).not.toContain("0건");
    expect([...host.querySelectorAll("a")].some((a) => a.textContent === "내 페이지 보기")).toBe(false);
  });

  it("단계·출력 실패를 이미 읽은 값 그대로 표시한다", () => {
    draw(creator({ progressRows: [{ id: "FC-1", title: "별빛님이 보낸 선물", description: "목도리", status: "검수 완료" }], ongoingCount: 1, accessLog: [{ orderNo: "FC-1", at: "2026-10-20T00:00:00Z", printNo: 1, released: true }] }));
    expect(host.querySelector('[aria-labelledby="creator-progress-title"]')!.textContent).toContain("검수 완료");
    expect(host.querySelector('[aria-labelledby="creator-log-title"]')!.textContent).toContain("출력 실패");
  });

  it("크리에이터 인사 영역은 이름을 한 번 표시하고, 팬덤 이름 칸과 그림은 두지 않는다(2026-11-27 사용자 지시)", () => {
    draw(creator());
    const hero = host.querySelector('[aria-labelledby="hero-title"]')!;
    expect(hero.textContent?.match(/하루/g)).toHaveLength(1);
    expect(hero.textContent).not.toContain("하늘별");
    expect(hero.querySelector("dl, img")).toBeNull();
    expect(hero.textContent).toContain("지금 할 일이 없습니다");
    expect(hero.textContent).not.toContain("프로필 수정");
  });

  it("처리할 일이 있으면 실제 건수로 이동하고, 읽기 실패에는 완료 안내를 표시하지 않는다", () => {
    draw(creator({ actionCount: 4 }));
    const hero = () => host.querySelector('[aria-labelledby="hero-title"]')!;
    expect(hero().querySelector('a[href="/creator/actions"]')?.textContent).toContain("4건");
    expect(hero().textContent).not.toContain("지금 할 일이 없습니다");
    draw(creator({ actionCount: null }));
    expect(hero().textContent).not.toContain("지금 할 일이 없습니다");
    expect(hero().textContent).not.toContain("0건");
  });
});

// signup INV-U23 (2026-12-04 사용자 「A로 하자」, 시안 channel-verify-after-signup-20261204 A안): 채널 인증은 가입 뒤 보안 줄 — 연초록 면 + 방패, 맨 위.
// 문장은 2026-12-04 오후 시안 channel-verify-gift-gate-20261204 [3] B안(제목 + 보조 한 줄)·[4](확인 대기 「확인 중」)
describe("크리에이터 홈 — 채널 인증 보안 줄 (signup INV-U23)", () => {
  const items = (stage: "idle" | "rejected" | "waiting") => [{ kind: "channel_verify" as const, stage }, { kind: "address_register" as const }];
  const rowsOf = () => [...host.querySelectorAll<HTMLAnchorElement>("ul[aria-label='지금 할 일'] > li > a")];

  it("INV-U23 (S23): 맨 위 줄은 제목 「사칭 방지를 위해 채널 인증을 해 주세요」 + 보조 「인증을 마치면 팬의 선물을 받을 수 있어요.」 · 방패 · 초록 「채널 인증 전」 뱃지 · 채널 탭으로", () => {
    draw(creator({ actions: items("idle"), actionCount: 2 }));
    const [verify, address] = rowsOf();
    expect(verify?.dataset.security).toBe("");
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
    // 다른 줄은 보통 줄 그대로
    expect(address?.dataset.security).toBeUndefined();
    expect(address?.querySelector("svg[data-shield]")).toBeNull();
    expect(host.textContent).not.toContain("확인을 마치면 이름 옆에");
  });

  it("INV-U23 (실패경로): 반려면 같은 제목 · 보조 자리에 반려 안내 · 뱃지 「반려」", () => {
    draw(creator({ actions: items("rejected"), actionCount: 2 }));
    const [verify] = rowsOf();
    expect(verify?.querySelector("b")?.textContent).toBe("사칭 방지를 위해 채널 인증을 해 주세요");
    expect(verify?.querySelector("b")?.nextElementSibling?.textContent).toBe("지난 요청이 반려됐습니다. 사유를 확인하고 다시 요청해 주세요");
    expect(verify?.querySelector(".tag")?.textContent).toBe("반려");
  });

  it("INV-U23 (S23c): 요청을 보내 확인 대기면 제목 「본인 채널 인증 확인 중」 · 보조 「확인이 끝나면 선물을 받을 수 있습니다」 · 뱃지 「확인 중」, 같은 보안 줄 모양·같은 곳으로", () => {
    draw(creator({ actions: items("waiting"), actionCount: 2 }));
    const [verify] = rowsOf();
    expect(verify?.dataset.security).toBe("");
    expect(verify?.querySelector("svg[data-shield]")).not.toBeNull();
    expect(verify?.querySelector("b")?.textContent).toBe("본인 채널 인증 확인 중");
    expect(verify?.querySelector("b")?.nextElementSibling?.textContent).toBe("확인이 끝나면 선물을 받을 수 있습니다");
    expect(verify?.querySelector(".tag")?.textContent).toBe("확인 중");
    expect(verify?.getAttribute("href")).toBe("/creator/profile?tab=channel#verify");
  });
});
