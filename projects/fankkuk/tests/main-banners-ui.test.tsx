// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BannerView } from "@/entities/banner/model/banner";
import { mainBannerSlides, mainSlidesOf, sideBannerSlides, sideSlidesOf, type MainBannerSlide } from "@/widgets/home/model/main-banners";
import { mainBannerSlot, sideBannerSlot } from "@/widgets/home/ui/banner-slots";
import { MainBannerCarousel } from "@/widgets/home/ui/main-banner-carousel";
import { SideFloatBanner } from "@/widgets/home/ui/side-float-banner";

// 큰 배너 넘김 칸(home.md 요소 3·`banner-single`)과 옆에 떠 있는 세로 배너(요소 9·`float-hidden`). 실제로 그려 DOM 으로 본다.
// 장은 운영자 배너(DB, docs/specs/banners.md INV-Y6·Y7·Y8·Y9·Y11) + 큰 배너의 고정 소개 그림.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const slide = (i: number, extra: Partial<MainBannerSlide> = {}): MainBannerSlide => ({
  id: `s${i}`,
  src: `/images/s${i}.webp`,
  width: 1760,
  height: 587,
  alt: `배너 ${i}`,
  href: `/p${i}`,
  ...extra,
});

/** 화면 조건 — wide: 폭 1400 이상, reduce: 움직임 줄이기 */
function stubMedia({ wide = false, reduce = false }: { wide?: boolean; reduce?: boolean }) {
  vi.stubGlobal(
    "matchMedia",
    (q: string) =>
      ({
        matches: q.includes("1400") ? wide : q.includes("reduce") ? reduce : false,
        media: q,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
}

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  sessionStorage.clear();
});
const draw = (node: React.ReactNode) => act(() => root.render(node));
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

const dbBanner = (i: number, over: Partial<BannerView> = {}): BannerView => ({
  id: `${i}1111111-1111-4111-8111-111111111111`,
  altText: `하루님 생일 주간 ${i}`,
  link: `/p${i}`,
  isAd: false,
  imageUrl: `http://storage.test/storage/v1/object/public/banner-images/b-${String(i).repeat(32)}.webp`,
  ...over,
});

describe("장 목록 — 소개 그림 고정 첫 장 + 운영자 배너(INV-Y6·Y8)", () => {
  it("INV-Y8: 큰 배너는 소개 그림이 늘 첫 장, 그 뒤에 받은 순서 그대로. 못 읽었거나(null) 0장이면 소개 그림 한 장", () => {
    const slides = mainSlidesOf([dbBanner(1), dbBanner(2)]);
    expect(slides.map((x) => x.id)).toEqual(["fankkuk-introduction", dbBanner(1).id, dbBanner(2).id]);
    expect(slides[0]!.src).toBe("/images/banners/launch-01-introduction-no-button.webp");
    expect(slides[1]!.src).toBe(dbBanner(1).imageUrl);
    for (const rows of [null, []]) expect(mainSlidesOf(rows).map((x) => x.id)).toEqual(["fankkuk-introduction"]);
    // 메인 라우트가 아직 부르는 옛 이름 — 소개 그림 한 장, 옆은 0장(임시 그림·광고 예시 장은 없다, 개발 서버도 같다)
    for (const NODE_ENV of ["development", "production"]) {
      expect(mainBannerSlides({ NODE_ENV }).map((x) => x.id)).toEqual(["fankkuk-introduction"]);
      expect(sideBannerSlides({ NODE_ENV })).toEqual([]);
    }
  });

  it("INV-Y6 (S6): 대체 글은 운영자가 적은 「그림 속 글자」 그대로(순번 이름 없음). 소개 그림은 코드에 적힌 대체 글", () => {
    const main = mainSlidesOf([dbBanner(1), dbBanner(2)]);
    expect(main.map((x) => x.alt)).toEqual([main[0]!.alt, "하루님 생일 주간 1", "하루님 생일 주간 2"]);
    expect(main[0]!.alt).toContain("팬의 마음을, 크리에이터에게.");
    expect(sideSlidesOf([dbBanner(1), dbBanner(2)]).map((x) => x.alt)).toEqual(["하루님 생일 주간 1", "하루님 생일 주간 2"]);
  });

  it("INV-Y6 (S6): 「<b>x</b>」 는 태그로 해석되지 않고 그림의 대체 글 속성에 글자 그대로 — 화면에 글자로 보이지 않는다", () => {
    draw(mainBannerSlot([dbBanner(1, { altText: "<b>x</b>" })]));
    act(() => button("다음 배너").click());
    const img = host.querySelector("[data-active] img")!;
    expect(img.getAttribute("alt")).toBe("<b>x</b>");
    expect(host.querySelector("b")).toBeNull();
    expect(host.querySelector("[data-active]")!.textContent).not.toContain("x");
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sideSlidesOf([dbBanner(1, { altText: "<b>x</b>" })])} />);
    expect(host.querySelector("aside img")!.getAttribute("alt")).toBe("<b>x</b>");
    expect(host.querySelector("aside b")).toBeNull();
  });

  it("INV-Y4: 장 크기는 자리 크기(큰 배너 3:1, 옆 916:1717)", () => {
    for (const x of mainSlidesOf([dbBanner(1)])) expect(Math.abs(x.width / x.height - 3)).toBeLessThan(0.01);
    for (const x of sideSlidesOf([dbBanner(1)])) expect(Math.abs(x.width / x.height - 916 / 1717)).toBeLessThan(0.01);
  });
});

