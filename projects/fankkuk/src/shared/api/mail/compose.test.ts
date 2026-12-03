import { describe, expect, it } from "vitest";
import { mailHtml, mailText, type MailLine } from "./compose";

// 메일 본문 한 벌 → 텍스트판·HTML판.

const LINES: MailLine[] = [
  "안녕하세요, 하루님.",
  "",
  { text: "선물 보기", href: "https://fankkuk.com/gifts/FC-1" },
  "",
  ["이메일 알림은 ", { text: "계정 설정", href: "https://fankkuk.com/me" }, " 페이지에서 설정해 주세요."],
];

describe("메일 본문 조립", () => {
  it("텍스트판은 링크 이름을 그 자리에, 주소를 그 줄 아래에 둔다", () => {
    expect(mailText(LINES)).toBe(
      ["안녕하세요, 하루님.", "", "선물 보기", "https://fankkuk.com/gifts/FC-1", "", "이메일 알림은 계정 설정 페이지에서 설정해 주세요.", "https://fankkuk.com/me"].join("\n"),
    );
  });

  it("HTML판은 링크 이름이 눌리는 링크이고, 주소는 글자로 드러나지 않는다 — 빈 줄은 문단을 나눈다", () => {
    const html = mailHtml(LINES);
    expect(html).toContain('<a href="https://fankkuk.com/gifts/FC-1"');
    expect(html).toContain(">선물 보기</a>");
    expect(html).toContain('이메일 알림은 <a href="https://fankkuk.com/me"');
    expect(html).toContain(">계정 설정</a> 페이지에서 설정해 주세요.");
    expect(html.replace(/href="[^"]*"/g, "")).not.toContain("https://");
    expect(html.match(/<p /g)).toHaveLength(3);
  });

  it("(실패경로) 글자는 이스케이프한다 — 닉네임에 태그가 와도 HTML 이 되지 않는다", () => {
    const html = mailHtml(["<b>별빛</b> & \"친구\"", { text: "<i>보기</i>", href: "https://fankkuk.com/?a=1&b=2" }]);
    expect(html).toContain("&lt;b&gt;별빛&lt;/b&gt; &amp; &quot;친구&quot;");
    expect(html).toContain("&lt;i&gt;보기&lt;/i&gt;</a>");
    expect(html).toContain('href="https://fankkuk.com/?a=1&amp;b=2"');
    expect(html).not.toContain("<b>");
  });

  it("(실패경로) 링크 주소는 http(s) 만 — javascript: 같은 주소는 두 판 모두 만들지 않는다", () => {
    const bad: MailLine[] = [{ text: "누르기", href: "javascript:alert(1)" }];
    expect(() => mailHtml(bad)).toThrow();
    expect(() => mailText(bad)).toThrow();
  });
});
