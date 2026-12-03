import { describe, expect, it } from "vitest";
import { SERVICE_PERIOD } from "@/shared/config/site-copy";
import { SITE_INFO } from "@/shared/config/site-info";
import { disputeDoc } from "./dispute-doc";
import { faqDoc } from "./faq-doc";
import { guideCreatorDoc } from "./guide-creator-doc";
import { guideFanDoc } from "./guide-fan-doc";
import { INSPECTION_DOC } from "./inspection-doc";
import { openItems, type LegalDoc } from "./legal-doc";
import { pricingDoc } from "./pricing-doc";
import { privacyDoc } from "./privacy-doc";
import { refundDoc } from "./refund-doc";
import { SECURITY_DOC, SECURITY_FLOW } from "./security-doc";
import { termsDoc } from "./terms-doc";

// 안내·법정 페이지 공통 — 세 줄 요약, 목차 앵커, 요금·설정값을 넘겨받은 값으로 적는지.
const prices = {
  small: { priceKrw: 6111, revgiftPriceKrw: 5111, returnShippingKrw: 4111 },
  medium: { priceKrw: 8222, revgiftPriceKrw: 7222, returnShippingKrw: 5222 },
  large: { priceKrw: 12333, revgiftPriceKrw: 9333, returnShippingKrw: 6333 },
} as const;

// 「팬에게 보내기」 공개 요금 — 다른 값과 겹치지 않는 숫자(글에 이 값이 그대로 나오는지 본다)
const send = {
  fees: { xsmall: 3011, small: 3522, medium: 4533, large: 5544 },
  serviceFeeKrw: 711,
  earlyFeeKrw: 311,
  earlyMaxRank: 51,
  earlyMonthlyLines: 31,
  surcharge: { jeju: 4011, island: 5011 },
} as const;

const docs: Readonly<Record<string, LegalDoc>> = {
  terms: termsDoc(prices),
  privacy: privacyDoc(),
  refund: refundDoc(prices),
  dispute: disputeDoc(),
  inspection: INSPECTION_DOC,
  security: SECURITY_DOC,
  guideFan: guideFanDoc(prices),
  guideCreator: guideCreatorDoc(send),
  pricing: pricingDoc(prices),
};

const text = (doc: LegalDoc) => JSON.stringify(doc);

