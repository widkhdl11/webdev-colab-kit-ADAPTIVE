import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CreatorHead, type CreatorHeadProps } from "./creator-head";
import { FandomBadge } from "./fandom-badge";
import s from "./creator-head.module.css";
import { badgeBorderOf, badgeInkOf, THEME_COLORS, type ThemeColor } from "../model/creator-color";

// 크리에이터 머리·팬덤 뱃지가 테마 색을 어디에 쓰는가 (creator-link INV-E13·E14, design-rules 17절).

function dom(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body;
}

const base: CreatorHeadProps = {
  name: "하루",
  nameAs: "h1",
  intro: "느긋한 방송",
  photoUrl: null,
  backgroundUrl: null,
  colors: { personal: null },
  fanName: "달빛지기",
  symbolUrl: null,
  label: "내 프로필",
};

describe("크리에이터 머리 — 사진이 없으면 기본 얼굴(2026-11-12 결정)", () => {
  it("사진이 없으면 첫 글자 대신 고양이 얼굴 그림, 사진이 있으면 그 사진", () => {
    const none = dom(renderToStaticMarkup(<CreatorHead {...base} />)).querySelector("[data-avatar]")!;
    expect(none.querySelector("img")?.getAttribute("src")).toBe("/img/default-face/cat-silhouette.webp");
    expect(none.textContent).toBe("");
    const withPhoto = dom(renderToStaticMarkup(<CreatorHead {...base} photoUrl="http://photo.test/a.webp" />)).querySelector("[data-avatar]")!;
    expect(withPhoto.querySelector("img")?.getAttribute("src")).toBe("http://photo.test/a.webp");
  });
});

describe("크리에이터 머리 — 테마 색은 띠·사진 테두리·팬덤 뱃지 (INV-E13)", () => {
  it("INV-E13 S12: 테마 색 #DCEBFF 는 머리(띠·테두리가 읽는 변수)와 뱃지 면에 같이 쓰인다", () => {
    const host = dom(renderToStaticMarkup(<CreatorHead {...base} colors={{ personal: "#DCEBFF" }} />));
    const head = host.querySelector<HTMLElement>("[data-creator-head]");
    const badge = host.querySelector<HTMLElement>("[data-fandom-badge]");
    expect(head?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(head?.classList.contains(s.tinted)).toBe(true);
    expect(badge?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(badge?.classList.contains(s.fbTheme)).toBe(true);
    expect(badge?.textContent).toBe("달빛지기");
    expect(host.querySelector("h1")?.textContent).toBe("하루");
  });

  it("INV-E13 (실패경로): 꼴이 틀린 값(소문자·스타일 문장)은 스타일에 들어가지 않는다 — 기본 모양으로 그린다", () => {
    for (const bad of ["#dcebff", "#DCEBFF; background:url(x)"]) {
      const html = renderToStaticMarkup(<CreatorHead {...base} colors={{ personal: bad as ThemeColor }} />);
      expect(html, bad).not.toContain("url(x)");
      expect(html, bad).not.toContain("#dcebff");
      const host = dom(html);
      expect(host.querySelector<HTMLElement>("[data-creator-head]")?.classList.contains(s.tinted), bad).toBe(false);
      expect(host.querySelector<HTMLElement>("[data-fandom-badge]")?.classList.contains(s.fbTheme), bad).toBe(false);
    }
  });

  it("INV-E13: 팬덤 이름이 없으면 뱃지를 그리지 않는다", () => {
    const host = dom(renderToStaticMarkup(<CreatorHead {...base} fanName="" colors={{ personal: "#DCEBFF" }} />));
    expect(host.querySelector("[data-fandom-badge]")).toBeNull();
  });
});

describe("팬덤 뱃지 — 면 테마 색 · 테두리 #1F2937 22% · 글자 검정·흰색 중 대비가 큰 쪽 (INV-E14)", () => {
  it("INV-E14 S13: 8색과 진한 색 각각 테마 모양(.fbTheme)에 면 = 그 색, 테두리 = 그 색 + #1F2937 22%, 글자 변수 = 검정·흰색 중 대비가 큰 쪽", () => {
    for (const c of [...THEME_COLORS, "#2B4C9B"] as const) {
      const badge = dom(renderToStaticMarkup(<FandomBadge name="달빛지기" symbolUrl={null} themeColor={c} />)).querySelector<HTMLElement>("[data-fandom-badge]");
      expect(badge?.classList.contains(s.fbTheme), c).toBe(true);
      expect(badge?.style.getPropertyValue("--personal"), c).toBe(c);
      expect(badge?.style.getPropertyValue("--personal-line"), c).toBe(badgeBorderOf(c));
      expect(badge?.style.getPropertyValue("--personal-ink"), c).toBe(badgeInkOf(c));
      expect(badge?.style.getPropertyValue("color"), c).toBe("");
    }
    const dark = dom(renderToStaticMarkup(<FandomBadge name="달빛지기" symbolUrl={null} themeColor="#2B4C9B" />)).querySelector<HTMLElement>("[data-fandom-badge]");
    expect(dark?.style.getPropertyValue("--personal-ink")).toBe("#FFFFFF");
  });

  it("INV-E14 (실패경로): 테마 색이 없거나 꼴이 틀리면 테마 모양이 붙지 않는다 — 사이트 기본 뱃지", () => {
    for (const c of [null, "#dcebff", "#12345", "red"]) {
      const badge = dom(renderToStaticMarkup(<FandomBadge name="달빛지기" symbolUrl={null} themeColor={c as ThemeColor | null} />)).querySelector<HTMLElement>("[data-fandom-badge]");
      expect(badge?.classList.contains(s.fbTheme), String(c)).toBe(false);
      expect(badge?.getAttribute("style") ?? "", String(c)).toBe("");
    }
  });

  it("INV-E14: 크리에이터 머리 안의 뱃지와 따로 그린 큰 뱃지(미리보기)가 같은 색 모양이다", () => {
    const inHead = dom(renderToStaticMarkup(<CreatorHead {...base} colors={{ personal: "#FFF1B8" }} />)).querySelector<HTMLElement>("[data-fandom-badge]");
    const alone = dom(renderToStaticMarkup(<FandomBadge name="달빛지기" symbolUrl={null} themeColor="#FFF1B8" size="large" />)).querySelector<HTMLElement>("[data-fandom-badge]");
    for (const badge of [inHead, alone]) {
      expect(badge?.classList.contains(s.fbTheme)).toBe(true);
      expect(badge?.style.getPropertyValue("--personal")).toBe("#FFF1B8");
    }
  });
});
