import type { SupabaseClient } from "@supabase/supabase-js";
import { toNotificationSettings, type NotificationSettings } from "../model/notification-settings";

/** 로그인한 계정 자기 알림 수신 설정(my_notification_settings — 계정은 로그인 토큰으로 정해진다, notification-preferences INV-NP1·NP4).
 *  못 읽거나 꼴이 틀리면 던진다 — 설정 화면은 이 값 없이 그릴 수 없다(숨기지 않고 오류로 드러낸다). */
export async function readMyNotificationSettings(client: Pick<SupabaseClient, "rpc">): Promise<NotificationSettings> {
  const { data, error } = await client.rpc("my_notification_settings");
  if (error) throw new Error(`알림 설정을 읽지 못했다: ${error.code}`);
  const settings = toNotificationSettings(data);
  if (!settings) throw new Error("알림 설정의 꼴이 틀렸다");
  return settings;
}
