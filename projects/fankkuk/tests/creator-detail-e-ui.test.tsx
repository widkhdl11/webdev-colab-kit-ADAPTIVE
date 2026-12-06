import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { CreatorProfilePage, type CreatorProfilePageProps } from "@/widgets/creator-profile/ui/creator-profile-page";

// 라우트 모듈(INV-RC5 시험이 dynamic 설정을 읽는다)이 서버 전용 표시(server-only)를 단 연결 모듈을 불러온다 — 시험 환경에 그 표시가 없어 그 모듈을 통째로 바꾼다
vi.mock("@/shared/api/supabase/detached", () => ({ createDetachedAuth: vi.fn(), createPublicReadSupabase: vi.fn(), readPublicStorageBase: vi.fn() }));
vi.mock("@/shared/api/supabase/server", () => ({ createRequestSupabase: vi.fn(), createDeferredRequestSupabase: vi.fn() }));
vi.mock("@/shared/api/supabase/admin", () => ({ createAdminSupabase: vi.fn() }));

// 크리에이터 상세 시안 e판(docs/design/mockups/creator-detail-e-20261112) — 상세 내용 여닫기(처음 닫힘) · 진행 중인 선물함 타일과 상세 창 ·
// 추천 크리에이터 자동 슬라이드(멈춤 버튼) · 배경 기본 면 · 확인됨 표시(INV-V22 — 「채널 확인 중」 페이지는 2026-12-03 없앴다).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card: CreatorCard = {
  id: "00000000-0000-4000-b000-000000000001",
  name: "하루",
  platform: "치지직",
  tags: [],
  channelTitle: "하루 채널",
  intro: "안녕하세요",
  alias: "",
  approvalMinutes: 60,
  faceTone: "var(--face-1)",
  following: false,
  handle: "haru",
  photoPath: null,
  verified: true,
};
const other = (n: number) => ({ ...card, id: `00000000-0000-4000-b000-00000000010${n}`, name: `다른${n}`, handle: `other${n}`, photoUrl: null, backgroundUrl: null as string | null });
const prices = { small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 10900, revgiftPriceKrw: 8400, returnShippingKrw: 6500 } };
const TODAY = { year: 2026, month: 10, day: 12 };
const BOX_A = "00000000-0000-4000-a000-0000000000a1";
const BOX_B = "00000000-0000-4000-a000-0000000000b2";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(extra: Partial<CreatorProfilePageProps> = {}) {
  act(() =>
    root.render(<CreatorProfilePage creator={{ ...card, photoUrl: null }} others={[]} followMode="save" send="open" prices={prices} prohibited={[]} monthFans={0} today={TODAY} {...extra} />),
  );
}
const byText = (text: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === text);

describe("상세 내용 여닫기", () => {
  it("처음엔 닫혀 있고(hidden) 「상세 정보 펼치기」를 누르면 열리고 문구가 「상세 정보 접기」로 바뀐다", () => {
    render();
    const toggle = byText("상세 정보 펼치기")!;
    const body = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(body.hidden).toBe(true);
    expect(body.querySelector("#flow-h")?.textContent).toBe("전달 과정");
    expect(body.querySelector("#guide-h")?.textContent).toBe("보내기 전 안내");
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(body.hidden).toBe(false);
    expect(toggle.textContent).toBe("상세 정보 접기");
  });

  it("전달 과정은 다섯 단계 — 검수·크리에이터 승인이 있다", () => {
    render();
    expect([...host.querySelectorAll("#flow-h + ol h3")].map((h) => h.textContent)).toEqual(["등록·결제", "팬꾹 도착", "검수", "크리에이터 승인", "출고·배송"]);
  });

  it("(실패경로) 받고 싶은 선물·나에게 온 감사 카드 영역은 그리지 않는다", () => {
    render();
    expect(host.textContent).not.toContain("받고 싶은 선물");
    expect(host.textContent).not.toContain("나에게 온 감사 카드");
  });
});

