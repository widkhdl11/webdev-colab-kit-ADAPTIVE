import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_CARD_LOOK } from "../model/card-look";
import { type ThemeColor } from "../model/creator-color";
import { CreatorCardActions, CreatorCardFoot, CreatorCardHead, CreatorCardLine, CreatorCardMineRow } from "./creator-card-head";
import { CreatorCardTags, fitChipCount } from "./creator-card-tags";

// 크리에이터 카드 v28(design-rules 17절, DECISIONS 2026-10-18) — 값이 없어도 줄 자리가 남고, 넘치는 칩은 「+N」.

function dom(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body;
}

describe("칩 줄에 들어가는 칩 수", () => {
  it("다 들어가면 전부 — 「+N」 자리를 남기지 않는다", () => {
    // 50 + 6 + 50 = 106
    expect(fitChipCount([50, 50], 30, 106, 6)).toEqual({ count: 2, squeeze: false });
  });

  it("넘치면 「+N」 자리를 남기고 앞에서부터 들어가는 만큼", () => {
    // 칩 셋 = 50+6+50+6+50 = 162 > 120. 「+N」 30 + 6 + 50 = 86, + 6 + 50 = 142 > 120 → 1개
    expect(fitChipCount([50, 50, 50], 30, 120, 6)).toEqual({ count: 1, squeeze: false });
  });

  it("첫 칩부터 안 들어가면 「+N」만 남기지 않고 첫 칩 하나를 줄여서(말줄임) 보인다", () => {
    expect(fitChipCount([200, 40], 30, 100, 6)).toEqual({ count: 1, squeeze: true });
  });

  it("칩 하나가 줄보다 넓으면 「+1」이 아니라 그 칩 하나를 줄여서 보인다", () => {
    expect(fitChipCount([200], 30, 100, 6)).toEqual({ count: 1, squeeze: true });
  });

  it("칩이 없으면 0개", () => {
    expect(fitChipCount([], 30, 100, 6)).toEqual({ count: 0, squeeze: false });
  });
});

