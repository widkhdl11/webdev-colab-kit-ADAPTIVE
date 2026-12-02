import { describe, expect, it } from "vitest";
import { publicSendPricesFrom, readPublicSendPrices } from "./read-public-send-prices";

// 「팬에게 보내기」 공개 요금 읽기(2026-12-02) — 꼴이 맞을 때만 값으로 바꾸고, 못 읽으면 금액을 지어내지 않고 실패한다.

const ok = {
  fees: { xsmall: 3000, small: 3500, medium: 4500, large: 5500 },
  service_fee_krw: 700,
  early_fee_krw: 300,
  early_max_rank: 50,
  early_monthly_lines: 30,
  surcharge: { jeju: 4000, island: 5000 },
};

const client = (res: { data: unknown; error: { code: string } | null }) => ({ rpc: async () => res }) as never;

describe("팬에게 보내기 공개 요금", () => {
  it("꼴이 맞으면 화면이 쓰는 이름으로 옮긴다", () => {
    expect(publicSendPricesFrom(ok)).toEqual({
      fees: ok.fees,
      serviceFeeKrw: 700,
      earlyFeeKrw: 300,
      earlyMaxRank: 50,
      earlyMonthlyLines: 30,
      surcharge: { jeju: 4000, island: 5000 },
    });
  });

  it("구간·할증이 빠지거나 금액이 음수·소수·문자면 null — 모르는 칸(원가 등)이 섞여도 null", () => {
    const { xsmall: _x, ...noXsmall } = ok.fees;
    void _x;
    expect(publicSendPricesFrom({ ...ok, fees: noXsmall })).toBeNull();
    expect(publicSendPricesFrom({ ...ok, surcharge: { jeju: 4000 } })).toBeNull();
    expect(publicSendPricesFrom({ ...ok, service_fee_krw: -1 })).toBeNull();
    expect(publicSendPricesFrom({ ...ok, early_fee_krw: 300.5 })).toBeNull();
    expect(publicSendPricesFrom({ ...ok, fees: { ...ok.fees, medium: "4500" } })).toBeNull();
    expect(publicSendPricesFrom({ ...ok, carrier_cost_krw: 2990 })).toBeNull();
    expect(publicSendPricesFrom(null)).toBeNull();
  });

  it("DB 오류나 다른 꼴이면 예외 — 금액 없이 페이지를 그리지 않는다", async () => {
    await expect(readPublicSendPrices(client({ data: ok, error: null }))).resolves.toMatchObject({ serviceFeeKrw: 700 });
    await expect(readPublicSendPrices(client({ data: null, error: { code: "42883" } }))).rejects.toThrow("42883");
    await expect(readPublicSendPrices(client({ data: { fees: {} }, error: null }))).rejects.toThrow("꼴이 다르다");
  });
});