describe("진행 중인 선물함 — 타일과 상세 창", () => {
  const boxes = [
    { id: BOX_A, name: "1주년 기념 선물함", description: "편지와 작은 선물", myState: null, waitlistNo: null },
    { id: BOX_B, name: "연말 선물함", description: null, myState: "waitlisted" as const, waitlistNo: 2 },
  ];

  // 2026-12-06 재배치: 타일 → 줄. 줄 오른쪽에 창 안 버튼과 같은 이름이 보인다
  it("줄은 이름 + 내 상태 뱃지 + 버튼 이름, 누르면 창에 설명과 버튼 하나(「신청」 / 「신청 보기」)", () => {
    render({ openBoxes: boxes, send: "needs_follow", followMode: "login" }); // 로그인 전 — 팔로우 취소 확인 창이 없어 창은 선물함 것 하나
    expect(host.querySelector("#boxes-h")?.textContent).toBe("진행 중인 선물함");
    const tiles = [...host.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')];
    expect(tiles.map((t) => t.textContent)).toEqual(["1주년 기념 선물함신청", "연말 선물함대기 2번신청 보기"]);
    expect(host.querySelector("dialog")?.hasAttribute("open")).toBe(false);
    act(() => tiles[0]!.click());
    const dlg = host.querySelector("dialog")!;
    expect(dlg.hasAttribute("open")).toBe(true);
    expect(dlg.querySelector("h2")?.textContent).toBe("1주년 기념 선물함");
    expect(dlg.textContent).toContain("편지와 작은 선물");
    const act1 = [...dlg.querySelectorAll("a.btn")];
    expect(act1.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["신청", `/gift-boxes/${BOX_A}`]]);
    act(() => dlg.close());
    act(() => tiles[1]!.click());
    expect([...host.querySelectorAll("dialog a.btn")].map((a) => a.textContent)).toEqual(["신청 보기"]);
    expect(host.querySelector("dialog")?.textContent).toContain("대기 2번");
  });

  it("본인 페이지(self)는 「신청 관리」 → 크리에이터 관리 화면", () => {
    render({ send: "self", followMode: "hidden", openBoxes: boxes });
    act(() => host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click());
    const a = host.querySelector("dialog a.btn");
    expect([a?.textContent, a?.getAttribute("href")]).toEqual(["신청 관리", `/creator/revgift-boxes/${BOX_A}`]);
  });

  // 2026-12-06 사용자 「선물함 없을 때도 최소 높이랑 뭔가 있으면 좋겠다」 — 전: 0개면 구분선·제목까지 없었다
  it("(실패경로) 선물함이 없으면 제목과 빈 줄 「진행 중인 선물함이 없어요」 — 팬에게는 링크가 없다", () => {
    render();
    const sec = host.querySelector<HTMLElement>('section[aria-labelledby="boxes-h"]')!;
    expect(sec.querySelector("#boxes-h")?.textContent).toBe("진행 중인 선물함");
    expect(sec.textContent).toContain("진행 중인 선물함이 없어요");
    expect(sec.querySelector("a")).toBeNull();
    expect(sec.querySelector("#boxes-track")?.hasAttribute("hidden")).toBe(true);
  });
  it("선물함이 없는 페이지 주인에게는 빈 줄에 「팬에게 보내기」(선물함 목록)", () => {
    render({ send: "self", followMode: "hidden" });
    const a = host.querySelector<HTMLAnchorElement>('section[aria-labelledby="boxes-h"] a');
    expect([a?.textContent, a?.getAttribute("href")]).toEqual(["팬에게 보내기", "/creator/revgift-boxes"]);
  });
});

