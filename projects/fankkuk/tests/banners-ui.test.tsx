import { act } from "react";
import { bannerKoreaToday } from "@/entities/banner/model/banner-rules";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/" }));
vi.mock("@/shared/api/supabase/server", () => ({ createRequestSupabase: vi.fn() }));
// 운영자 화면의 순서 바꾸기·올리기 — 브라우저 요청 대신 응답을 시험이 정한다
const api = vi.hoisted(() => ({ order: vi.fn(), send: vi.fn() }));
vi.mock("@/features/admin-banner-edit/api/banner-client", async (orig) => ({ ...(await orig<object>()), postBannerOrder: api.order, sendBanner: api.send }));

import type { AdminBanner, BannerView } from "@/entities/banner/model/banner";
import type { PublicPriceTable } from "@/entities/payment/model/price-table";
import { BannerForm, type BannerDraft } from "@/features/admin-banner-edit/ui/banner-form";
import { BannersPanel } from "@/widgets/admin-banners/ui/banners-panel";
import { CreatorSearchPage } from "@/widgets/creator-search/ui/creator-search-page";
import { mainBannerSlot } from "@/widgets/home/ui/banner-slots";
import type { HomeList } from "@/widgets/home/model/member-home";
import { LandingPage } from "@/widgets/home/ui/landing-page";
import { MemberHome } from "@/widgets/home/ui/member-home";

// 광고 배너 화면 (docs/specs/banners.md INV-Y6·Y7·Y8·Y11, S6·S6b·S7·S7b·S8b). 2026-12-08 부터 배너는 그림 + 「그림 속 글자」(대체 글)이고 자리(큰 배너·옆 세로 배너)가 있다.
// 큰 배너 칸(widgets/home banner-slots → 넘김 부품 → 배너 그림 부품)을 각 화면 부품에 실제로 넣어 그리고, 운영자 화면(표·양식·미리보기)을 그려 DOM 으로 본다.
// 넘김·멈춤(INV-Y9)·링크 갈래(INV-Y3)·옆 세로 배너는 main-banners-ui 시험이 본다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.order.mockReset();
  api.send.mockReset();
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const IMG = "http://storage.test/storage/v1/object/public/banner-images/b-0123456789abcdef0123456789abcdef.webp";
const banner = (over: Partial<BannerView> = {}): BannerView => ({ id: "11111111-1111-4111-8111-111111111111", altText: "하루님 생일 주간", link: "/about", isAd: false, imageUrl: IMG, ...over });

const draw = (node: React.ReactNode) => act(() => root.render(<>{node}</>));
/** 지금 가운데 장 */
const activeSlide = () => host.querySelector("[data-active]") ?? host.querySelector("[data-banner-slot]");

const PRICE = (priceKrw: number) => ({ priceKrw, revgiftPriceKrw: priceKrw, returnShippingKrw: 0 });
const PRICES: PublicPriceTable = { small: PRICE(6900), medium: PRICE(8900), large: PRICE(10900) };
/** 로그인 홈(`/`)의 빈 목록 — 배너 자리만 볼 때 */
const NO_ROWS: HomeList = { count: 0, rows: [], all: { href: "/me/actions", label: "지금 할 일 모두 보기" } };

/** 자리 — 각 화면에 큰 배너 칸을 넣어 그린다. before: 칸이 화면의 정해진 자리(손님 첫 화면은 바로가기 아래 · 로그인 홈은 역할별 구역 바로 아래 · 찾기는 본문 맨 위)에 있는지 */
const first = (slot: Element) => slot.previousElementSibling === null;
/** 첫 화면 띠 — 띠 자체이거나, 띠를 바로 안에 담은 상자(크리에이터 홈은 띠를 본문 기둥 상자로 한 겹 감쌌다) */
const isHero = (el: Element | null | undefined) =>
  el?.getAttribute("aria-labelledby") === "hero-title" || el?.querySelector(':scope > [aria-labelledby="hero-title"]') != null;
