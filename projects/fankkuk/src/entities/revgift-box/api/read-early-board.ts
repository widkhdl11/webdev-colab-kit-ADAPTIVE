import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

// 메인 초기 크리에이터 판의 공개 읽기(revgift-box INV-GB24). 누구나 부르는 DB 함수(early_creator_board)라 손님 클라이언트로도 읽는다.
// 돌려받는 값은 한도·찬 자리 수·판에 그릴 크리에이터 ID(순번 순서)뿐이다 — 모르는 칸(순번 숫자·받은 시각 등)이 섞여 오면 받지 않고 실패한다.

export type EarlyBoard = { max: number; taken: number; ids: readonly string[] };

const row = z
  .object({
    max_seats: z.number().int().positive(),
    taken: z.number().int().nonnegative(),
    ids: z.array(z.guid()),
  })
  .strict();

/** 응답(한 줄짜리 표) → 판 값. 꼴이 다르면 null */
export function earlyBoardFrom(data: unknown): EarlyBoard | null {
  const p = z.array(row).length(1).safeParse(data);
  if (!p.success) return null;
  const [d] = p.data;
  if (!d) return null;
  return { max: d.max_seats, taken: d.taken, ids: d.ids };
}

/** 판 값을 읽는다. 못 읽거나 꼴이 다르면 던진다 — 메인은 판 없이 그린다(라우트가 받는다) */
export async function readEarlyBoard(client: Pick<SupabaseClient, "rpc">): Promise<EarlyBoard> {
  const { data, error } = await client.rpc("early_creator_board");
  if (error) throw new Error(`초기 크리에이터 판을 읽지 못했다: ${error.code}`);
  const board = earlyBoardFrom(data);
  if (!board) throw new Error("초기 크리에이터 판 응답의 꼴이 다르다");
  return board;
}
