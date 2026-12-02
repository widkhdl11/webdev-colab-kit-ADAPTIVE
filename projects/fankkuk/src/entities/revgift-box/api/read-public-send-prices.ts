import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ChosenTier } from "../model/box-tiers";

// 「팬에게 보내기」 공개 요금 — 이용약관·FAQ·크리에이터 이용 안내가 쓴다(2026-12-02 사용자, revgift-box INV-GB13~GB17 의 설정값).
// 로그인 전에도 읽는 공개 함수(public_fan_send_prices)라 어느 클라이언트로 불러도 된다. 못 읽거나 꼴이 다르면 금액을 지어내지 않고 실패한다.

export type PublicSendPrices = {
  fees: Readonly<Record<ChosenTier, number>>;
  serviceFeeKrw: number;
  earlyFeeKrw: number;
  earlyMaxRank: number;
  earlyMonthlyLines: number;
  surcharge: Readonly<{ jeju: number; island: number }>;
};

const won = z.number().int().nonnegative();
const row = z
  .object({
    fees: z.object({ xsmall: won, small: won, medium: won, large: won }).strict(),
    service_fee_krw: won,
    early_fee_krw: won,
    early_max_rank: z.number().int().positive(),
    early_monthly_lines: z.number().int().positive(),
    surcharge: z.object({ jeju: won, island: won }).strict(),
  })
  .strict();

/** 응답 → 요금. 꼴이 다르면 null */
export function publicSendPricesFrom(data: unknown): PublicSendPrices | null {
  const p = row.safeParse(data);
  if (!p.success) return null;
  const d = p.data;
  return {
    fees: d.fees,
    serviceFeeKrw: d.service_fee_krw,
    earlyFeeKrw: d.early_fee_krw,
    earlyMaxRank: d.early_max_rank,
    earlyMonthlyLines: d.early_monthly_lines,
    surcharge: d.surcharge,
  };
}

export async function readPublicSendPrices(client: Pick<SupabaseClient, "rpc">): Promise<PublicSendPrices> {
  const { data, error } = await client.rpc("public_fan_send_prices");
  if (error) throw new Error(`팬에게 보내기 요금을 읽지 못했다: ${error.code}`);
  const prices = publicSendPricesFrom(data);
  if (!prices) throw new Error("팬에게 보내기 요금의 꼴이 다르다");
  return prices;
}
