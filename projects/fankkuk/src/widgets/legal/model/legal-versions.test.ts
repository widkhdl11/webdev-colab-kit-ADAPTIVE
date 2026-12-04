import { describe, expect, it } from "vitest";
import { TO_FILL, type LegalDoc } from "./legal-doc";
import { CURRENT, resolveLegal, type ArchivedDoc } from "./legal-versions";
import { LINK_GRACE_DAYS, VERIFICATION_TRIES } from "@/entities/creator/model/creator-verification";
import { termsDoc } from "./terms-doc";

const doc = (title: string): LegalDoc => ({
  title,
  lead: "l",
  summary: ["하나", "둘", "셋"],
  facts: [["운영", "팬꾹"]],
  sections: [],
});

const archive: readonly ArchivedDoc[] = [{ version: "2026-01-01", effectiveDate: "2026-01-08", doc: doc("옛 약관") }];
const current = { version: "2026-10-17", effectiveDate: "2026-11-01" };

describe("약관 버전과 시행일", () => {
  it("지금 버전의 글에는 맨 위에 버전과 시행일이 붙는다", () => {
    const r = resolveLegal("terms", "/terms", doc("새 약관"), undefined, current, archive);
    expect(r?.doc.facts.slice(0, 2)).toEqual([
      ["버전", "2026-10-17"],
      ["시행일", "2026-11-01"],
    ]);
    expect(r?.current).toBe(true);
  });

  it("시행일이 비어 있으면 자리표시가 보인다", () => {
    const r = resolveLegal("terms", "/terms", doc("새 약관"), undefined, { version: "x", effectiveDate: "" }, []);
    expect(r?.doc.facts).toContainEqual(["시행일", TO_FILL]);
  });

  it("?v= 로 지난 버전을 고르면 그때의 글과 시행일이 보이고, 버전 기록에 링크가 있다", () => {
    const r = resolveLegal("terms", "/terms", doc("새 약관"), "2026-01-01", current, archive);
    expect(r?.doc.title).toBe("옛 약관");
    expect(r?.doc.facts).toContainEqual(["시행일", "2026-01-08"]);
    expect(r?.current).toBe(false);
    expect(r?.history.map((h) => h.href)).toEqual(["/terms", "/terms?v=2026-01-01"]);
  });

  it("모르는 버전은 null(404)이고, 지금 버전 이름을 주면 지금 글이다", () => {
    expect(resolveLegal("terms", "/terms", doc("새 약관"), "1999-01-01", current, archive)).toBeNull();
    expect(resolveLegal("terms", "/terms", doc("새 약관"), "2026-10-17", current, archive)?.doc.title).toBe("새 약관");
  });

  it("약관·처리방침·환불 규정 셋 모두 버전이 있다", () => {
    for (const k of ["terms", "privacy", "refund"] as const) expect(CURRENT[k].version).toMatch(/\S/);
  });
});