describe("크리에이터 카드 v28 — 사진 왼쪽 + 이름 줄·뱃지 줄, 하단 줄 (design-rules 17절)", () => {
  const head = (fanName: string | null, personal: string | null = null, href: string | null = "/c/dawn", backgroundUrl: string | null = null) =>
    dom(
      renderToStaticMarkup(
        <CreatorCardHead
          name="새벽달빛라디오하루별이야하루별이달빛방송"
          href={href}
          look={{ ...NO_CARD_LOOK, fanName, backgroundUrl }}
          colors={{ personal: personal as ThemeColor | null }}
          faceTone="#dcd3f6"
        />,
      ),
    );

  it("이름 링크는 전체 이름을 title 로 갖는다(말줄임 대비) · 주소가 없으면(설정 미리보기) 링크 없이 이름만", () => {
    const a = head(null).querySelector("a");
    expect(a?.getAttribute("title")).toBe("새벽달빛라디오하루별이야하루별이달빛방송");
    expect(a?.getAttribute("href")).toBe("/c/dawn");
    const preview = head(null, null, null);
    expect(preview.querySelector("a")).toBeNull();
    expect(preview.querySelector("[title]")?.textContent).toBe("새벽달빛라디오하루별이야하루별이달빛방송");
  });

  it("팬덤 뱃지는 이름 아래 자기 줄 — 이름 줄과 나눠서 긴 이름이 뱃지를 밀어내지 않는다, 사진은 두 줄 앞", () => {
    const host = head("달빛지기");
    const badge = host.querySelector("[data-fandom-badge]");
    expect(badge?.textContent).toBe("달빛지기");
    const badgeRow = badge?.parentElement;
    // 뱃지 줄에는 뱃지뿐, 바로 위 형제가 이름 줄(링크 하나)
    expect(badgeRow?.children.length).toBe(1);
    const nameRow = badgeRow?.previousElementSibling;
    expect(nameRow?.querySelector("a")?.textContent).toBe(nameRow?.textContent);
    expect(nameRow?.contains(badge ?? null)).toBe(false);
    // 두 줄을 감싼 칸 바로 앞이 사진
    expect(badgeRow?.parentElement?.previousElementSibling?.classList.contains("face")).toBe(true);
    // 뱃지가 없어도 뱃지 줄 자리는 남는다(카드 높이를 같게)
    const empty = head(null);
    expect(empty.querySelector("[data-fandom-badge]")).toBeNull();
    expect(empty.querySelector("a")?.parentElement?.nextElementSibling?.tagName).toBe("P");
  });

  it("INV-V22 ①: 확인된 크리에이터만 이름 옆에 체크 표시(읽히는 이름 「채널 소유자 확인」) — 이름 줄의 글자는 이름 그대로", () => {
    const render = (verified: boolean) =>
      dom(renderToStaticMarkup(<CreatorCardHead name="하루" href="/haru" look={NO_CARD_LOOK} faceTone="#dcd3f6" verified={verified} />));
    const on = render(true);
    const mark = on.querySelector('[role="img"]');
    expect(mark?.getAttribute("aria-label")).toBe("채널 소유자 확인");
    expect(mark?.querySelector("svg")).not.toBeNull();
    // 표시는 이름 줄 안, 링크 바로 뒤 — 줄 글자는 이름만
    expect(mark?.previousElementSibling?.tagName).toBe("A");
    expect(mark?.parentElement?.textContent).toBe("하루");
    const off = render(false);
    expect(off.querySelector('[role="img"]')).toBeNull();
    expect(off.innerHTML).not.toContain("확인");
  });

  it("INV-E13 S12: 사진 없는 배너·팬덤 뱃지가 테마 색을 쓴다(머리 변수 --personal · 뱃지 면)", () => {
    const host = head("달빛지기", "#DCEBFF");
    expect(host.querySelector<HTMLElement>("[data-card-head]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(host.querySelector<HTMLElement>("[data-fandom-badge]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
  });

  it("INV-E13 (실패경로): 꼴이 틀린 값(소문자 #dcebff)은 배너·뱃지 어디에도 그리지 않는다 — 기본 회색 면(배너에 색 변수 없음)", () => {
    const host = head("달빛지기", "#dcebff");
    expect(host.innerHTML).not.toContain("#dcebff");
    expect(host.querySelector<HTMLElement>("[data-card-head]")?.style.getPropertyValue("--personal")).toBe("");
    expect(host.querySelector("[data-card-cover]")?.hasAttribute("style")).toBe(false);
  });

  it("INV-E13: 테마 색이 없는 카드 배너는 크리에이터마다 다른 색을 받지 않는다 — 기본 회색 면(2026-11-13)", () => {
    const host = head("달빛지기");
    expect(host.querySelector("[data-card-head]")?.hasAttribute("style")).toBe(false);
    expect(host.querySelector("[data-card-cover]")?.hasAttribute("style")).toBe(false);
  });

  it("배너 사진이 없으면 배너는 비어 있다(고양이 그림 없음) · 사진이 있으면 그 사진 하나", () => {
    expect(head(null).querySelector("[data-card-cover]")?.childElementCount).toBe(0);
    const withPhoto = head(null, null, "/c/dawn", "https://example.test/cover.webp").querySelector("[data-card-cover]");
    expect(withPhoto?.childElementCount).toBe(1);
    expect(withPhoto?.querySelector("img")?.getAttribute("src")).toBe("https://example.test/cover.webp");
  });

  it("칩 줄은 혼자 한 줄 — 버튼을 품지 않고 카드 폭을 다 쓴다. 평균 승인 시간은 카드에 없다", () => {
    const row = dom(renderToStaticMarkup(<CreatorCardFoot tags={["치지직", "유튜브"]} />)).querySelector("[data-card-foot]")!;
    expect(row.childElementCount).toBe(1);
    expect(row.children[0]?.classList.contains("ctags")).toBe(true);
    expect(row.textContent).toContain("치지직");
    expect(row.querySelector("button, a")).toBeNull();
    expect(row.textContent).not.toContain("승인");
  });

  const actions = () =>
    dom(
      renderToStaticMarkup(
        <CreatorCardActions>
          <a href="/gifts/new" data-card-btn="main">
            선물 보내기
          </a>
          <button type="button" data-card-btn="sub">
            팔로우 취소
          </button>
        </CreatorCardActions>,
      ),
    ).querySelector<HTMLElement>("[data-card-actions]")!;

  it("아래 버튼 줄 — 받은 버튼을 순서대로 담는다", () => {
    const row = actions();
    expect(row.hasAttribute("data-card-band")).toBe(true);
    expect(Array.from(row.children).map((el) => el.textContent)).toEqual(["선물 보내기", "팔로우 취소"]);
  });

  it("INV-E13: 아래 버튼 줄에는 색 변수가 없다 — 테마 색·크리에이터별 색을 버튼에 쓰지 않는다(2026-11-13)", () => {
    expect(actions().hasAttribute("style")).toBe(false);
  });

  it("본인 카드 — 아래 줄은 그대로(색 없음), 버튼 둘 대신 「내 페이지」 태그 하나", () => {
    const row = dom(renderToStaticMarkup(<CreatorCardMineRow />)).querySelector("[data-card-actions]")!;
    expect(row.childElementCount).toBe(1);
    expect(row.textContent).toBe("내 팬꾹");
    expect(row.hasAttribute("style")).toBe(false);
    expect(row.querySelector("a, button")).toBeNull();
  });

  it("INV-CN4: 둘째 줄은 「소개」만 — 채널 이름은 보이지 않고, 소개가 없어도 줄은 남는다", () => {
    const empty = dom(renderToStaticMarkup(<CreatorCardLine intro="" />));
    expect(empty.querySelector("p")?.textContent).toBe("");
    const full = dom(renderToStaticMarkup(<CreatorCardLine intro="수다 방송을 해요." />));
    expect(full.querySelector("p")?.textContent).toBe("수다 방송을 해요.");
  });

  it("칩이 없어도 칩 줄은 남는다 · 재기 전에는 모든 칩을 그린다", () => {
    const none = dom(renderToStaticMarkup(<CreatorCardTags tags={[]} />));
    expect(none.querySelector("p.ctags")).not.toBeNull();
    expect(none.querySelectorAll(".ctag").length).toBe(0);
    const some = dom(renderToStaticMarkup(<CreatorCardTags tags={["치지직", "버추얼"]} />));
    const row = some.querySelector("p.ctags")!;
    // 보이는 칩 둘 + 보이지 않는 재기용 사본(칩 둘 + 「+2」)
    const visible = Array.from(row.children).filter((el) => el.getAttribute("aria-hidden") !== "true");
    expect(visible.map((el) => el.textContent)).toEqual(["치지직", "버추얼"]);
  });
});

// 브라우저 측정 경로 — jsdom 은 배치를 하지 않으므로 줄 폭·칩 폭·간격을 고정값으로 준다.
// 칩 폭 = 글자 수 × 20, 「+N」 = 30, 줄 폭 = 150, 간격 = column-gap(기본 6px).
describe("칩 줄 측정 — 그린 뒤 재서 넘치는 칩을 「+N」으로", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const ROW = 150;

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  function mountMeasured(tags: readonly string[], gap = "6px") {
    vi.restoreAllMocks();
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("ctags") ? ROW : 0;
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const text = this.textContent ?? "";
      const width = text.startsWith("+") ? 30 : text.length * 20;
      return { width, height: 22, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 22, toJSON: () => ({}) } as DOMRect;
    });
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element, pseudo?: string | null) => {
      const style = realStyle(el, pseudo);
      if (el.classList.contains("ctags")) style.columnGap = gap;
      return style;
    });
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<CreatorCardTags tags={tags} />));
    const row = host.querySelector<HTMLElement>("p.ctags")!;
    const visibleChips = Array.from(row.children).filter((el) => el.classList.contains("ctag")).map((el) => el.textContent);
    const more = Array.from(row.children).find((el) => el.getAttribute("aria-hidden") === "true" && el.querySelector(".ctag") && el.children.length === 1);
    const hidden = Array.from(row.querySelectorAll(":scope > .sr-only")).map((el) => el.textContent);
    act(() => root.unmount());
    return { row, visibleChips, moreText: more?.textContent ?? null, hidden };
  }

  it("넘치면 들어가는 만큼만 보이고 나머지는 「+N」 — 가려진 이름은 화면 낭독기용으로 남는다", () => {
    // 칩 60·60·60(=192 > 150). 「+N」 30 + 6 + 60 = 96, + 6 + 60 = 162 > 150 → 1개 + 「+2」
    const r = mountMeasured(["치지직", "유튜브", "버추얼"]);
    expect(r.visibleChips).toEqual(["치지직"]);
    expect(r.moreText).toBe("+2");
    expect(r.hidden).toEqual(["유튜브", "버추얼"]);
  });

  it("간격은 CSS column-gap 을 읽는다 — 6px 이면 다 들어가고, 12px 이면 넘쳐서 「+N」", () => {
    // 6px: 60 + 6 + 80 = 146 ≤ 150 → 전부
    const narrow = mountMeasured(["치지직", "아프리카"]);
    expect(narrow.visibleChips).toEqual(["치지직", "아프리카"]);
    expect(narrow.moreText).toBeNull();
    expect(narrow.hidden).toEqual([]);
    // 12px: 60 + 12 + 80 = 152 > 150. 「+N」 30 + 12 + 60 = 102, + 12 + 80 = 194 > 150 → 1개 + 「+1」
    const wide = mountMeasured(["치지직", "아프리카"], "12px");
    expect(wide.visibleChips).toEqual(["치지직"]);
    expect(wide.moreText).toBe("+1");
    expect(wide.hidden).toEqual(["아프리카"]);
  });

  it("칩 하나가 줄보다 넓으면 「+1」 대신 그 칩 하나를 말줄임으로", () => {
    const r = mountMeasured(["아주아주긴플랫폼이름이에요"]);
    expect(r.visibleChips).toEqual(["아주아주긴플랫폼이름이에요"]);
    expect(r.moreText).toBeNull();
    expect(r.row.className).toContain("squeeze");
  });
});