describe("「광고」 꼬리표와 링크 갈래 (INV-Y7·Y3)", () => {
  const tagOf = (el: Element) => el.querySelector("[data-banner-card] > [data-banner-tag]");

  it("INV-Y7 (S7·S7b): 큰 배너 — 켠 장만 그림 왼쪽 위 「광고」, 끈 장·소개 그림은 없음", () => {
    draw(mainBannerSlot([dbBanner(1, { isAd: true }), dbBanner(2, { isAd: false })]));
    const groups = [...host.querySelectorAll('[aria-roledescription="슬라이드"]')].slice(0, 3); // 세 벌 중 첫 벌
    expect(groups.map((g) => tagOf(g)?.textContent ?? null)).toEqual([null, "광고", null]);
    // 꼬리표는 그림과 같은 묶음 안(그림 위에 얹힘)
    expect(tagOf(groups[1]!)!.previousElementSibling?.tagName).toBe("IMG");
  });

  it("INV-Y7 (S7·S7b): 옆 세로 배너 — 켠 장만 「광고」", () => {
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sideSlidesOf([dbBanner(1, { isAd: true }), dbBanner(2)])} />);
    const cards = [...host.querySelectorAll("aside [data-banner-card]")];
    expect(cards.map((c) => c.querySelector("[data-banner-tag]")?.textContent ?? null)).toEqual(["광고", null]);
  });

  it("INV-Y3 (S3): 큰 배너 — /about 은 같은 탭, https 주소는 새 탭 + noopener noreferrer", () => {
    draw(<MainBannerCarousel slides={mainSlidesOf([dbBanner(1, { link: "https://youtube.com/@haru" })])} />);
    const first = host.querySelector("[data-active] a")!;
    expect(first.getAttribute("href")).toBe("/about");
    expect(first.hasAttribute("target")).toBe(false);
    expect(first.getAttribute("rel")).toBeNull();
    act(() => button("다음 배너").click());
    const ext = host.querySelector("[data-active] a")!;
    expect(ext.getAttribute("href")).toBe("https://youtube.com/@haru");
    expect(ext.getAttribute("target")).toBe("_blank");
    expect(ext.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("INV-Y3 (S3): 옆 세로 배너 — https 는 새 탭 + noopener noreferrer, /about 은 같은 탭", () => {
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sideSlidesOf([dbBanner(1, { link: "https://youtube.com/@haru" }), dbBanner(2, { link: "/about" })])} />);
    const links = [...host.querySelectorAll<HTMLAnchorElement>("aside a")];
    expect(links.map((l) => [l.getAttribute("href"), l.getAttribute("target"), l.getAttribute("rel")])).toEqual([
      ["https://youtube.com/@haru", "_blank", "noopener noreferrer"],
      ["/about", null, null],
    ]);
  });

  it("INV-Y3 (실패경로): 규칙 밖 주소(javascript:·//다른곳·http:)는 링크 없이 그림만 — 그리는 부품이 다시 가른다", () => {
    for (const link of ["javascript:alert(1)", "//evil.com", "http://a.com"]) {
      draw(<MainBannerCarousel slides={[slide(1, { href: link }), slide(2)]} />);
      expect(host.querySelector("[data-active] a")).toBeNull();
      expect(host.querySelector("[data-active] img")).not.toBeNull();
    }
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sideSlidesOf([dbBanner(1, { link: "javascript:alert(1)" })])} />);
    expect(host.querySelector("aside a")).toBeNull();
    expect(host.querySelector("aside img")).not.toBeNull();
  });

  it("INV-Y8 (S8b, 실패경로): 옆 세로 배너 0장(또는 못 읽음)이면 칸이 없다. 큰 배너 칸은 소개 그림 한 장", () => {
    stubMedia({ wide: true });
    for (const rows of [[], null]) {
      expect(sideBannerSlot(rows)).toBeNull();
      draw(mainBannerSlot(rows));
      expect(host.querySelectorAll("[data-banner-slot]")).toHaveLength(1);
      expect(host.querySelectorAll("[data-banner-card]")).toHaveLength(1);
      expect(host.querySelector("img")!.getAttribute("src")).toContain("introduction-no-button");
      expect(host.querySelector("aside")).toBeNull();
    }
    draw(<>{sideBannerSlot([dbBanner(1)])}</>);
    expect(host.querySelector("aside")).not.toBeNull();
  });

  it("본문 기둥 폭(column)과 넓은 칸(wide) — 라우트 칸 함수의 기본은 column", () => {
    draw(mainBannerSlot([dbBanner(1)]));
    expect(host.querySelector("[data-banner-slot]")!.getAttribute("data-fit")).toBe("column");
    draw(mainBannerSlot([dbBanner(1)], "wide"));
    expect(host.querySelector("[data-banner-slot]")!.getAttribute("data-fit")).toBe("wide");
  });
});

