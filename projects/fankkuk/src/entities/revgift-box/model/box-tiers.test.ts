import { describe, expect, it } from "vitest";
import { estimateKrw, estimateParts } from "./box-tiers";

// 2페이지 금액 나눔(표시용, INV-GB13) — 합계는 estimateKrw 와 같고, 택배비 + 서비스료 = 합계
const PRICE = { fees: { xsmall: 3000, small: 3500, medium: 4400, large: 5500 }, serviceFeeKrw: 700, earlyFeeKrw: 300, earlyLeft: 0 };

describe("estimateParts", () => {
  it("고른 구간 요금 합이 택배비, 나머지가 서비스료 — 혜택이 없으면 모두 정가 인원", () => {
    const chosen = ["small", "large", null] as const;
    const p = estimateParts(chosen, PRICE);
    expect(p.total).toBe(estimateKrw(chosen, PRICE));
    expect(p.shipping).toBe(PRICE.fees.small + PRICE.fees.large);
    expect(p.service).toBe(PRICE.serviceFeeKrw * 2);
    expect(p.count).toBe(2);
    expect(p.early).toBe(0);
    expect(p.regular).toBe(2);
  });

  it("초기 크리에이터 혜택이 이번 달 남은 건수까지만 붙는다 — 혜택 인원·정가 인원으로 나뉘고 합계는 그대로", () => {
    const price = { ...PRICE, earlyLeft: 1 };
    const p = estimateParts(["small", "small"], price);
    expect(p.total).toBe(estimateKrw(["small", "small"], price));
    expect(p.service).toBe(price.earlyFeeKrw + price.serviceFeeKrw);
    expect(p.shipping + p.service).toBe(p.total);
    expect(p.early).toBe(1);
    expect(p.regular).toBe(1);
  });

  it("남은 건수가 인원보다 많으면 모두 혜택, 혜택 값이 정가와 같으면 혜택 인원 0", () => {
    expect(estimateParts(["small", "small"], { ...PRICE, earlyLeft: 30 })).toMatchObject({ early: 2, regular: 0, service: 600 });
    expect(estimateParts(["small"], { ...PRICE, earlyFeeKrw: 700, earlyLeft: 30 })).toMatchObject({ early: 0, regular: 1 });
  });

  it("아무도 고르지 않으면 전부 0", () => {
    expect(estimateParts([null, null], PRICE)).toEqual({ total: 0, shipping: 0, service: 0, count: 0, early: 0, regular: 0 });
  });
});
