// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mainBannerSlides, sideBannerSlides, type MainBannerSlide } from "@/widgets/home/model/main-banners";
import { MainBannerCarousel } from "@/widgets/home/ui/main-banner-carousel";
import { SideFloatBanner } from "@/widgets/home/ui/side-float-banner";

// 메인(`/`) 배너 넘김 칸(home.md 요소 3·`banner-single`)과 옆에 떠 있는 세로 배너(요소 9·`float-hidden`). 실제로 그려 DOM 으로 본다.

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

describe("장 목록 — 임시 그림, 광고 예시는 개발 서버에서만(2026-12-07 d1 ③)", () => {
  it("운영 빌드는 표본 광고 장을 뺀다 — 큰 배너 8 → 7장, 옆 배너 4 → 0장(float-hidden)", () => {
    const dev = mainBannerSlides({ NODE_ENV: "development" });
    const prod = mainBannerSlides({ NODE_ENV: "production" });
    expect(dev).toHaveLength(8);
    expect(prod).toHaveLength(7);
    expect(prod.some((s) => s.sample)).toBe(false);
    expect(dev.filter((s) => s.sample).map((s) => s.alt.startsWith("광고."))).toEqual([true]);
    expect(sideBannerSlides({ NODE_ENV: "development" })).toHaveLength(4);
    expect(sideBannerSlides({ NODE_ENV: "production" })).toEqual([]);
  });

  it("1번 장은 지금 소개 그림(명세 결정 ④), 모든 장이 3:1 이고 표본 광고 장에는 링크가 없다", () => {
    const all = mainBannerSlides({ NODE_ENV: "development" });
    expect(all[0]!.src).toBe("/images/banners/launch-01-introduction-no-button.png");
    for (const s of all) expect(Math.abs(s.width / s.height - 3)).toBeLessThan(0.01);
    for (const s of all.filter((x) => x.sample)) expect(s.href).toBeUndefined();
    expect(all.every((s) => s.alt.length > 0)).toBe(true);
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

  it("링크 없는 장(표본 광고)은 그림만 — 누를 곳이 없다", () => {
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

  it("3.5초마다 다음 장 — 멈춤 단추로 멈추고, 이전·다음은 끝에서 이어진다(10-4)", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides} />);
    expect(host.querySelector("aside")!.getAttribute("aria-label")).toBe("알림 배너");
    expect(count()).toBe("1/4");
    expect([...host.querySelectorAll("aside img")].filter((i) => !(i as HTMLImageElement).hidden)).toHaveLength(1);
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

  it("초점이 들어와 있는 동안은 넘기지 않는다", () => {
    vi.useFakeTimers();
    stubMedia({ wide: true });
    draw(<SideFloatBanner slides={sides} />);
    act(() => button("다음 배너").focus());
    act(() => vi.advanceTimersByTime(10000));
    expect(count()).toBe("1/4");
  });

  it("움직임 줄이기면 멈춘 채로 시작한다", () => {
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
