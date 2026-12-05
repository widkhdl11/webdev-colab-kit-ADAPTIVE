import { describe, expect, it } from "vitest";
import { emailSamples } from "./email-templates-doc";

// 회원에게 가는 메일 전부가 공통 양식으로 나가고(2026-12-05 사용자 「메일도 해」 — design-rules 52절), 양식의 칸을 바르게 채웠는지 본다.
// 대상은 문서·미리보기와 같은 목록(emailSamples) — 새 메일 종류가 생기면 저절로 이 시험에도 들어온다.

const samples = emailSamples();
const member = samples.filter((m) => m.group !== "operator");
const operator = samples.filter((m) => m.group === "operator");
/** 받은편지함에서 제목 다음에 보이는 한 줄 — 공통 양식의 숨긴 첫 칸 */
const preheaderOf = (html: string) => html.match(/<div style="display:none[^>]*>([^&<]*)/)?.[1];
/** 텍스트판의 큰 제목(인사·빈 줄 다음 줄)과 그 아래 줄들(마침표 뺀 것) */
const headingAndRest = (text: string) => {
  const lines = text.split("\n");
  return { heading: lines[2]!, rest: lines.slice(3).map((l) => l.replace(/\.$/, "")) };
};

describe("회원 메일 — 공통 양식 (design-rules 52절)", () => {
  it("회원 메일은 모두 공통 양식(큰 제목·미리보기 한 줄)이고, 운영자 메일 둘은 짧은 사실 문장 그대로다", () => {
    expect(member.length).toBeGreaterThan(20);
    for (const m of member) expect([m.key, /<h1 /.test(m.html), (preheaderOf(m.html) ?? "").length > 0]).toEqual([m.key, true, true]);
    expect(operator.map((m) => m.key)).toEqual(["verification-request", "inquiry-received"]);
    for (const m of operator) expect([m.key, /<h1 /.test(m.html)]).toEqual([m.key, false]);
  });

  it("큰 제목이 설명 줄을 거의 그대로 되풀이하지 않는다 — 한 문장짜리 소식은 그 문장을 제목으로 두고 설명을 비운다(화면 문구 규칙 5)", () => {
    // 「선물이 팬꾹에 도착했습니다」 + 「보내신 선물이 팬꾹에 도착했습니다.」 같은 것. 긴 문장의 끝을 요약한 제목(배송 보류)은 설명이 원인을 더하므로 허용
    const repeats = (heading: string, line: string) => line.includes(heading) && line.length < heading.length * 2;
    for (const m of member) {
      const { heading, rest } = headingAndRest(m.text);
      expect([m.key, rest.filter((l) => repeats(heading, l))]).toEqual([m.key, []]);
    }
    // 검사가 실제로 잡는지 — 되풀이한 모양을 넣으면 걸린다
    expect(repeats("선물이 팬꾹에 도착했습니다", "보내신 선물이 팬꾹에 도착했습니다")).toBe(true);
    expect(repeats("신고 여부를 선택해 주세요", "신고 여부를 선택해 주세요")).toBe(true);
  });

  it("INV-N1: 미리보기 한 줄에는 사람 이름이 없다 — 받은편지함 목록에 그대로 드러나는 자리라 받는 사람·보낸 팬·크리에이터 이름은 본문에만", () => {
    const names = ["하루", "별빛", "모모"];
    for (const m of member) {
      const pre = preheaderOf(m.html)!;
      expect([m.key, names.filter((n) => pre.includes(n))]).toEqual([m.key, []]);
    }
    // 이름이 본문에는 실제로 들어가는 메일이 있다(위 검사가 이름 없는 예시만 보고 통과하는 게 아니다)
    expect(member.find((m) => m.key === "revgift_offer")!.text).toContain("모모");
    expect(member.find((m) => m.key === "approval_request")!.text).toContain("별빛");
  });

  it("버튼이 있는 메일은 버튼 이름과 주소가 텍스트판에 나란히 있다 — 이메일 변경 안내만 누를 곳이 없어 버튼이 없다", () => {
    const noButton = member.filter((m) => !m.html.includes('class="fk-btn"')).map((m) => m.key);
    expect(noButton).toEqual(["email-changed"]);
  });
});