describe("추천 크리에이터 둘러보기", () => {
  it("넘길 것이 있으면(4장 이상) 이전·다음·멈춤 버튼, 멈춤을 누르면 「다시 시작」으로 바뀐다", () => {
    render({ others: [1, 2, 3, 4, 5, 6].map(other) });
    expect(host.querySelector("#similar-title")?.textContent).toBe("추천 크리에이터 둘러보기");
    const pause = host.querySelector<HTMLButtonElement>('button[aria-label="자동 넘김 멈추기"]')!;
    expect(pause.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector('button[aria-label="이전 크리에이터"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="다음 크리에이터"]')).not.toBeNull();
    act(() => pause.click());
    expect(pause.getAttribute("aria-pressed")).toBe("true");
    expect(pause.getAttribute("aria-label")).toBe("자동 넘김 다시 시작");
    expect(host.querySelectorAll("#similar-track > li")).toHaveLength(6);
  });

  it("추천 카드는 보조 영역의 작은 카드 — 배경사진이 있어도 배경 면을 그리지 않는다(design-prompt 8-14)", () => {
    render({ others: [{ ...other(1), backgroundUrl: "https://example.test/bg-1.webp" }, other(2)] });
    const cards = host.querySelectorAll("#similar-track > li > a");
    expect(cards).toHaveLength(2);
    expect(host.querySelector('#similar-track img[src="https://example.test/bg-1.webp"]')).toBeNull();
  });

  it("(실패경로) 3장 이하면 화살표·멈춤 버튼이 없다", () => {
    render({ others: [1, 2, 3].map(other) });
    expect(host.querySelector('button[aria-label="자동 넘김 멈추기"]')).toBeNull();
    expect(host.querySelector('button[aria-label="다음 크리에이터"]')).toBeNull();
    expect(host.querySelectorAll("#similar-track > li")).toHaveLength(3);
  });
});

describe("배경 사진 면", () => {
  it("사진이 있으면 사진, 없으면 그림 없이 기본 면(흐린 고양이·파스텔 변수 없음)", () => {
    render({ backgroundUrl: "https://x.test/bg.webp" });
    expect(host.querySelector("main > div[aria-hidden] img")?.getAttribute("src")).toBe("https://x.test/bg.webp");
    render({ backgroundUrl: null });
    const cover = host.querySelector<HTMLElement>("main > div[aria-hidden]")!;
    expect(cover.querySelector("img")).toBeNull();
    expect(cover.style.getPropertyValue("--pastel")).toBe("");
  });
});

