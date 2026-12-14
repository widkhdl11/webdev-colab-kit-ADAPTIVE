import type { SupabaseClient } from "@supabase/supabase-js";
import { waitingGiftBoxesFromRows, type WaitingGiftBox } from "../model/waiting-boxes";

// 「상자를 기다리는 선물함」 읽기 (revgift-box INV-GB27). 로그인한 운영자의 세션 클라이언트로 부른다 —
// 운영자가 아니면 DB 가 42501 로 거부한다. 관리자(서비스) 키는 쓰지 않는다. 꼴이 다른 답은 오류로 던진다.
export async function readWaitingGiftBoxes(client: Pick<SupabaseClient, "rpc">): Promise<WaitingGiftBox[]> {
  const { data, error } = await client.rpc("office_gift_box_waiting");
  if (error) throw new Error(`상자를 기다리는 선물함을 읽지 못했다: ${error.code}`);
  const parsed = waitingGiftBoxesFromRows(data);
  if (parsed === null) throw new Error("상자를 기다리는 선물함의 형식이 다르다");
  return parsed;
}
