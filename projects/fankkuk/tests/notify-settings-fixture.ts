import { toNotificationSettings, type NotificationSettings } from "@/entities/notification/model/notification-settings";

// 시험용 알림 수신 설정 — my_notification_settings 가 돌려주는 모양 그대로(마이그레이션 20261211000200 의 notification_item_catalog 순서).
// 끌 수 있는지는 DB 목록을 옮긴 것이다 — 화면은 이 값만 보고 그린다(notification-preferences INV-NP4).

const CATALOG: [key: string, category: string, offable: boolean, audience: string][] = [
  ["gift_approved", "progress", true, "fan"],
  ["shipped", "progress", true, "both"],
  ["delivered", "progress", true, "fan"],
  ["gift_reply", "progress", true, "fan"],
  ["payment_done", "request", false, "fan"],
  ["approval_request", "request", false, "creator"],
  ["creator_check", "request", false, "creator"],
  ["difference_due", "request", false, "fan"],
  ["return_address", "request", false, "both"],
  ["revgift_offer", "request", false, "fan"],
  ["hold_fan", "trouble", true, "fan"],
  ["hold", "trouble", true, "creator"],
  ["box_no_code", "trouble", true, "both"],
  ["box_missing", "trouble", false, "fan"],
  ["gift_pending_box", "trouble", true, "fan"],
  ["gift_undelivered", "trouble", true, "fan"],
  ["payment_canceled", "trouble", true, "fan"],
];

export function rawNotifySettings(o: { channels?: Record<string, string>; off?: string[]; templates?: string[] } = {}) {
  return {
    channels: { progress: "kakao", request: "kakao", trouble: "kakao", ...o.channels },
    items: CATALOG.map(([key, category, offable, audience]) => ({
      key,
      category,
      audience,
      offable,
      enabled: !(o.off ?? []).includes(key),
      kakao_template: (o.templates ?? CATALOG.map((c) => c[0])).includes(key),
    })),
  };
}

export function notifySettings(o: Parameters<typeof rawNotifySettings>[0] = {}): NotificationSettings {
  const s = toNotificationSettings(rawNotifySettings(o));
  if (!s) throw new Error("시험용 알림 설정 꼴이 틀렸다");
  return s;
}
