import { describe, expect, it } from "vitest";
import { TO_FILL, type LegalDoc } from "./legal-doc";
import { CURRENT, neverInForceFlags, resolveLegal, type ArchivedDoc } from "./legal-versions";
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

describe("개인정보처리방침 2026-12-12 판 — 팔로우한 크리에이터에게 팬 프로필 표시(2026-12-12 사용자 결정)", () => {
  it("지금 판은 공지 당일 2026-12-12 시행이고(사용자 「바로 시행」), 팔로우한 크리에이터에게 보이는 값과 보이지 않는 값을 적는다", async () => {
    const { privacyDoc } = await import("./privacy-doc");
    const r = resolveLegal("privacy", "/privacy", privacyDoc(), undefined)!;
    expect(r.doc.facts.slice(0, 2)).toEqual([["버전", "2026-12-12"], ["시행일", "2026-12-12"]]);
    const now = JSON.stringify(r.doc);
    expect(now).toContain("팬이 팔로우한 크리에이터에게는 그 팬의 닉네임·프로필 사진·프로필 배경 사진·자기소개·가입일을 표시합니다");
    expect(now).toContain("회사는 크리에이터에게 팬의 실명·주소·이메일·휴대폰 번호·아이디를 제공하지 않습니다.");
    expect(now).toContain("이메일·휴대폰 번호는 표시하지 않음");
    expect(now).not.toContain("팬의 닉네임만 표시");
    expect(now).not.toContain("크리에이터를 팔로우한 팬 목록 및 선물함 신청 정보에는 닉네임만");
  });

  it("「팬 프로필」 수집 묶음이 1항에 있다", async () => {
    const { privacyDoc } = await import("./privacy-doc");
    const collect = privacyDoc().sections.find((s) => s.id === "collect")!;
    const rows = collect.blocks.flatMap((b) => (b.kind === "rows" ? b.rows : []));
    const fan = rows.find((row) => row.title === "팬 프로필");
    expect(fan?.fields.map(([k]) => k)).toEqual(["수집 항목", "이용 목적"]);
    expect(fan?.fields[0]?.[1]).toContain("프로필 사진, 프로필 배경 사진, 자기소개");
  });

  it("버전 기록은 새 판 · 12-09 · 12-05 · 11-11 순이고, ?v=2026-12-09 는 그때 글(닉네임만·시행 2027-01-08) 그대로다", async () => {
    const { privacyDoc } = await import("./privacy-doc");
    const r = resolveLegal("privacy", "/privacy", privacyDoc(), "2026-12-09")!;
    expect(r.current).toBe(false);
    expect(r.history.map((h) => [h.version, h.effective, h.current])).toEqual([
      ["2026-12-12", "2026-12-12", true],
      ["2026-12-09", "2027-01-08", false],
      ["2026-12-05", "2026-12-12", false],
      ["2026-11-11", "2026-12-03", false],
    ]);
    expect(r.doc.facts).toContainEqual(["시행일", "2027-01-08 (시행되지 않음)"]);
    expect(r.history.map((h) => h.neverInForce)).toEqual([false, true, true, false]); // 12-05 판은 시행일 12-12 에 12-12 판이 같은 날 시행됐다
    const old = JSON.stringify(r.doc);
    expect(old).toContain("승인 요청, 크리에이터를 팔로우한 팬 목록 및 선물함 신청 정보에는 닉네임만 표시합니다.");
    expect(old).toContain("크리에이터를 팔로우한 팬 목록 제공(팬의 닉네임만 표시)");
    expect(old).not.toContain("팬 프로필");
    // 12-09 판 고유 문장(선택되지 않은 신청의 주소 삭제 시점)이 남아 있다 — 12-05 판을 잘못 옮기지 않았다
    expect(old).toContain("받을 팬으로 선택되지 않은 신청은 크리에이터가 보낸 상자가 팬꾹에 처음 도착할 때");
  });
});

describe("판 상태(versionStatuses) — 시행일이 지난 가장 최근 판만 지금 시행 중", () => {
  it("시행일 당일은 시행 중, 전날은 시행 예정, 시행일이 빈 판은 시행일이 지난 판으로 친다", async () => {
    const { versionStatuses } = await import("./legal-versions");
    const vs = [
      { version: "b", effectiveDate: "2027-01-11" },
      { version: "a", effectiveDate: "2026-12-12" },
      { version: "z", effectiveDate: "" },
    ];
    expect(versionStatuses(vs, "2026-12-11")).toEqual(["upcoming", "upcoming", "now"]);
    expect(versionStatuses(vs, "2026-12-12")).toEqual(["upcoming", "now", "past"]);
    expect(versionStatuses(vs, "2027-01-11")).toEqual(["now", "past", "past"]);
  });

  it("(실패경로) 더 새 판이 이미 시행 중이면 시행일이 미래인 옛 판도 시행 예정이 아니라 이전 버전이다(개인정보처리방침 12-09 판)", async () => {
    const { versionStatuses } = await import("./legal-versions");
    const vs = [
      { version: "2026-12-12", effectiveDate: "2026-12-12" },
      { version: "2026-12-09", effectiveDate: "2027-01-08" },
      { version: "2026-12-05", effectiveDate: "2026-12-12" },
    ];
    expect(versionStatuses(vs, "2026-12-12")).toEqual(["now", "past", "past"]);
    expect(versionStatuses(vs, "2027-01-08")).toEqual(["now", "past", "past"]);
    // 새 판 시행 전이면 그 아래 판들은 아직 시행 예정으로 남는다
    expect(versionStatuses(vs, "2026-12-11")).toEqual(["upcoming", "upcoming", "upcoming"]);
  });

  it("서울 날짜로 센다 — UTC 2026-12-11 15:00 은 서울 12-12 0시", async () => {
    const { seoulToday } = await import("./legal-versions");
    expect(seoulToday(new Date("2026-12-11T14:59:59Z"))).toBe("2026-12-11");
    expect(seoulToday(new Date("2026-12-11T15:00:00Z"))).toBe("2026-12-12");
  });
});

describe("한 번도 시행되지 않은 판(neverInForceFlags)", () => {
  it("더 새 판의 시행일이 같거나 빠르면 시행되지 않은 판, 늦으면 시행된 판 — 같은 날이 경계", () => {
    expect(
      neverInForceFlags([
        { version: "c", effectiveDate: "2026-12-12" },
        { version: "b-same", effectiveDate: "2026-12-12" },
        { version: "b-later", effectiveDate: "2027-01-08" },
        { version: "a-earlier", effectiveDate: "2026-12-11" },
      ]),
    ).toEqual([false, true, true, false]);
  });
  it("(실패경로) 시행일이 빈 판은 시행되지 않았다고 단정하지 않고, 빈 시행일인 새 판은 옛 판을 밀어내지 않는다", () => {
    expect(
      neverInForceFlags([
        { version: "new", effectiveDate: "" },
        { version: "old", effectiveDate: "2026-12-03" },
        { version: "blank", effectiveDate: " " },
      ]),
    ).toEqual([false, false, false]);
  });
});