describe("배너 넘김 칸(요소 3)", () => {
  const current = () => host.querySelector("[data-active]")!.getAttribute("aria-label");
  const dots = () => [...host.querySelectorAll<HTMLButtonElement>("button[aria-label$='번째 배너 보기']")];

  it("여러 장 — 「캐러셀」 묶음, 가운데 장 하나만 읽히고 Tab 에 들어간다. 점은 장 수만큼, 지금 장만 aria-current", () => {
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    const region = host.querySelector("section")!;
    expect(region.getAttribute("aria-roledescription")).toBe("캐러셀");
    expect(region.getAttribute("aria-label")).toBe("팬꾹 안내 배너");
    const active = host.querySelectorAll("[data-active]");
    expect(active).toHaveLength(1);
    expect(active[0]!.getAttribute("aria-label")).toBe("1 / 3");
    expect(active[0]!.hasAttribute("aria-hidden")).toBe(false);
    expect(active[0]!.querySelector("a")!.hasAttribute("tabindex")).toBe(false);
    const others = [...host.querySelectorAll('[aria-roledescription="슬라이드"]:not([data-active])')];
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((s) => s.getAttribute("aria-hidden") === "true" && s.querySelector("a")!.getAttribute("tabindex") === "-1")).toBe(true);
    expect(dots().map((d) => d.getAttribute("aria-current"))).toEqual(["true", null, null]);
    expect(button("이전 배너")).not.toBeNull();
    expect(button("다음 배너")).not.toBeNull();
  });

  it("끝없이 이어진다 — 첫 장에서 「이전」은 마지막 장, 마지막에서 「다음」은 첫 장. 넘긴 뒤에도 가운데 장은 하나다", () => {
    vi.useFakeTimers();
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    act(() => button("이전 배너").click());
    act(() => vi.advanceTimersByTime(600));
    expect(current()).toBe("3 / 3");
    expect(dots().map((d) => d.getAttribute("aria-current"))).toEqual([null, null, "true"]);
    act(() => button("다음 배너").click());
    act(() => vi.advanceTimersByTime(600));
    expect(current()).toBe("1 / 3");
    act(() => button("다음 배너").click());
    act(() => vi.advanceTimersByTime(600));
    expect(current()).toBe("2 / 3");
    expect(host.querySelectorAll("[data-active]")).toHaveLength(1);
  });

  it("한 방향으로 장 수보다 많이 넘겨도 가운데 장은 하나 — 넘김이 끝날 때마다 가운데 벌로 되돌아온다", () => {
    vi.useFakeTimers();
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    for (let k = 0; k < 7; k++) {
      act(() => button("이전 배너").click());
      act(() => vi.advanceTimersByTime(600));
    }
    // 7번 뒤로 = 3장 기준 1장 뒤로 → 3번째 장
    expect(host.querySelectorAll("[data-active]")).toHaveLength(1);
    expect(current()).toBe("3 / 3");
    for (let k = 0; k < 8; k++) {
      act(() => button("다음 배너").click());
      act(() => vi.advanceTimersByTime(600));
    }
    expect(host.querySelectorAll("[data-active]")).toHaveLength(1);
    expect(current()).toBe("2 / 3");
  });

  it("점을 누르면 그 장으로, 넘기는 중에는 다시 눌러도 한 장만 간다", () => {
    vi.useFakeTimers();
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    act(() => dots()[2]!.click());
    expect(current()).toBe("3 / 3");
    act(() => button("다음 배너").click()); // 아직 넘기는 중 — 무시
    expect(current()).toBe("3 / 3");
    act(() => vi.advanceTimersByTime(600));
    act(() => button("다음 배너").click());
    expect(current()).toBe("1 / 3");
  });

  it("엿보는 옆 장을 누르면 링크로 가지 않고 그 장이 가운데로 온다", () => {
    vi.useFakeTimers();
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    const right = host.querySelector("[data-active]")!.nextElementSibling!;
    const link = right.querySelector("a")!;
    const e = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => {
      link.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
    expect(current()).toBe("2 / 3");
  });

  it("움직임 줄이기면 넘김 움직임 없이 바로 옮긴다(12-9)", () => {
    stubMedia({ reduce: true });
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    act(() => button("다음 배너").click());
    expect(current()).toBe("2 / 3");
    expect(host.querySelector("[data-animate]")).toBeNull();
  });

  it("한 장뿐이면(banner-single) 화살표·점·「캐러셀」 없이 그 장 하나, 0장이면 아무것도 없다", () => {
    draw(<MainBannerCarousel slides={[slide(1)]} />);
    expect(host.querySelectorAll("button")).toHaveLength(0);
    expect(host.querySelector("[aria-roledescription]")).toBeNull();
    expect(host.querySelectorAll("img")).toHaveLength(1);
    expect(host.querySelector("a")!.getAttribute("href")).toBe("/p1");
    draw(<MainBannerCarousel slides={[]} />);
    expect(host.innerHTML).toBe("");
  });

  it("링크 없는 장은 그림만 — 누를 곳이 없다", () => {
    draw(<MainBannerCarousel slides={[slide(1, { href: undefined }), slide(2)]} />);
    const active = host.querySelector("[data-active]")!;
    expect(active.querySelector("a")).toBeNull();
    expect(active.querySelector("img")!.getAttribute("alt")).toBe("배너 1");
  });
});