describe("확인됨 표시 — 공개 페이지 (creator-verification INV-V22)", () => {
  // 2026-12-06 재배치: 인증 표시는 이름 바로 옆(팬덤 뱃지보다 앞)의 체크 — 글자 「채널 인증 완료」는 읽히는 이름으로
  it("INV-V22 ②: 확인된 크리에이터는 이름 바로 옆에 인증 표시(체크, 읽히는 이름 「채널 인증 완료」), 「채널 확인 전」은 없다", () => {
    render({ creator: { ...card, verified: true, photoUrl: null }, fanName: "하이단" });
    const h1 = host.querySelector("h1")!;
    const mark = h1.nextElementSibling!;
    expect(mark.getAttribute("role")).toBe("img");
    expect(mark.getAttribute("aria-label")).toContain("채널 인증 완료");
    expect(mark.nextElementSibling?.textContent).toContain("하이단");
    expect(h1.closest("section")!.textContent).not.toContain("채널 확인 전");
  });

  // 2026-12-04 (오후) INV-V22 다시 씀 — 이름 옆 인증 전 표시(회색 태그 「채널 확인 전」)는 없앴고, 선물 보내기 자리가 옅은 「선물 보내기」 + 위 칩 「준비 중」(시안 C안)
  it("INV-V22 (S22b): 인증 전 크리에이터는 보통 공개 페이지 — 이름 옆 표시 없음, 「선물 보내기」는 누를 수 없고 칩 「준비 중」이 그 버튼 묶음 안에 있다", () => {
    render({ creator: { ...card, verified: false, following: true, photoUrl: null }, followMode: "save", send: "unverified" });
    const head = host.querySelector("h1")!.closest("section")!;
    expect([...head.querySelectorAll(".tag")].find((t) => t.textContent === "채널 확인 전")).toBeUndefined();
    expect(head.textContent).not.toContain("채널 확인 전");
    expect(head.textContent).not.toContain("채널 인증 완료");
    expect(head.querySelector('[role="img"][aria-label*="인증"]')).toBeNull();
    const gift = [...head.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.trim() === "선물 보내기")!;
    expect(gift.getAttribute("aria-disabled")).toBe("true");
    const stack = gift.closest("[data-gift-stack]")!;
    expect(stack.firstElementChild?.textContent).toBe("준비 중");
    expect(stack.lastElementChild).toBe(gift);
    expect(head.querySelector('a[href^="/gifts/new"]')).toBeNull();
    expect(byText("상세 정보 펼치기")).toBeDefined();
  });

  it("INV-V22 ①: 추천 크리에이터 카드는 확인된 크리에이터만 이름 옆 체크, 확인 전은 아무 표시 없음", () => {
    render({ others: [{ ...other(1), verified: true }, { ...other(2), verified: false }] });
    const items = [...host.querySelectorAll("#similar-track li")];
    expect(items[0]?.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("채널 인증 완료");
    expect(items[1]?.querySelector('[role="img"]')).toBeNull();
    expect(items[1]?.textContent).not.toContain("확인");
  });
});

describe("나에게 온 감사 카드 (docs/specs/my-reply-cards.md)", () => {
  const cards = [
    { creatorName: "하루", phrase: "thanks" as const, line: "또 보내 줘서 고마워요", repliedOn: "2026-11-02" },
    { creatorName: "하루", phrase: "cheered" as const, line: null, repliedOn: "2026-10-20" },
  ];

  it("INV-RC2: 카드가 있으면 상세 정보 안에 「나에게 온 감사 카드」와 카드가 보인다", () => {
    render({ myReplyCards: cards });
    act(() => byText("상세 정보 펼치기")!.click());
    const sec = host.querySelector<HTMLElement>('[aria-labelledby="my-replies-h"]');
    expect(sec?.querySelector("#my-replies-h")?.textContent).toBe("나에게 온 감사 카드");
    expect(sec?.querySelectorAll("li")).toHaveLength(2);
    expect(sec?.textContent).toContain("잘 받았어요, 고마워요");
    expect(sec?.textContent).toContain("또 보내 줘서 고마워요");
  });

  it("INV-RC2 (실패경로): 카드가 0장이면 영역(제목 포함)이 없다", () => {
    render({ myReplyCards: [] });
    expect(host.querySelector("#my-replies-h")).toBeNull();
    expect(host.textContent).not.toContain("나에게 온 감사 카드");
  });

  it("INV-RC4: 카드에는 날짜만 있고 시각·주문번호가 없다", () => {
    render({ myReplyCards: cards });
    const html = host.querySelector('[aria-labelledby="my-replies-h"]')?.innerHTML ?? "";
    expect(html).toContain("11월 2일");
    expect(html).not.toMatch(/\([일월화수목금토]\)/); // 날짜만, 요일 없이(시안)
    expect(html).not.toMatch(/\d{1,2}:\d{2}/);
    expect(html).not.toContain("FC-");
  });
});

describe("INV-RC5: 상세 페이지는 요청마다 새로 만든다(사람 사이에 다시 쓰지 않음)", () => {
  it("INV-RC5: 두 라우트 모두 dynamic = force-dynamic", async () => {
    const handle = await import("@/app/(site)/[handle]/page");
    const byId = await import("@/app/(site)/creators/[id]/page");
    expect(handle.dynamic).toBe("force-dynamic");
    expect(byId.dynamic).toBe("force-dynamic");
  });
});
