import { act, isValidElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 광고 배너 — 실제 라우트(로그인한 팬·크리에이터의 홈 `/` — 2026-12-09 옛 /home · /creator 를 합침 — · 크리에이터 찾기)가 큰 배너 자리(main)의 공개 읽기(list_banners)를 한 번 부르고
// 소개 그림 다음 장으로 그리는지, 읽기가 실패해도 페이지는 뜨고 소개 그림 한 장만 남는지 본다(docs/specs/banners.md INV-Y7·Y8·Y11).
// 로그인 전 첫 화면(`/`, 손님)은 DB 배너를 읽지 않는다(소개 그림만).
// 배너 읽기는 실제 함수(entities/banner/api/read-banners)를 두고 DB 응답만 가짜로 준다. 나머지 읽기는 화면을 그릴 만큼만 채운다.

const nav = vi.hoisted(() => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("notFound");
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: nav.redirect,
  notFound: nav.notFound,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("@/shared/api/supabase/server", () => ({ createRequestSupabase: vi.fn() }));

const db = vi.hoisted(() => ({
  viewer: null as null | { userId: string; role: "fan" | "creator"; nickname: string },
  banners: { data: [] as unknown, error: null as null | { code: string } },
  calls: [] as string[],
  args: [] as unknown[],
}));

vi.mock("@/widgets/site-header/api/session-header", async (orig) => ({
  ...(await orig<object>()),
  loadSession: vi.fn(async () => ({
    supabase: {
      rpc: vi.fn(async (fn: string, args?: unknown) => {
        db.calls.push(fn);
        if (fn === "list_banners") db.args.push(args);
        if (fn === "list_banners") return db.banners;
        return { data: null, error: { code: "XX000" } };
      }),
    },
    viewer: db.viewer,
  })),
}));
vi.mock("@/shared/api/supabase/detached", () => ({ readPublicStorageBase: () => "http://storage.test" }));
vi.mock("@/entities/action-item/api/read-action-items", () => ({
  readActionItemsOrNull: vi.fn(async () => []),
}));
vi.mock("@/features/creator-action-items/api/read-creator-action-items", () => ({
  readCreatorActionItemsOrNull: vi.fn(async () => []),
}));
vi.mock("@/entities/creator/api/creator-reads", async (orig) => ({
  ...(await orig<object>()),
  readCreatorCards: vi.fn(async () => []),
  readCreatorSearchLooks: vi.fn(async () => ({})),
  readCreatorLooks: vi.fn(async () => ({})),
  readOwnCreatorId: vi.fn(async () => null),
  readMyPublicPageHref: vi.fn(async () => null),
}));
vi.mock("@/entities/creator/api/creator-tag-reads", () => ({ readTagOptions: vi.fn(async () => []) }));
vi.mock("@/entities/fan/api/read-fan-profile", () => ({ readFanProfile: vi.fn(async () => null) }));
vi.mock("@/entities/revgift/api/revgift-reads", () => ({ readReceivedRevgiftsOrNull: vi.fn(async () => []) }));
vi.mock("@/entities/order/api/fan-gift-rows", async (orig) => ({ ...(await orig<object>()), readMyGiftViews: vi.fn(async () => []) }));
vi.mock("@/entities/payment/api/read-tier-prices", async (orig) => {
  const price = (priceKrw: number) => ({ priceKrw, revgiftPriceKrw: priceKrw, returnShippingKrw: 0 });
  return { ...(await orig<object>()), readPublicPrices: vi.fn(async () => ({ small: price(6900), medium: price(8900), large: price(10900) })) };
});
vi.mock("@/entities/notice/api/notice-reads", async (orig) => ({ ...(await orig<object>()), readNotices: vi.fn(async () => []) }));
vi.mock("@/entities/address/api/access-log-rows", async (orig) => ({ ...(await orig<object>()), readMyAccessLog: vi.fn(async () => []) }));
vi.mock("@/entities/creator/api/creator-link-reads", async (orig) => ({
  ...(await orig<object>()),
  readMyCreatorLink: vi.fn(async () => null),
  readMyCreatorLook: vi.fn(async () => null),
}));
vi.mock("@/entities/creator/api/my-creator-settings", async (orig) => ({ ...(await orig<object>()), readMyCreatorSettings: vi.fn(async () => null) }));
vi.mock("@/widgets/creator-gift-progress/api/read-gift-progress", () => ({ readMyGiftProgress: vi.fn(async () => null) }));

import LandingRoute from "@/app/(site)/page";
import CreatorsRoute from "@/app/(site)/creators/page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const FAN = { userId: "00000000-0000-4000-a000-000000000001", role: "fan" as const, nickname: "별빛" };
const CREATOR = { userId: "00000000-0000-4000-a000-000000000011", role: "creator" as const, nickname: "하루" };

const ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  alt_text: "하루님 생일 주간. 10월 20일까지 선물 받아요.",
  link: "https://youtube.com/@haru",
  is_ad: true,
  image_path: "b-0123456789abcdef0123456789abcdef.webp",
};

const ROUTES = [
  // 메인은 로그인 전·팬·크리에이터 모두 같은 배너(banners 스펙 「메인(로그인 전·후 같음)」, 2026-12-09 사용자 「로그인전, 팬, 크리에이터 모두 똑같은 배너」)
  { name: "홈 / (로그인 전)", viewer: null, route: () => LandingRoute() },
  { name: "홈 / (팬)", viewer: FAN, route: () => LandingRoute() },
  { name: "홈 / (크리에이터)", viewer: CREATOR, route: () => LandingRoute() },
  { name: "크리에이터 찾기 /creators", viewer: null, route: () => CreatorsRoute({ searchParams: Promise.resolve({}) }) },
];

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  db.calls = [];
  db.args = [];
  db.banners = { data: [ROW], error: null };
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/**
 * 홈(`/`)은 로그인한 사람이면 서버 컴포넌트 하나(SignedInHome, async)를 돌려준다 — 브라우저용 렌더러는 async 컴포넌트를 그리지 못하므로
 * 맨 위가 async 함수 컴포넌트면 그 결과를 먼저 기다린다(Next 서버가 하는 일). 다른 라우트는 그대로 둔다.
 */
async function serverTree(node: React.ReactNode): Promise<React.ReactNode> {
  if (isValidElement(node) && typeof node.type === "function" && node.type.constructor.name === "AsyncFunction") {
    return serverTree(await (node.type as (p: unknown) => Promise<React.ReactNode>)(node.props));
  }
  return node;
}

async function draw(page: Promise<React.ReactNode>) {
  const tree = await serverTree(await page);
  act(() => root.render(<>{tree}</>));
}

describe("INV-Y7·Y8: 실제 라우트 — 공개 읽기 한 번, 칸 ②", () => {
  it("INV-Y11 (S11): 메인 `/` 는 로그인 전·팬·크리에이터가 같은 배너 — 같은 장(소개 그림 → 운영자 배너), 같은 넓은 넘김 칸", async () => {
    const seen: string[] = [];
    for (const viewer of [null, FAN, CREATOR]) {
      db.viewer = viewer;
      await draw(LandingRoute());
      const slot = host.querySelector("[data-banner-slot]")!;
      const fit = slot.closest("[data-fit]")?.getAttribute("data-fit") ?? slot.querySelector("[data-fit]")?.getAttribute("data-fit") ?? "";
      seen.push(`${fit}|${[...slot.querySelectorAll("[data-banner-card] img")].map((i) => i.getAttribute("src")).join(",")}`);
    }
    expect(seen[0]).toContain("launch-01-introduction-no-button.png");
    expect(seen[0]).toContain("banner-images/b-0123456789abcdef0123456789abcdef.webp");
    expect(seen[0]!.startsWith("wide|")).toBe(true);
    expect(new Set(seen).size).toBe(1);
  });
  it.each(ROUTES)("INV-Y7 (S7)·INV-Y11 (S11): $name — 큰 배너 자리(main) 공개 읽기를 한 번, 소개 그림 다음 장이 그 배너(공개 저장소 그림 + 「광고」)", async ({ viewer, route }) => {
    db.viewer = viewer;
    await draw(route());
    expect(db.calls.filter((c) => c === "list_banners")).toHaveLength(1);
    expect(db.args).toEqual([{ p_slot: "main" }]);
    expect(host.querySelectorAll("[data-banner-slot]")).toHaveLength(1);
    const img = host.querySelector<HTMLImageElement>(
      'img[src="http://storage.test/storage/v1/object/public/banner-images/b-0123456789abcdef0123456789abcdef.webp"]',
    )!;
    expect(img).not.toBeNull();
    expect(img.getAttribute("alt")).toBe("하루님 생일 주간. 10월 20일까지 선물 받아요."); // INV-Y6: 그림 속 글자가 대체 글
    expect(img.nextElementSibling?.textContent).toBe("광고");
    expect(img.nextElementSibling?.hasAttribute("data-banner-tag")).toBe(true);
  });

  it.each(ROUTES)("INV-Y8 (S8b, 실패경로): $name — 보이는 배너 0장이면 소개 그림 한 장만", async ({ viewer, route }) => {
    db.viewer = viewer;
    db.banners = { data: [], error: null };
    await draw(route());
    expect(host.querySelector("main")).not.toBeNull();
    expect(host.querySelector("[data-banner-tag]")).toBeNull();
    expect(host.querySelectorAll("[data-banner-card]")).toHaveLength(1);
  });

  it.each(ROUTES)("INV-Y8 (실패경로): $name — 배너 읽기가 실패하거나 꼴이 달라도 페이지는 뜨고 소개 그림 한 장만", async ({ viewer, route }) => {
    db.viewer = viewer;
    for (const result of [{ data: null, error: { code: "PGRST202" } }, { data: [{ id: 1 }], error: null }]) {
      db.banners = result;
      await draw(route());
      expect(host.querySelector("main")).not.toBeNull();
      expect(host.querySelector("[data-banner-tag]")).toBeNull();
      expect(host.querySelectorAll("[data-banner-card]")).toHaveLength(1);
    }
  });
});

describe("크리에이터 찾기 — 메인 검색어(q)를 검색칸 처음 값으로", () => {
  // 상단 바에도 크리에이터 검색칸이 있다(로그인 전·후 같은 배치) — 찾기 화면 본문의 칸만 본다
  const searchBox = () => [...host.querySelectorAll<HTMLInputElement>('input[type="search"]')].find((el) => !el.closest("header"))!;
  it("q 가 있으면 앞뒤 공백을 떼고 검색칸에 넣는다", async () => {
    db.viewer = null;
    await draw(CreatorsRoute({ searchParams: Promise.resolve({ q: "  하루 " }) }));
    expect(searchBox().value).toBe("하루");
  });
  it("q 가 없으면 검색칸은 비어 있다", async () => {
    db.viewer = null;
    await draw(CreatorsRoute({ searchParams: Promise.resolve({}) }));
    expect(searchBox().value).toBe("");
  });
  it("q 가 여러 개면 첫 값만, 50자를 넘으면 50자까지만 넣는다", async () => {
    db.viewer = null;
    await draw(CreatorsRoute({ searchParams: Promise.resolve({ q: ["모모", "하루"] }) }));
    expect(searchBox().value).toBe("모모");
    act(() => root.unmount());
    root = createRoot(host);
    await draw(CreatorsRoute({ searchParams: Promise.resolve({ q: "가".repeat(80) }) }));
    expect(searchBox().value).toBe("가".repeat(50));
  });
});