describe("옆에 떠 있는 세로 배너(요소 9)", () => {
  const sides = [slide(1, { href: undefined }), slide(2, { href: undefined }), slide(3, { href: undefined }), slide(4, { href: undefined })];
  const count = () => host.querySelector("aside span[aria-live]")?.textContent;

  it("폭 1400 미만이거나 장이 0개면 그리지 않는다(float-hidden)", () => {
    draw(<SideFloatBanner slides={sides} />);
    expect(host.innerHTML).toBe(""); // matchMedia 없음 = 폭을 모름 — 그리지 않는다
    stubMedia({ wide: false });
    draw(<SideFloatBanner slides={sides} />);
    expect(host.innerHTML).toBe("");
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={[]} />);
    expect(host.innerHTML).toBe("");
  });

  it("INV-Y9 (S9): 3.5초마다 다음 장 — 멈춤 단추로 멈추고, 이전·다음은 끝에서 이어진다(10-4)", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides} />);
    expect(host.querySelector("aside")!.getAttribute("aria-label")).toBe("알림 배너");
    expect(count()).toBe("1/4");
    expect([...host.querySelectorAll("aside [data-banner-card]")].filter((c) => !(c.parentElement as HTMLElement).hidden)).toHaveLength(1);
    act(() => vi.advanceTimersByTime(3500));
    expect(count()).toBe("2/4");
    act(() => button("자동 넘김 멈추기").click());
    act(() => vi.advanceTimersByTime(10000));
    expect(count()).toBe("2/4");
    expect(button("자동 넘김 켜기")).not.toBeNull();
    act(() => button("이전 배너").click());
    act(() => button("이전 배너").click());
    expect(count()).toBe("4/4");
    act(() => button("다음 배너").click());
    expect(count()).toBe("1/4");
  });

  it("INV-Y9 (실패경로): 초점이 들어와 있는 동안은 넘기지 않는다", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides} />);
    act(() => button("다음 배너").focus());
    act(() => vi.advanceTimersByTime(10000));
    expect(count()).toBe("1/4");
  });

  it("INV-Y9 (S9b, 실패경로): 움직임 줄이기면 멈춘 채로 시작한다", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true, reduce: true });
    draw(<SideFloatBanner slides={sides} />);
    expect(button("자동 넘김 켜기")).not.toBeNull();
    act(() => vi.advanceTimersByTime(10000));
    expect(count()).toBe("1/4");
  });

  it("접기 「−」 → 52 선물 단추, 초점은 펼치기 단추로. 탭을 닫기 전까지 기억하고 펼치면 지운다", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides} />);
    act(() => button("배너 접기").click());
    const open = button("배너 펼치기");
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(open);
    expect(host.querySelector("aside img[alt='배너 1']")).toBeNull();
    expect(sessionStorage.getItem("fankkuk:float-banner-min")).toBe("1");
    act(() => root.unmount());
    root = createRoot(host);
    draw(<SideFloatBanner slides={sides} />);
    expect(button("배너 펼치기")).not.toBeNull();
    act(() => button("배너 펼치기").click());
    expect(document.activeElement).toBe(button("배너 접기"));
    expect(sessionStorage.getItem("fankkuk:float-banner-min")).toBeNull();
  });

  it("한 장이면 넘김 단추 줄이 없다", () => {
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides.slice(0, 1)} />);
    expect(host.querySelector("aside")).not.toBeNull();
    expect(button("다음 배너")).toBeNull();
    expect(button("배너 접기")).not.toBeNull();
  });
});

