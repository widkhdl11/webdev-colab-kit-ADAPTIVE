import { describe, expect, it } from "vitest";
import { SUSPENSION_GROUND_LABEL, SUSPENSION_GROUNDS } from "@/entities/member/model/suspension";
import { termsDoc } from "./terms-doc";

// member-suspension INV-MS7 (S7): 운영자 화면의 정지 사유 선택지는 약관 제16조의 「서비스 이용을 제한할 수 있는」 세 경우와 같다.
// 약관 문장이 바뀌면 이 시험이 실패한다 — 선택지와 DB 검사 값을 같이 고친다.

const prices = {
  small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 },
  medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 },
  large: { priceKrw: 12345, revgiftPriceKrw: 9876, returnShippingKrw: 6500 },
} as const;

describe("정지 사유 선택지 (member-suspension INV-MS7)", () => {
  it("INV-MS7 (S7): 정지 사유 선택지는 약관 제16조의 이용 제한 세 사유와 같은 글·같은 순서다", () => {
    const doc = termsDoc(prices);
    const article = doc.sections.find((s) => s.title.startsWith("제16조"));
    expect(article).toBeDefined();
    const blocks = article?.blocks ?? [];
    const lead = blocks.findIndex((b) => b.kind === "text" && b.text.includes("서비스 이용을 제한할 수 있습니다"));
    const list = blocks[lead + 1];
    expect(list?.kind).toBe("list");
    const items = list && list.kind === "list" ? list.items : [];
    expect(SUSPENSION_GROUNDS.map((g) => SUSPENSION_GROUND_LABEL[g])).toEqual(items);
  });
});
