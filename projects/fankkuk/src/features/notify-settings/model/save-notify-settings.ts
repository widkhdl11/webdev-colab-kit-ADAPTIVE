import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NOTIFICATION_CATEGORIES, NOTIFICATION_CHANNELS, toNotificationSettings, type NotificationSettings } from "@/entities/notification/model/notification-settings";
import type { Viewer } from "@/entities/session/model/viewer";
import { SAVE_FAILED_TEXT } from "./notify-draft";

// 알림 수신 설정 저장(notification-preferences INV-NP1). 요청한 사람의 세션 클라이언트로 save_my_notification_settings 를 부른다 —
// 계정 인자가 없어 DB 가 로그인 토큰의 계정 값만 고친다. 받는 방법·키·끌 수 없는 알림 끄기는 DB 가 다시 검사하고 거부한다(하나라도 틀리면 아무것도 저장하지 않음).
// 앱 서버는 꼴만 먼저 거른다. 팬·크리에이터만 — 운영자 계정은 이 화면이 없다.

export type SaveNotifySettingsDeps = { client: Pick<SupabaseClient, "rpc">; viewer: Viewer | null };

export type SaveNotifySettingsResult =
  /** settings: 화면 모양 · wire: DB 가 돌려준 모양 그대로(응답 본문 — 브라우저가 같은 toNotificationSettings 로 다시 읽는다) */
  | { ok: true; settings: NotificationSettings; wire: unknown }
  | { ok: false; status: 400 | 401 | 403; message: string };

const MAX_ITEM_KEYS = 32;

const bodySchema = z.object({
  channels: z.partialRecord(z.enum(NOTIFICATION_CATEGORIES), z.enum(NOTIFICATION_CHANNELS)),
  // 키 목록은 DB 가 정본이다 — 앱은 꼴만 본다(모르는 키는 DB 가 22023 으로 거부)
  // 키 개수 상한 — 화면의 스위치는 17개다. 큰 본문을 DB 까지 넘기지 않는다
  items: z.record(z.string().min(1).max(64), z.boolean()).refine((items) => Object.keys(items).length <= MAX_ITEM_KEYS),
});

export async function saveNotifySettings(deps: SaveNotifySettingsDeps, body: unknown): Promise<SaveNotifySettingsResult> {
  if (!deps.viewer) return { ok: false, status: 401, message: "로그인이 필요합니다." };
  if (deps.viewer.role !== "fan" && deps.viewer.role !== "creator") return { ok: false, status: 403, message: SAVE_FAILED_TEXT };
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return { ok: false, status: 400, message: SAVE_FAILED_TEXT };
  const { data, error } = await deps.client.rpc("save_my_notification_settings", { p_channels: parsed.data.channels, p_items: parsed.data.items });
  if (error) {
    // 22023: 모르는 묶음·받는 방법·키 · 42501: 끌 수 없는 알림 끄기(로그인은 위에서 확인했다) — 둘 다 저장하지 않았다
    if (error.code === "22023" || error.code === "42501") return { ok: false, status: 400, message: SAVE_FAILED_TEXT };
    throw new Error(`알림 설정을 저장하지 못했다: ${error.code}`);
  }
  const settings = toNotificationSettings(data);
  if (!settings) throw new Error("저장한 알림 설정의 꼴이 틀렸다");
  return { ok: true, settings, wire: data };
}