const afterHomeTiles = (slot: Element) => slot.parentElement?.previousElementSibling?.tagName === "UL" && isHero(slot.parentElement?.parentElement?.previousElementSibling);
/** 역할별 구역 바로 아래 — 구역 자체가 앞 형제이거나, 구역을 담은 첫 화면 띠(띠 > 기둥 > 구역, 2026-12-10)가 배너 기둥의 앞 형제 */
const isMember = (el: Element | null | undefined) => el?.getAttribute("aria-labelledby") === "hi" || el?.querySelector(':scope > * > [aria-labelledby="hi"]') != null;
const afterMemberSection = (slot: Element) =>
  isMember(slot.parentElement?.previousElementSibling) || (slot.parentElement?.previousElementSibling == null && isMember(slot.parentElement?.parentElement?.previousElementSibling));
const PLACES: { name: string; render: (slot: React.ReactNode) => React.ReactNode; before: (slot: Element) => boolean }[] = [
  {
    name: "메인 바로가기 아래",
    render: (slot) => <LandingPage prices={PRICES} newest={[]} looks={{}} notices={[]} banner={slot} />,
    before: afterHomeTiles,
  },
  // 로그인한 팬·크리에이터의 홈(`/`, 2026-12-09 옛 /home · /creator 를 합침) — 역할별 구역 바로 아래
  ...(["fan", "creator"] as const).map((role) => ({
    name: `로그인 홈(${role === "fan" ? "팬" : "크리에이터"}) 역할별 구역 아래`,
    render: (slot: React.ReactNode) => (
      <LandingPage prices={PRICES} newest={[]} looks={{}} notices={[]} banner={slot} top={<MemberHome role={role} nickname="별빛" stats={[]} todo={NO_ROWS} progress={NO_ROWS} />} />
    ),
    before: afterMemberSection,
  })),
  {
    name: "크리에이터 찾기 맨 위",
    render: (slot) => <CreatorSearchPage creators={[]} tagOptions={[]} followMode="login" banner={slot} />,
    before: (slot) => first(slot) && slot.nextElementSibling?.classList.contains("page-head") === true,
  },
];

describe("보이는 자리 (INV-Y7·Y8·Y11)", () => {
  it.each(PLACES)("INV-Y7 (S7): $name — 칸 하나, 소개 그림 다음 장이 켠 배너이고 그 그림 왼쪽 위에 「광고」", ({ render, before }) => {
    draw(render(mainBannerSlot([banner({ isAd: true })])));
    const slots = host.querySelectorAll("[data-banner-slot]");
    expect(slots).toHaveLength(1);
    expect(before(slots[0]!)).toBe(true);
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="다음 배너"]')!.click());
    const card = activeSlide()!.querySelector("[data-banner-card]")!;
    expect(card.querySelector("img")!.getAttribute("src")).toBe(IMG);
    expect(card.querySelector(":scope > [data-banner-tag]")?.textContent).toBe("광고");
  });

  it.each(PLACES)("INV-Y7 (S7b): $name — 끈 배너는 「광고」 꼬리표 없음", ({ render }) => {
    draw(render(mainBannerSlot([banner({ isAd: false })])));
    expect(host.querySelectorAll("[data-banner-card]").length).toBeGreaterThan(1);
    expect(host.querySelector("[data-banner-tag]")).toBeNull();
  });

  it.each(PLACES)("INV-Y8 (S8b, 실패경로): $name — 운영자 배너 0장(또는 읽지 못함)이면 소개 그림 한 장, 넘김 단추 없음", ({ render }) => {
    for (const rows of [[], null]) {
      draw(render(mainBannerSlot(rows)));
      expect(host.querySelectorAll("[data-banner-slot]")).toHaveLength(1);
      expect(host.querySelectorAll("[data-banner-card]")).toHaveLength(1);
      expect(host.querySelector("[data-banner-card] img")?.getAttribute("src")).toContain("introduction-no-button");
      expect(host.querySelector('button[aria-label="다음 배너"]')).toBeNull();
    }
  });

  it("INV-Y6 (S6): 그림 속 글자는 그림의 대체 글로만 — 칸 안의 보이는 글자는 「광고」 꼬리표뿐", () => {
    draw(mainBannerSlot([banner({ isAd: true })]));
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="다음 배너"]')!.click());
    const slide = activeSlide()!;
    expect(slide.querySelector("img")!.getAttribute("alt")).toBe("하루님 생일 주간");
    expect(slide.textContent).toBe("광고");
  });
});

