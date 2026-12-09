import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

// 초기 크리에이터 본인 혜택 상태 읽기(revgift-box INV-GB25). 인자 없는 DB 함수(my_early_creator_status)가 로그인 계정만 본다.
// 돌려받는 값은 순번·이번 달 남은 건수·한 달 한도·초기 서비스료 넷뿐이다 — 모르는 칸이 섞여 오면 받지 않고 실패한다.
// 혜택 기간 밖·팬·크리에이터 아님이면 DB 가 null 을 주고, 여기서도 null 이다(화면은 줄을 그리지 않는다).

export type EarlyStatus = { rank: number; left: number; monthly: number; feeKrw: number };

const row = z
  .object({
    rank: z.number().int().positive(),
    left_lines: z.number().int().nonnegative(),
    monthly_lines: z.number().int().positive(),
    early_fee_krw: z.number().int().nonnegative(),
  })
  .strict();

/** 응답 → 상태. null 이면 null(대상 아님), 꼴이 다르면 던진다 */
export function earlyStatusFrom(data: unknown): EarlyStatus | null {
  if (data === null) return null;
  const p = row.safeParse(data);
  if (!p.success) throw new Error("초기 크리에이터 상태 응답의 꼴이 다르다");
  return { rank: p.data.rank, left: p.data.left_lines, monthly: p.data.monthly_lines, feeKrw: p.data.early_fee_krw };
}

/** 로그인한 크리에이터 자신의 혜택 상태. 못 읽으면 던진다 — 홈은 줄 없이 그린다(라우트가 받는다) */
export async function readMyEarlyStatus(client: Pick<SupabaseClient, "rpc">): Promise<EarlyStatus | null> {
  const { data, error } = await client.rpc("my_early_creator_status");
  if (error) throw new Error(`초기 크리에이터 상태를 읽지 못했다: ${error.code}`);
  return earlyStatusFrom(data);
}
