import { toNotificationSettings, type NotificationSettings } from "@/entities/notification/model/notification-settings";
import type { savePayload } from "../model/notify-draft";

// 브라우저에서 알림 수신 설정을 저장한다(/api/me/notifications). 성공하면 서버가 저장 뒤의 설정을 돌려준다 — 화면은 그 값을 새 기준으로 삼는다.
// ok = 저장됨 / login = 세션이 끝났다 / failed = 저장하지 못했다(명세 `error` 상태 — 문구는 화면이 정한다)

export type SendNotifyOutcome = { kind: "ok"; settings: NotificationSettings } | { kind: "login" } | { kind: "failed" };

export const NOTIFY_SETTINGS_PATH = "/api/me/notifications";

export async function sendNotifySettings(body: ReturnType<typeof savePayload>): Promise<SendNotifyOutcome> {
  try {
    const res = await fetch(NOTIFY_SETTINGS_PATH, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 401) return { kind: "login" };
    if (!res.ok) return { kind: "failed" };
    const data: unknown = await res.json().catch(() => null);
    const settings = toNotificationSettings((data as { settings?: unknown } | null)?.settings);
    return settings ? { kind: "ok", settings } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