const draft = (over: Partial<BannerDraft> = {}): BannerDraft => ({
  id: "11111111-1111-4111-8111-111111111111",
  slot: "main",
  altText: "하루님 생일 주간",
  link: "https://youtube.com/@haru",
  isAd: true,
  startsOn: "2026-10-14",
  endsOn: "2026-10-20",
  imageUrl: IMG,
  label: "큰 배너 1번",
  ...over,
});
const noop = () => {};
const setValue = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("운영자 양식 (INV-Y6·Y7·Y11)", () => {
  it("INV-Y7 (S7·S7b): 관리자 미리보기 — 그림 그대로 + 「크리에이터 광고」를 켜면 왼쪽 위 「광고」, 끄면 없음", () => {
    draw(<BannerForm editing={draft()} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    const preview = host.querySelector("[data-banner-preview]")!;
    expect(preview.querySelector("img")!.getAttribute("src")).toBe(IMG);
    expect(preview.querySelector("[data-banner-card] > [data-banner-tag]")?.textContent).toBe("광고");
    const box = host.querySelector<HTMLInputElement>("#banner-ad")!;
    act(() => box.click());
    expect(box.checked).toBe(false);
    expect(preview.querySelector("[data-banner-tag]")).toBeNull();
  });

  it("INV-Y6: 양식의 글 칸은 「그림 속 글자」 하나 — 제목·설명 칸이 없다. 나머지는 누르면 가는 곳·시작·끝(+자리·광고 표시)", () => {
    draw(<BannerForm editing={null} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    expect(host.querySelector("#banner-title, #banner-description")).toBeNull();
    expect([...host.querySelectorAll("textarea")].map((t) => t.id)).toEqual(["banner-alt"]);
    expect(host.querySelector('label[for="banner-alt"]')?.textContent).toBe("그림 속 글자");
    expect(document.getElementById(host.querySelector("#banner-alt")!.getAttribute("aria-describedby")!)?.textContent).toBe(
      "그림 안에 적힌 글을 그대로 적어 주세요. 화면 읽기 프로그램이 읽어 줍니다.",
    );
    const fields = () => [...host.querySelectorAll<HTMLInputElement>("input")].map((i) => i.id || `${i.type}:${i.value}`).sort();
    // 새 배너는 기간이 꺼진 채로 — 날짜 칸이 없다. 「기간 정하기」를 켜면 시작·끝이 나온다(2026-12-09 사용자)
    expect(fields()).toEqual(["banner-ad", "banner-image", "banner-link", "banner-period", "radio:main", "radio:side"].sort());
    act(() => host.querySelector<HTMLInputElement>("#banner-period")!.click());
    expect(fields()).toEqual(["banner-ad", "banner-ends", "banner-image", "banner-link", "banner-period", "banner-starts", "radio:main", "radio:side"].sort());
    expect(host.querySelector('label[for="banner-link"]')?.textContent).toBe("누르면 가는 곳 (선택)");
  });

  it("INV-Y11·Y6: 자리는 만들 때만 고른다 — 보낸 값에 고른 자리와 (다듬은) 그림 속 글자가 들어가고, 고칠 때는 자리 칸 없이 자리를 보내지 않는다", async () => {
    api.send.mockResolvedValue({ kind: "ok", body: { ok: true } });
    draw(<BannerForm editing={null} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    act(() => host.querySelector<HTMLInputElement>('input[type="radio"][value="side"]')!.click());
    act(() => host.querySelector<HTMLInputElement>("#banner-period")!.click());
    act(() => {
      setValue(host.querySelector<HTMLTextAreaElement>("#banner-alt")!, "  옆 배너 글  ");
      setValue(host.querySelector<HTMLInputElement>("#banner-link")!, "/about");
      setValue(host.querySelector<HTMLInputElement>("#banner-starts")!, "2026-12-08");
    });
    const file = new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });
    const fileInput = host.querySelector<HTMLInputElement>("#banner-image")!;
    Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
    act(() => fileInput.dispatchEvent(new Event("change", { bubbles: true })));
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send.mock.calls[0]![0]).toEqual({ id: null, slot: "side", altText: "  옆 배너 글  ", link: "/about", isAd: false, startsOn: "2026-12-08", endsOn: null });

    act(() => root.unmount());
    root = createRoot(host);
    draw(<BannerForm editing={draft({ slot: "side" })} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    expect(host.querySelector('input[type="radio"]')).toBeNull();
    expect(host.querySelector("[data-banner-form-slot]")?.textContent).toBe("옆 세로 배너");
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(api.send.mock.calls[1]![0]).toMatchObject({ id: draft().id, slot: null, altText: "하루님 생일 주간" });
  });

  it("기간 끄기(2026-12-09): 새 배너는 시작 = 오늘(한국 날짜)·끝 = 비움으로 보내고, 링크를 비워도 보낸다(INV-Y3 S3c — 서버가 null 로 저장)", async () => {
    api.send.mockResolvedValue({ kind: "ok", body: { ok: true } });
    draw(<BannerForm editing={null} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    expect(host.querySelector<HTMLInputElement>("#banner-period")!.checked).toBe(false);
    expect(host.querySelector("[data-banner-period]")).toBeNull();
    act(() => setValue(host.querySelector<HTMLTextAreaElement>("#banner-alt")!, "팬꾹 소개"));
    const file = new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });
    const fileInput = host.querySelector<HTMLInputElement>("#banner-image")!;
    Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
    act(() => fileInput.dispatchEvent(new Event("change", { bubbles: true })));
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send.mock.calls[0]![0]).toMatchObject({ link: "", startsOn: bannerKoreaToday(new Date()), endsOn: null });
  });

  it("기간 끄기: 걸려 있던 배너(끝 없음·이미 시작)를 고치면 꺼진 채로 열리고 원래 시작일을 그대로 보낸다 · 끝 날짜가 있으면 켜진 채로 연다 · 켜고 끄면 날짜 칸이 사라지고 끝은 비움", async () => {
    api.send.mockResolvedValue({ kind: "ok", body: { ok: true } });
    draw(<BannerForm editing={draft({ startsOn: "2026-10-01", endsOn: null })} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    expect(host.querySelector<HTMLInputElement>("#banner-period")!.checked).toBe(false);
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(api.send.mock.calls[0]![0]).toMatchObject({ startsOn: "2026-10-01", endsOn: null });

    act(() => root.unmount());
    root = createRoot(host);
    draw(<BannerForm editing={draft()} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    expect(host.querySelector<HTMLInputElement>("#banner-period")!.checked).toBe(true);
    expect(host.querySelector<HTMLInputElement>("#banner-ends")!.value).toBe("2026-10-20");
    act(() => host.querySelector<HTMLInputElement>("#banner-period")!.click());
    expect(host.querySelector("[data-banner-period]")).toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(api.send.mock.calls[1]![0]).toMatchObject({ startsOn: "2026-10-14", endsOn: null });
  });

  it("INV-Y6 (S6b, 실패경로): 그림 속 글자가 공백만·201자면 보내지 않고 그 칸에 문구", async () => {
    for (const alt of ["   ", "가".repeat(201)]) {
      api.send.mockReset();
      act(() => root.unmount());
      root = createRoot(host);
      draw(<BannerForm editing={draft()} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
      const box = host.querySelector<HTMLTextAreaElement>("#banner-alt")!;
      act(() => setValue(box, alt));
      await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
      expect(api.send).not.toHaveBeenCalled();
      expect(box.getAttribute("aria-invalid")).toBe("true");
      expect(host.querySelector("#banner-form-error")?.textContent).toContain("그림 속 글자를 1~200자로 적어 주세요.");
    }
  });

  it("미리보기: 그림이 없으면 같은 자리에 빈 칸(안내 글 없음)", () => {
    draw(<BannerForm editing={null} onStopEditing={noop} onSubmitStart={noop} onSaved={noop} />);
    const preview = host.querySelector("[data-banner-preview]")!;
    expect(preview.querySelector("[data-banner-image-empty]")).not.toBeNull();
    expect(preview.querySelector("img")).toBeNull();
    expect(preview.textContent).toBe("");
  });
});

describe("운영자 표 — 자리별 목록과 순서 (INV-Y8·Y11)", () => {
  const admin = (over: Partial<AdminBanner>): AdminBanner => ({
    id: "a1111111-1111-4111-8111-111111111111",
    slot: "main",
    altText: "하루님 생일 주간",
    link: "/about",
    isAd: false,
    imagePath: "b-0123456789abcdef0123456789abcdef.webp",
    sortOrder: 1,
    startsOn: "2026-10-01",
    endsOn: null,
    state: "live",
    ...over,
  });
  const m1 = admin({ id: "a1111111-1111-4111-8111-111111111111" });
  const s1 = admin({ id: "b2222222-2222-4222-8222-222222222222", slot: "side", isAd: true });
  const m2 = admin({ id: "c3333333-3333-4333-8333-333333333333", link: "https://youtube.com/@haru" });

  it("INV-Y11: 큰 배너·옆 세로 배너 두 표 — 배너는 자기 자리 표에만, 순번도 자리마다", () => {
    draw(<BannersPanel banners={[m1, s1, m2]} imageUrls={{}} />);
    const rowsOf = (slot: string) => [...host.querySelectorAll(`[data-banner-slot-table="${slot}"] tbody tr`)].map((r) => r.querySelector("td:nth-child(3)")?.textContent);
    expect(rowsOf("main")).toEqual(["/about", "https://youtube.com/@haru"]);
    expect(rowsOf("side")).toEqual(["광고/about"]);
    expect(host.querySelector('button[aria-label="옆 세로 배너 1번 고치기"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="큰 배너 2번 고치기"]')).not.toBeNull();
  });

  it("INV-Y8: 순서 바꾸기는 그 자리 안에서 — 그 자리의 id 만 자리 이름과 함께 보낸다. 새 목록이 올 때까지 순서 단추를 막아 둔다", async () => {
    api.order.mockResolvedValue({ kind: "ok", body: {} });
    draw(<BannersPanel banners={[m1, s1, m2]} imageUrls={{}} />);
    await act(async () => {
      host.querySelector<HTMLButtonElement>('button[aria-label="큰 배너 2번 위로 옮기기"]')!.click();
    });
    expect(api.order).toHaveBeenCalledWith("main", [m2.id, m1.id]);
    expect(host.querySelector('button[aria-label="큰 배너 1번 아래로 옮기기"]')?.getAttribute("aria-disabled")).toBe("true");
    draw(<BannersPanel banners={[m2, s1, m1]} imageUrls={{}} />);
    expect(host.querySelector('button[aria-label="큰 배너 1번 아래로 옮기기"]')?.getAttribute("aria-disabled")).toBe("false");
  });

  it("빈 자리는 「아직 올린 배너가 없어요.」", () => {
    draw(<BannersPanel banners={[m1]} imageUrls={{}} />);
    expect(host.querySelector('[data-banner-slot-table="side"] tbody')?.textContent).toBe("아직 올린 배너가 없어요.");
  });

  it("고치기를 누르면 양식이 그 배너로 — 제목은 「큰 배너 2번 고치기」, 자리는 바꿀 수 없다", () => {
    draw(<BannersPanel banners={[m1, s1, m2]} imageUrls={{}} />);
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="큰 배너 2번 고치기"]')!.click());
    expect(host.querySelector("#h-banner-form")?.textContent).toBe("큰 배너 2번 고치기");
    expect(host.querySelector<HTMLInputElement>("#banner-link")?.value).toBe("https://youtube.com/@haru");
    expect(host.querySelector('input[type="radio"]')).toBeNull();
  });
});
