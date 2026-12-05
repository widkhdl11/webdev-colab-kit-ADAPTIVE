import { describe, expect, it } from "vitest";
import { BODY_CENTER_MAX, FACT_VALUE_MAX, renderMailHtml, renderMailText, type MailContent } from "./layout";

// 메일 공통 양식(design-rules 52절 · 2026-12-05 사용자 「메일도 해」로 회원 메일 전부에 적용).
// 양식이 지키는 것: 글자는 모두 이스케이프 · 그림은 절대 주소 · 정보 줄 값은 짧은 값만 · 긴 설명은 왼쪽 · 버튼은 있을 때만.

const ORIGIN = "https://fankkuk.com";
const base: MailContent = {
  preheader: "미리보기 한 줄",
  greeting: "안녕하세요, 하루님.",
  heading: "큰 제목",
  body: ["첫 문장입니다.", "둘째 문장입니다."],
  facts: [{ label: "주문번호", value: "FC-7K3M9" }],
  action: { text: "선물 보기", href: `${ORIGIN}/gifts/FC-7K3M9` },
  notes: ["작은 안내입니다."],
  footer: [["궁금한 점은 ", { text: "1:1 문의", href: `${ORIGIN}/support#inquiry-title` }, "로 남겨 주세요."]],
};
const html = (m: Partial<MailContent> = {}) => renderMailHtml({ ...base, ...m }, { assetOrigin: ORIGIN });
const visibleText = (h: string) => h.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<[^>]+>/g, "\n");

describe("메일 공통 양식 (design-rules 52절)", () => {
  it("HTML판: 미리보기·인사·제목·설명·정보 줄·버튼·작은 안내·끝 줄이 이 순서로 들어간다", () => {
    const t = visibleText(html());
    const order = ["미리보기 한 줄", "안녕하세요, 하루님.", "큰 제목", "첫 문장입니다.", "주문번호", "FC-7K3M9", "선물 보기", "작은 안내입니다.", "1:1 문의"].map((s) => t.indexOf(s));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("텍스트판: 같은 내용을 같은 순서로, 칸 사이는 빈 줄 하나 — 정보 줄은 「라벨: 값」, 링크는 이름 아래 주소", () => {
    expect(renderMailText(base).split("\n")).toEqual([
      "안녕하세요, 하루님.",
      "",
      "큰 제목",
      "",
      "첫 문장입니다.",
      "둘째 문장입니다.",
      "",
      "주문번호: FC-7K3M9",
      "",
      "선물 보기",
      `${ORIGIN}/gifts/FC-7K3M9`,
      "",
      "작은 안내입니다.",
      "",
      "궁금한 점은 1:1 문의로 남겨 주세요.",
      `${ORIGIN}/support#inquiry-title`,
    ]);
  });

  it("버튼이 없는 메일(보안 안내처럼 누를 곳이 없는 메일)은 버튼 칸을 그리지 않는다 — 텍스트판에도 링크 줄이 없다", () => {
    const { action: _drop, ...rest } = base;
    void _drop;
    const h = renderMailHtml(rest, { assetOrigin: ORIGIN });
    expect(h).not.toContain("fk-btn\"");
    expect(h).not.toContain(`${ORIGIN}/gifts/`);
    expect(renderMailText(rest)).not.toContain("선물 보기");
    // 버튼이 있으면 그린다(위 단언이 아무 메일에서나 통과하지 않는지)
    expect(html()).toContain(`<a href="${ORIGIN}/gifts/FC-7K3M9"`);
  });

  it("설명이 없는 메일(큰 제목 한 문장으로 끝나는 소식)은 빈 문단을 그리지 않고, 텍스트판에도 빈 줄이 겹치지 않는다", () => {
    const h = html({ body: [] });
    expect(h).not.toMatch(/<p class="fk-ink"[^>]*><\/p>/);
    expect(h).toContain("margin:0 0 32px;font-size:24px"); // 제목 아래 간격이 설명 아래 간격(32)을 대신한다
    expect(html()).toContain("margin:0 0 16px;font-size:24px");
    const t = renderMailText({ ...base, body: [] });
    expect(t).not.toContain("\n\n\n");
    expect(t.split("\n").slice(0, 5)).toEqual(["안녕하세요, 하루님.", "", "큰 제목", "", "주문번호: FC-7K3M9"]);
    // 설명이 있으면 그린다(위 단언이 아무 메일에서나 통과하지 않는지)
    expect(html()).toMatch(/<p class="fk-ink"[^>]*>첫 문장입니다\.<br>둘째 문장입니다\.<\/p>/);
  });

  it("글자는 모두 이스케이프한다 — 닉네임·제목에 꺾쇠가 있어도 태그가 되지 않는다", () => {
    const h = html({ greeting: "안녕하세요, <script>x</script>님.", heading: "<b>제목</b>", body: ['"따옴표"&'] });
    expect(h).not.toContain("<script>x");
    expect(h).toContain("&lt;script&gt;x");
    expect(h).toContain("&lt;b&gt;제목");
    expect(h).toContain("&quot;따옴표&quot;&amp;");
  });

  it("정보 줄 값이 길면 그리지 않고 던진다 — 기한·조건 문장은 설명에 둔다", () => {
    expect(() => html({ facts: [{ label: "기한", value: "가".repeat(FACT_VALUE_MAX + 1) }] })).toThrow(/정보 줄/);
    expect(() => html({ facts: [{ label: "기한", value: "가".repeat(FACT_VALUE_MAX) }] })).not.toThrow();
  });

  it(`설명이 ${BODY_CENTER_MAX}줄을 넘으면 설명만 왼쪽 정렬, 그 이하는 가운데`, () => {
    const alignOf = (h: string) => h.match(/text-align:(left|center);word-break[^"]*">첫 문장/)?.[1];
    expect(alignOf(html({ body: ["첫 문장입니다.", "둘", "셋"] }))).toBe("center");
    expect(alignOf(html({ body: ["첫 문장입니다.", "둘", "셋", "넷"] }))).toBe("left");
  });

  it("그림(로고)은 사이트 주소에서 여는 절대 주소이고, 링크는 http(s)만 받는다", () => {
    expect(html()).toContain(`src="${ORIGIN}/images/email/logo-80.png"`);
    expect(() => html({ action: { text: "열기", href: "javascript:alert(1)" } })).toThrow(/http/);
  });
});