describe("이용약관 2026-12-05 판(제6조 본인 채널 인증 — 인증 전에도 찾기 표시, 선물은 인증 뒤)", () => {
  const p = (n: number) => ({ priceKrw: n, revgiftPriceKrw: 0, returnShippingKrw: 0 });
  const prices = { small: p(5900), medium: p(7900), large: p(9900) };
  const textOf = (d: LegalDoc) => JSON.stringify(d.sections.find((s) => s.id === "creator"));

  it("지금 판은 2026-12-12 시행이고, 제6조는 채널 인증 전에도 찾기에 표시되지만 선물은 인증 뒤에 받는다고 적는다", () => {
    const r = resolveLegal("terms", "/terms", termsDoc(prices), undefined);
    expect(r?.doc.facts.slice(0, 2)).toEqual([["버전", "2026-12-05"], ["시행일", "2026-12-12"]]);
    expect(textOf(r!.doc)).toContain("받기 전에도 크리에이터 찾기에 표시되며, 선물은 채널 인증을 마친 후에 받을 수 있습니다.");
    // 2026-12-04 오후 정책: 인증 전에는 선물을 받을 수 없다 — 「인증 전에도 선물을 받는다」·「선택 사항」 문장이 남으면 안 된다
    expect(textOf(r!.doc)).not.toContain("표시되고 선물을 받을 수 있습니다");
    expect(textOf(r!.doc)).not.toContain("선택 사항");
    expect(textOf(r!.doc)).not.toContain("확인받아야");
  });

  it("제6조 확인 방법은 실제와 같다(2026-12-04 같은 판에 더함) — 가입 후 요청 · 팬꾹 링크 · 한도 · 재확인 유예와 취소 뒤 새 선물 거부, 없어진 인증 코드·DM·3회는 없다", () => {
    const t = textOf(resolveLegal("terms", "/terms", termsDoc(prices), undefined)!.doc);
    expect(t).toContain("채널 인증은 가입 후 언제든지 요청할 수 있습니다.");
    expect(t).toContain("다시 채널 인증을 받을 때까지 새 선물을 받을 수 없습니다. 취소 전에 등록된 선물은 그대로 진행합니다.");
    expect(t).toContain("팬꾹 링크를 활동 채널의 소개 또는 프로필 링크 칸에 올린 뒤");
    expect(t).toContain(`끝난 요청이 ${VERIFICATION_TRIES}회가 되면`);
    expect(t).toContain(`${LINK_GRACE_DAYS}일 안에 다시 올려야`);
    for (const old of ["인증 코드", "DM", "3회까지"]) expect([old, t.includes(old)]).toEqual([old, false]);
  });

  it("제6조와 요약은 「본인 채널 인증」 용어를 쓴다 — 옛 이름(채널 소유자 확인·확인 표시·채널 확인 전)은 없다(2026-12-04 용어 결정)", () => {
    const doc = resolveLegal("terms", "/terms", termsDoc(prices), undefined)!.doc;
    const t = textOf(doc);
    expect(t).toContain("제6조 본인 채널 인증");
    // 「채널 인증 전」 프로필 표시 문장은 2026-12-04 오후 뺐다(사용자: 방송 채널 링크 옆 표시는 무효) — 약관은 화면 표시를 적지 않는다
    expect(t).toContain("(이하 「채널 인증」)");
    expect(t).toContain("인증 표시가 붙고");
    const all = JSON.stringify(doc);
    for (const old of ["채널 소유자 확인", "채널 소유 확인", "소유자임을", "확인 표시", "채널 확인 전"]) expect([old, all.includes(old)]).toEqual([old, false]);
  });

  it("2026-10-01 판은 ?v= 로 그대로 열리고, 그 판의 제6조·시행일·요금이 남아 있다", () => {
    const r = resolveLegal("terms", "/terms", termsDoc(prices), "2026-10-01");
    expect(r?.current).toBe(false);
    expect(r?.doc.facts).toContainEqual(["시행일", "2026-12-03"]);
    expect(textOf(r!.doc)).toContain("확인받아야 크리에이터 찾기에 표시되고");
    expect(JSON.stringify(r!.doc)).toContain("이 약관은 2026-12-03부터 시행합니다.");
    expect(r?.history.map((h) => h.href)).toEqual(["/terms", "/terms?v=2026-10-01"]);
  });
});

describe("개인정보처리방침 2026-12-05 판 — 팬마크 권리 확인 시각을 예전 기록으로 좁힘", () => {
  it("지금 판은 좁힌 문장, ?v=2026-11-11 은 그때 문장 그대로", async () => {
    const { privacyDoc } = await import("./privacy-doc");
    const now = JSON.stringify(resolveLegal("privacy", "/privacy", privacyDoc(), undefined)?.doc);
    const old = JSON.stringify(resolveLegal("privacy", "/privacy", privacyDoc(), "2026-11-11")?.doc);
    expect(now).toContain("팬마크(예전에 이미지 사용 권리 확인 체크를 하고 등록한 팬마크는 그 확인 시각 포함)");
    expect(now).not.toContain("팬마크 및 이미지 사용 권리 확인 시각");
    expect(old).toContain("팬마크 및 이미지 사용 권리 확인 시각");
  });
});
