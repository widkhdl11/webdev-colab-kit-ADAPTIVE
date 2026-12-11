import { z } from "zod";
import type { NotificationAudience, NotificationCategory } from "./delivery-policy";

// 알림 수신 설정 화면이 받는 모양 — DB 함수 my_notification_settings · save_my_notification_settings 가 돌려주는 값 그대로
// (notification-preferences INV-NP4: 끌 수 있는지·카카오 템플릿 유무는 DB 판정과 같은 값에서 온다. 화면이 따로 목록을 들지 않는다).
// 응답은 신뢰 경계 밖이라 꼴을 검사한다.

export const NOTIFICATION_CATEGORIES = ["progress", "request", "trouble"] as const satisfies readonly NotificationCategory[];

export const NOTIFICATION_CHANNELS = ["kakao", "email", "none"] as const;
export type NotificationChannelChoice = (typeof NOTIFICATION_CHANNELS)[number];

export type NotificationSettingItem = {
  /** 알림 스위치 키 — 그 줄의 대표 종류 코드 */
  key: string;
  category: NotificationCategory;
  audience: NotificationAudience | "both";
  offable: boolean;
  enabled: boolean;
  /** 카카오 템플릿이 있는가 — 없으면 카카오톡 알림을 골라도 메일로 간다(INV-NP2 ①) */
  kakaoTemplate: boolean;
};

export type NotificationSettings = {
  channels: Record<NotificationCategory, NotificationChannelChoice>;
  items: NotificationSettingItem[];
};

const category = z.enum(NOTIFICATION_CATEGORIES);
const channel = z.enum(NOTIFICATION_CHANNELS);

const settingsSchema = z.object({
  channels: z.object({ progress: channel, request: channel, trouble: channel }),
  items: z.array(
    z.object({
      key: z.string().min(1),
      category,
      audience: z.enum(["fan", "creator", "both"]),
      offable: z.boolean(),
      enabled: z.boolean(),
      kakao_template: z.boolean(),
    }),
  ),
});

/** DB 값을 화면 모양으로. 꼴이 틀리면 null */
export function toNotificationSettings(raw: unknown): NotificationSettings | null {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    channels: parsed.data.channels,
    items: parsed.data.items.map((i) => ({
      key: i.key,
      category: i.category,
      audience: i.audience,
      offable: i.offable,
      // 끌 수 없는 알림은 저장 값과 상관없이 켬이다(DB 도 그렇게 준다 — 다시 한 번 맞춘다)
      enabled: !i.offable || i.enabled,
      kakaoTemplate: i.kakao_template,
    })),
  };
}

/** 그 역할이 받는 알림 줄만 — 표 순서 그대로 */
export function itemsFor(settings: NotificationSettings, audience: NotificationAudience): NotificationSettingItem[] {
  return settings.items.filter((i) => i.audience === audience || i.audience === "both");
}
