import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KeepParens } from "./keep-tail";

// 괄호 묶음(뒤에 붙은 조사까지)을 한 줄에 — 「(사진·닉네임· / 가입일 등)」처럼 괄호 안에서 줄이 갈리지 않게(2026-12-12).

const html = (text: string) => renderToStaticMarkup(<KeepParens text={text} />);

describe("KeepParens", () => {
  it("괄호 묶음과 붙은 조사를 줄바꿈 없는 칸 하나로 감싸고, 읽는 글자는 그대로", () => {
    const text = "팔로우 시 내 프로필(사진·닉네임·가입일 등)이 크리에이터에게 표시됩니다.";
    const out = html(text);
    expect(out).toMatch(/<span[^>]*data-keep=""[^>]*>\(사진·닉네임·가입일 등\)이<\/span>/);
    expect(out.replace(/<[^>]+>/g, "")).toBe(text);
  });

  it("(실패경로) 괄호가 없으면 감싸지 않는다", () => {
    expect(html("이메일·휴대폰 번호는 표시되지 않습니다.")).toBe("이메일·휴대폰 번호는 표시되지 않습니다.");
  });
});