describe("안내·법정 페이지 공통", () => {
  it("페이지마다 맨 위 요약이 비어 있지 않은 세 줄이다 — 조건·한도는 짧은 항목형도 허용한다", () => {
    for (const [name, doc] of Object.entries(docs)) {
      expect([name, doc.summary.length]).toEqual([name, 3]);
      for (const line of doc.summary) expect([name, line.trim().length > 0]).toEqual([name, true]);
    }
    expect(faqDoc(prices, send).summary).toHaveLength(3);
  });

  it("목차 앵커가 페이지 안에서 겹치지 않고 주소에 그대로 쓸 수 있는 꼴이다", () => {
    for (const [name, doc] of Object.entries(docs)) {
      const ids = doc.sections.map((s) => s.id);
      expect([name, new Set(ids).size]).toEqual([name, ids.length]);
      for (const id of ids) expect([name, id]).toEqual([name, expect.stringMatching(/^[a-z][a-z0-9-]*$/)]);
    }
  });

  it("요금은 넘겨받은 요금표 값으로 적힌다 — 요금표가 바뀌면 글이 바뀐다", () => {
    expect(text(docs.refund!)).toContain("6,111원");
    expect(text(docs.guideFan!)).toContain("12,333원");
    expect(JSON.stringify(faqDoc(prices, send))).toContain("8,222원");
  });

  it("「팬에게 보내기」 금액은 넘겨받은 설정값으로 적힌다 — FAQ 와 크리에이터 이용 안내(2026-12-02)", () => {
    const faq = faqDoc(prices, send).items.find((f) => f.id === "revgift-fee");
    expect(faq?.q).toBe("팬에게 보내기 요금은 얼마인가요?");
    for (const v of ["3,011원", "3,522원", "4,533원", "5,544원", "711원", "4,011원", "5,011원"]) expect([v, faq?.a.includes(v)]).toEqual([v, true]);
    // 옛 역조공 요금(팬 선물 요금 − 검수비)은 쓰지 않는다
    expect(faq?.a).not.toContain("7,222원");
    const guide = text(docs.guideCreator!);
    for (const v of ["3,011원", "3,522원", "4,533원", "5,544원", "711원", "311원", "51명", "31건", "4,011원", "5,011원"]) expect([v, guide.includes(v)]).toEqual([v, true]);
    expect(guide).not.toContain("9,333원");
  });

  it("이용약관·FAQ·크리에이터 이용 안내·처리방침·보안 안내·검수 기준에 「역조공」이 남지 않는다(2026-12-02 — 팬에게 보내기로)", () => {
    const all = { terms: docs.terms!, faq: faqDoc(prices, send), guideCreator: docs.guideCreator!, privacy: docs.privacy!, security: docs.security!, inspection: docs.inspection! };
    for (const [name, doc] of Object.entries(all)) expect([name, JSON.stringify(doc).includes("역조공")]).toEqual([name, false]);
  });

  it("이용약관 제12조는 금액을 적지 않고 크리에이터 이용 안내를 가리키며, 요금 변경은 변경 뒤 명세서부터다", () => {
    const art = JSON.stringify(docs.terms!.sections.find((s) => s.id === "revgift"));
    expect(art).toContain("제12조 팬에게 보내기");
    expect(art).toContain("금액은 「크리에이터 이용 안내」에 게시합니다.");
    expect(art).toContain("변경 후 명세서가 만들어지는 선물함부터 적용합니다");
    expect(art).not.toMatch(/d,d{3}원/);
  });

  it("요금 안내 표는 구간마다 선물 요금만 넘겨받은 요금표에서 그린다 — 역조공 열은 없다(2026-10-24 카드사 심사)", () => {
    const table = docs.pricing!.sections.flatMap((s) => s.blocks).find((b) => b.kind === "prices");
    expect(table && table.kind === "prices" ? table.columns : null).toEqual(["선물"]);
    expect(table && table.kind === "prices" ? table.rows.map((r) => [r.name, ...r.amounts]) : null).toEqual([
      [expect.any(String), "6,111원"],
      [expect.any(String), "8,222원"],
      [expect.any(String), "12,333원"],
    ]);
    expect(text(docs.pricing!)).not.toContain("역조공");
    expect(text(docs.pricing!)).toContain(SERVICE_PERIOD);
  });

  it("이용약관 분류·주요·요약 링크는 확정한 표대로다(2026-10-23) — 요약 줄은 있는 조를 가리킨다", () => {
    const t = docs.terms!;
    const ids = t.sections.map((s) => s.id);
    expect(t.summaryLinks).toEqual(["service", "refund", "prohibited"]);
    for (const id of t.summaryLinks ?? []) expect(ids).toContain(id);
    const allowed = ["선물·배송", "계정·개인정보", "크리에이터", "환불·취소", "금지 물품"];
    for (const s of t.sections) for (const tag of s.tags ?? []) expect([s.id, allowed.includes(tag)]).toEqual([s.id, true]);
    expect(t.sections.filter((s) => s.frequent).map((s) => s.id)).toEqual(["service", "fee", "refund", "inspection", "prohibited"]);
    expect(t.sections.filter((s) => s.tags?.includes("크리에이터")).map((s) => s.id)).toEqual(["creator", "block", "revgift", "address"]);
  });

  it("취소·환불 규정 시점 칩·주요·요약 링크는 확정한 표대로다(2026-10-23) — 2절 상자는 시점 차례로 나뉜다", () => {
    const r = docs.refund!;
    expect(r.summaryLinks).toEqual(["table", "return", "show"]);
    expect(r.tagOrder).toEqual(["입고 전", "입고 후", "출고 후"]);
    expect(r.sections.filter((s) => s.frequent).map((s) => s.id)).toEqual(["table", "return", "show"]);
    expect(r.sections.find((s) => s.id === "fee")!.tags).toBeUndefined();
    const boxes = r.sections.find((s) => s.id === "table")!.blocks.flatMap((b) => (b.kind === "rows" ? [b.rows] : []));
    // 줄 제목 앞부분 → 꼬리표. 상자 차례가 입고 전 → 입고 후(3줄 · 2줄) → 출고 후
    expect(boxes.map((rows) => rows.map((row) => [row.title.split(/[ ·(]/)[0], row.tags]))).toEqual([
      [
        ["입고", ["입고 전"]],
        ["입고", ["입고 전", "입고 후"]],
        ["승인", ["입고 전"]],
      ],
      [
        ["입고", ["입고 후"]],
        ["크리에이터", ["입고 전", "입고 후"]],
        ["팬의", ["입고 후"]],
      ],
      [
        ["검수", ["입고 후"]],
        ["차액", ["입고 후"]],
      ],
      [["출고", ["출고 후"]]],
    ]);
  });

  it("개인정보처리방침 주제 칩·주요·요약 링크는 확정한 표대로다(2026-10-23, C) — 상자는 원래 줄 차례 그대로 나뉜다", () => {
    const pv = docs.privacy!;
    expect(pv.summaryLinks).toEqual(["collect", "access-log", "outsource"]);
    expect(pv.tagOrder).toEqual(["받는 정보", "보관·파기", "주소 보호", "맡기는 곳", "내 권리"]);
    expect(pv.sections.map((s) => [s.id, s.tags])).toEqual([
      ["collect", ["받는 정보"]],
      ["retention", ["보관·파기"]],
      ["destroy", ["보관·파기"]],
      ["outsource", ["맡기는 곳"]],
      ["provide", ["맡기는 곳"]],
      ["abroad", ["맡기는 곳"]],
      ["safety", ["주소 보호"]],
      ["access-log", ["주소 보호"]],
      ["e-signature", ["받는 정보", "맡기는 곳"]],
      ["rights", ["내 권리"]],
      ["cookie", ["내 권리"]],
      ["officer", ["내 권리"]],
      ["remedy", ["내 권리"]],
      ["change", ["내 권리"]],
    ]);
    expect(pv.sections.filter((s) => s.frequent).map((s) => s.id)).toEqual(["collect", "retention", "safety", "rights"]);
    const boxSizes = (id: string) => pv.sections.find((s) => s.id === id)!.blocks.flatMap((b) => (b.kind === "rows" ? [b.rows.length] : []));
    expect(boxSizes("collect")).toEqual([3, 3, 3, 2, 2, 2]);
    // 2026-11-08 「선물함 신청 시 입력한 받을 주소」 줄을 더해 첫 상자가 7줄(팬 등록 주소 없앰 — address-protection INV-P17)
    // 2026-11-09 「배송 조회 결과」(원본 90일) 줄을 더했다가, 같은 날 원본을 저장하지 않기로 해(delivery-status INV-DS10) 다시 빼서 첫 상자가 7줄
    // 2026-12-02 「역조공을 받는 팬의 주소」 줄을 뺐다(옛 역조공 흐름 닫힘 — 선물함 주소 줄이 그 자리를 맡는다) → 첫 상자 6줄
    // 2026-12-03 「승인 서명 연결 정보」 줄을 더하며 탈퇴 즉시 삭제 두 줄을 넷째 상자로 나눴다
    expect(boxSizes("retention")).toEqual([6, 6, 5, 2]);
    expect(boxSizes("outsource")).toEqual([4, 4]);
    // 줄 꼬리표는 쓰지 않는다 — 칩은 절만 거른다
    for (const s of pv.sections) for (const b of s.blocks) if (b.kind === "rows") for (const r of b.rows) expect(r.tags).toBeUndefined();
  });

  it("팬 이용 안내 찾기 데이터는 확정한 표대로다(2026-10-23, 카드 d119 B) — 칩 없음, 끝 「더 궁금하면」은 끝 판 + 글 속 링크", () => {
    const g = docs.guideFan!;
    expect(g.summaryLinks).toEqual(["receiving-address", "how-to-send", "stages"]);
    for (const id of g.summaryLinks ?? []) expect(g.sections.map((s) => s.id)).toContain(id);
    expect(g.sections.filter((s) => s.frequent).map((s) => s.id)).toEqual(["how-to-send", "receiving-address", "declined-returned"]);
    expect(g.sections.flatMap((s) => s.tags ?? [])).toEqual([]);
    const last = g.sections.at(-1)!;
    expect([last.id, last.closing]).toEqual(["more", true]);
    expect(last.links).toEqual([
      ["이용약관", "/terms"],
      ["1:1 문의", "/support"],
    ]);
    expect(g.sections.filter((s) => s.closing).map((s) => s.id)).toEqual(["more"]);
  });

  it("배상 한도는 설정값에서 읽는다", () => {
    expect(text(termsDoc(prices, 123_000))).toContain("123,000원");
    expect(text(disputeDoc({ ...SITE_INFO, compensationCapKrw: 77_000 }))).toContain("77,000원");
  });

  it("처리를 맡기는 곳·보호책임자·문의 이메일은 설정값에서 읽고, 비면 자리표시가 남는다", () => {
    const filled = privacyDoc({ ...SITE_INFO, supportEmail: "help@example.com", privacyOfficer: { name: "김보호", title: "대표", contact: "02-1" }, vendors: { ...SITE_INFO.vendors, carrier: "예시택배", courierBroker: "예시중개" } });
    expect(text(filled)).toContain("help@example.com");
    expect(text(filled)).toContain("김보호");
    expect(text(filled)).toContain("택배사 — 예시택배");
    expect(openItems(privacyDoc({ ...SITE_INFO, vendors: { ...SITE_INFO.vendors, carrier: "" } })).some((t) => t.includes("택배사 (출시 전 기재)"))).toBe(true);
    // 택배사 칸 — CJ대한통운 택배기사와 개인 계약(DECISIONS 2026-12-02 「로지아이를 쓰지 않는다」)
    expect(text(privacyDoc())).toContain("택배사 — CJ대한통운㈜");
    expect(text(privacyDoc())).not.toContain("로지아이");
    // 택배 예약 업체는 있을 때만 이름 그대로 줄을 두고, 비면 줄 자체가 없다(자리표시도 없다)
    expect(text(filled)).toContain('{"title":"예시중개","fields":[["위탁 업무","택배 예약·송장 출력"]]}');
    const noBroker = privacyDoc({ ...SITE_INFO, vendors: { ...SITE_INFO.vendors, courierBroker: "" } });
    expect(text(noBroker)).not.toContain("택배 예약");
    expect(openItems(noBroker).some((t) => t.includes("택배 예약 업체"))).toBe(false);
    // 알림톡·문자(인증번호) 발송 업체는 솔라피(DECISIONS 2026-10-29 (2)), 가입 확인은 인증번호·카카오 서명 — 옛 「카카오톡 본인 확인」 문장이 없다(2026-12-03)
    expect(text(privacyDoc())).toContain("알림톡 발송 대행사 — 솔라피 주식회사");
    expect(text(privacyDoc())).toContain('"title":"휴대폰 번호 확인"');
    expect(text(privacyDoc())).not.toContain("카카오 본인 확인 거래 식별값");
    expect(text(privacyDoc())).not.toContain("카카오톡 재인증");
    // 메일 발송 대행사는 Resend(운영사 Plus Five Five, Inc.) — 2026-12-03
    expect(text(privacyDoc())).toContain("메일 발송 대행사 — Plus Five Five, Inc.(Resend)");
    // 6항 국외 이전 — 메일 업체가 있으면 이전 표(국가·항목·연락처), 없으면 「이전하지 않습니다」
    const abroad = (d: LegalDoc) => JSON.stringify(d.sections.find((x) => x.id === "abroad"));
    expect(abroad(privacyDoc())).toContain("일본(메일 발송), 미국(발송 기록 저장)");
    expect(abroad(privacyDoc())).toContain("support@resend.com");
    expect(abroad(privacyDoc())).not.toContain("국외로 이전하지 않습니다");
    const noMail = privacyDoc({ ...SITE_INFO, vendors: { ...SITE_INFO.vendors, mail: "" } });
    expect(abroad(noMail)).toContain("국외로 이전하지 않습니다");
    expect(abroad(noMail)).not.toContain("이전 국가");
  });

  it("delivery-status INV-DS10 · my-account INV-A16: 배송 조회 결과 원본은 보관하지 않는다 — 배송 단계·시각만 거래 기록 5년에, 주소 사본 출고 + 14일 상한은 그대로", () => {
    const retention = JSON.stringify(privacyDoc().sections.find((s) => s.id === "retention"));
    const outsource = JSON.stringify(privacyDoc().sections.find((s) => s.id === "outsource"));
    expect(retention).not.toContain("배송 조회 결과");
    expect(text(privacyDoc())).not.toContain("90일간 보관");
    expect(retention).toContain('{"title":"선물·결제·배송 단계 기록(배송 조회 서비스에서 받은 배송 단계와 그 시각 포함), 검수 기록, 주소 열람 기록","fields":[["보유 기간","해당 선물의 마지막 기록 시점(선물 등록·결제·환불·취소·사무실의 상자 처리·배송 단계 중 가장 늦은 시점)부터 5년"]]}');
    expect(outsource).toContain("배송 단계와 그 시각만 저장하며, 택배사가 기록한 처리 장소·수령인 표시 등 나머지 내용은 저장하지 않습니다.");
    expect(retention).toContain("배달 완료가 확인되지 않으면 출고가 확정된 후 14일이 지난 때에 삭제합니다.");
  });

  it("제3자 제공 절에 제주·도서 할증으로 크리에이터 주소 지역이 팬에게 드러나는 범위를 적는다(DECISIONS 2026-11-07, payment INV-M24)", () => {
    const provide = privacyDoc().sections.find((s) => s.id === "provide");
    const text = JSON.stringify(provide);
    expect(text).toContain("제주·도서 지역");
    expect(text).toContain("주소는 표시하지 않습니다");
  });

  it("출시 기념 요금·할인 줄이 없다(2026-10-14 적용하지 않기로 함)", () => {
    for (const doc of Object.values(docs)) expect(text(doc)).not.toMatch(/출시 기념|할인/);
  });

  it("보안 안내 그림은 팬 → 사무실 → 송장 출력 때만 주소 열람 → 크리에이터 네 칸이다", () => {
    expect(SECURITY_FLOW.map((s) => s.title)).toEqual(["팬", "팬꾹", "송장을 출력할 때만 주소 열람", "크리에이터"]);
  });
});

describe("환불 규정 — 상자 크기별 반송 택배비 (카드 d98 ①)", () => {
  const ret = refundDoc(prices).sections.find((s) => s.id === "return")!;

  it("반송 방법 절에 크기별 반송 택배비 표가 있고, 넘겨받은 공개 요금표 값을 그린다", () => {
    const tables = ret.blocks.filter((b) => b.kind === "rows");
    expect(tables).toHaveLength(1);
    const rows = tables[0]!.kind === "rows" ? tables[0]!.rows : [];
    expect(rows.map((r) => [r.title, r.fields])).toEqual([
      ["소형", [["반송 택배비", "4,111원"]]],
      ["중형", [["반송 택배비", "5,222원"]]],
      ["대형", [["반송 택배비", "6,333원"]]],
    ]);
  });

  it("표 바로 앞 문장이 「결제 당시의 금액으로 계산」을 말한다 — 표의 숫자가 지금 금액이라는 것을 함께 읽는다", () => {
    const at = ret.blocks.findIndex((b) => b.kind === "rows");
    const before = JSON.stringify(ret.blocks.slice(0, at));
    expect(before).toContain("결제 당시의 금액으로 계산합니다");
    expect(JSON.stringify(ret.blocks[at - 1])).toContain("현재");
  });

  it("검수비·서비스료는 숫자로 쓰지 않는다 — 받는 값 − 역조공 값(검수비)·나머지(서비스료) 금액이 글에 없다", () => {
    const all = text(docs.refund!);
    // 검수비 = 1,000 · 1,000 · 3,000 / 서비스료 = 1,000 · 2,000 · 3,000 (위 prices)
    for (const n of ["1,000원", "2,000원", "3,000원"]) expect(all).not.toContain(n);
  });
});

describe("개인정보처리방침 — 전자서명 인증 조항(카카오 이용기관 심사 요건)", () => {
  const pv = privacyDoc();
  const section = (id: string) => JSON.stringify(pv.sections.find((s) => s.id === id));

  it("수집 항목에 연계정보(CI)는 수집·저장하지 않는다고 적는다", () => {
    const collect = section("collect");
    expect(collect).toContain("연계정보(CI)");
    expect(collect).toContain("수집·저장하지 않습니다.");
    expect(collect).toContain("본인 일치 확인 외 목적으로 사용하지 않고 즉시 파기합니다.");
  });

  it("전자서명 조항이 중계 업체·보관 항목·CI 를 다른 수단으로 확보한다는 것을 적는다", () => {
    const sign = section("e-signature");
    expect(sign).toContain("㈜드림시큐리티가 중계합니다");
    expect(sign).toContain("서명값, 서명 원문의 해시, 서명 시각, 서명 방식만 보관합니다");
    expect(sign).toContain("카카오가 아닌 다른 인증수단으로 확보합니다");
  });

  it("위탁 표에 ㈜드림시큐리티를 전자서명 인증 중계로 적는다", () => {
    const row = pv.sections.find((s) => s.id === "outsource")!.blocks.flatMap((b) => (b.kind === "rows" ? b.rows : [])).find((r) => r.title === "㈜드림시큐리티");
    expect(row?.fields[0]?.[1]).toMatch(/^전자서명 인증 중계/);
  });

  it("업체 이름이 비면 위탁 표 제목이 빈칸 표시로 남는다(이름을 지어내지 않는다)", () => {
    const blank = privacyDoc({ ...SITE_INFO, vendors: { ...SITE_INFO.vendors, kakaoAuth: "" } });
    expect(JSON.stringify(blank)).not.toContain("드림시큐리티");
  });
});

// 2026-12-03 약관·처리방침 개정 1단계 — 실제 동작(솔라피 발송·서명 연결 삭제·휴대폰 암호화와 대표 열람 기록)과 법정 기재 항목(권익침해 구제방법)
describe("처리방침 2026-12-03 개정 — 실제 동작과 법정 항목", () => {
  const pv = privacyDoc();
  const section = (id: string) => JSON.stringify(pv.sections.find((s) => s.id === id));
  it("위탁 표에 솔라피를 인증번호·알림의 알림톡과 문자 발송으로 적는다", () => {
    expect(section("outsource")).toContain("알림톡 발송 대행사 — 솔라피 주식회사");
    expect(section("outsource")).toContain("카카오 알림톡·문자 발송(가입·휴대폰 번호 변경 인증번호");
  });
  it("승인 서명 연결 정보의 삭제 시점(탈퇴·번호 변경)을 보유 기간에 적는다", () => {
    expect(section("retention")).toContain("승인 서명 연결 정보(이름·생년월일·휴대폰 번호)");
    expect(section("retention")).toContain("휴대폰 번호를 바꾸면 그때 삭제");
  });
  it("가입 휴대폰 번호 암호화와 대표의 번호 열람 기록을 보호 조치에 적고, 운영자 화면 문장이 대표 열람과 어긋나지 않는다", () => {
    expect(section("safety")).toContain("가입한 휴대폰 번호는 암호화하여 저장합니다");
    expect(section("safety")).toContain("열람한 사람·시각·대상 계정을 기록하며, 이 기록은 1년 동안 보관합니다");
    expect(section("provide")).not.toContain("실명·주소·휴대폰 번호를 표시하지 않으며");
    expect(section("provide")).toContain("전체 번호는 대표만 열람할 수 있습니다");
  });
  it("권익침해 구제방법에 네 기관을 적는다", () => {
    const remedy = section("remedy");
    for (const org of ["개인정보분쟁조정위원회: 1833-6972", "개인정보침해신고센터: 국번 없이 118", "대검찰청: 국번 없이 1301", "경찰청: 국번 없이 182"]) {
      expect(remedy).toContain(org);
    }
  });
});

describe("약관 2026-12-03 개정 — 미성년자 결제", () => {
  it("제7조에 만 19세 미만 결제의 법정대리인 동의와 취소권·예외를 적는다", () => {
    const fee = JSON.stringify(docs.terms!.sections.find((s) => s.id === "fee"));
    expect(fee).toContain("만 19세 미만 회원이 결제하려면 법정대리인의 동의가 필요합니다");
    expect(fee).toContain("회원 본인이나 법정대리인이 취소할 수 있습니다");
    expect(fee).toContain("법정대리인이 쓰도록 허락한 재산의 범위");
  });
});
