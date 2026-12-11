import type { SupabaseClient } from "@supabase/supabase-js";
import { toMyAccount, type MyAccount } from "../model/my-account";

/** 로그인한 사람 자기 내 정보(DB 함수 my_account — 사람은 로그인 토큰으로 정해진다, INV-A3). 못 읽으면 null.
 *  알림 받는 방법은 여기서 읽지 않는다 — entities/notification 의 readMyNotificationSettings(notification-preferences INV-NP4). */
export async function readMyAccount(client: Pick<SupabaseClient, "rpc">): Promise<MyAccount | null> {
  const account = await client.rpc("my_account");
  if (account.error || !Array.isArray(account.data)) return null;
  return toMyAccount(account.data[0]);
}