describe("큰 배너 자동 넘김 — 7초(2026-12-09 사용자 「7초에 한번씩」) · 멈춤(design-prompt 10-4·12-9)", () => {
  const currentDot = () => host.querySelector('button[aria-current="true"]')?.getAttribute("aria-label");

  it("7초가 지나면 다음 장으로, 7초 전에는 그대로", () => {
    vi.useFakeTimers();
    stubMedia({});
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    expect(currentDot()).toBe("1번째 배너 보기");
    act(() => vi.advanceTimersByTime(6900));
    expect(currentDot()).toBe("1번째 배너 보기");
    act(() => vi.advanceTimersByTime(100));
    expect(currentDot()).toBe("2번째 배너 보기");
  });

  it("멈춤 단추를 누르면 넘어가지 않고, 다시 누르면 다시 넘어간다", () => {
    vi.useFakeTimers();
    stubMedia({});
    draw(<MainBannerCarousel slides={[slide(1), slide(2), slide(3)]} />);
    act(() => button("자동 넘김 멈추기").click());
    // 단추에 초점이 남아 있으면 그것만으로도 멈춘다 — 초점과 상관없이 멈춤 단추 상태만 본다
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    act(() => vi.advanceTimersByTime(21000));
    expect(currentDot()).toBe("1번째 배너 보기");
    act(() => button("자동 넘김 다시 시작").click());
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    act(() => vi.advanceTimersByTime(7000));
    expect(currentDot()).toBe("2번째 배너 보기");
  });

  it("움직임 줄이기면 처음부터 멈춤, 한 장이면 멈춤 단추도 없다", () => {
    vi.useFakeTimers();
    stubMedia({ reduce: true });
    draw(<MainBannerCarousel slides={[slide(1), slide(2)]} />);
    expect(button("자동 넘김 다시 시작")).not.toBeNull();
    act(() => vi.advanceTimersByTime(14000));
    expect(currentDot()).toBe("1번째 배너 보기");
    draw(<MainBannerCarousel slides={[slide(1)]} />);
    expect(button("자동 넘김 멈추기")).toBeNull();
    expect(button("자동 넘김 다시 시작")).toBeNull();
  });
});
