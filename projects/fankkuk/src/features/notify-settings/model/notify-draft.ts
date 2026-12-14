import type { NotificationAudience, NotificationCategory } from "@/entities/notification/model/delivery-policy";
import {
  itemsFor,
  NOTIFICATION_CATEGORIES,
  type NotificationChannelChoice,
  type NotificationSettingItem,
  type NotificationSettings,
} from "@/entities/notification/model/notification-settings";

// 알림 설정 화면(UX 명세 docs/ux/pages/notify-settings.md, 시안 C3)의 값 — 묶음별 받는 방법과 알림 스위치, 그리고 그것으로 정해지는 안내.
// 끌 수 있는지·카카오 템플릿 유무는 DB 가 준 값(notification-preferences INV-NP4)만 쓴다 — 여기에 끌 수 없는 목록을 따로 두지 않는다.
// 이 파일이 따로 가진 것은 화면에 보일 이름·설명 문구뿐이다(명세 「알림 줄과 묶음」 표, 시안 data.js).

export const CATEGORY_NAME: Record<NotificationCategory, string> = {
  progress: "선물·배송 알림",
  request: "확인 요청 알림",
  trouble: "문제 발생 알림",
};

export const CHANNEL_LABEL: Record<NotificationChannelChoice, string> = {
  kakao: "카카오톡 알림",
  email: "이메일 알림",
  none: "알림 받지 않기",
};

type Copy = { name: string; desc: string };

// 키 → 화면 이름·설명. 같은 키라도 받는 쪽마다 문구가 다르면 creator 를 따로 둔다
const ITEM_COPY: Record<string, { fan?: Copy; creator?: Copy }> = {
  gift_approved: { fan: { name: "선물 승인 완료", desc: "크리에이터가 내 선물을 승인하면 알려 드립니다" } },
  shipped: {
    fan: { name: "배송 시작", desc: "팬꾹이 선물을 크리에이터에게 발송하면 알려 드립니다 · 2시간 안에 발송한 선물은 모아서 한 번에" },
    creator: { name: "배송 시작", desc: "팬에게 보낸 선물이 발송되면 알려 드립니다 · 2시간 안에 발송한 선물은 모아서 한 번에" },
  },
  delivered: { fan: { name: "배송 완료", desc: "선물이 크리에이터에게 도착하면 알려 드립니다 · 택배사 연동 후 제공" } },
  gift_reply: { fan: { name: "크리에이터 답장", desc: "크리에이터가 내 선물에 답장을 남기면 알려 드립니다" } },
  payment_done: { fan: { name: "결제 완료", desc: "결제가 끝나면 상자 보내는 방법을 알려 드립니다" } },
  // 밤 시간 규칙은 이 줄의 설명에 적는다(명세 「알림 줄과 묶음」 아래, notification-batching INV-NB1 ⑤) — 명세 문구 그대로
  approval_request: {
    creator: {
      name: "승인 요청",
      desc: "팬이 선물을 결제하면 알려 드립니다 · 밤 10시부터 아침 8시 사이에 들어온 요청은 아침 8시에 보내 드립니다 · 3일째와 6일째에 한 번 더",
    },
  },
  creator_check: { creator: { name: "받을지 정하기 요청", desc: "검수에서 블루투스·전파 기기 등 받을지 정해야 하는 물건이 나오면 알려 드립니다" } },
  difference_due: { fan: { name: "추가 결제 요청", desc: "도착한 상자가 결제한 크기보다 커서 차액 결제가 필요하면 알려 드립니다" } },
  revgift_box_invoice: { creator: { name: "선물함 결제 요청", desc: "선물함 선물이 팬꾹에 도착해 실측을 마치면 결제 금액과 기한을 알려 드립니다" } },
  return_address: {
    fan: { name: "반송 주소 확인", desc: "상자를 반송할 주소가 필요하면 알려 드립니다 · 기한 전에 한 번 더" },
    creator: { name: "반송 주소 확인", desc: "상자를 반송할 주소가 필요하면 알려 드립니다 · 기한 전에 한 번 더" },
  },
  revgift_offer: { fan: { name: "크리에이터 선물 수락 요청", desc: "크리에이터가 보낸 선물을 받을지 정해야 하면 알려 드립니다" } },
  hold_fan: { fan: { name: "검수 기준에 맞지 않는 상자", desc: "보낸 상자에 보낼 수 없는 물건이 있어 반송해야 하면 알려 드립니다" } },
  hold: { creator: { name: "추적 장치 발견", desc: "받은 선물에서 위치 추적 장치가 나와 신고 여부를 정해야 하면 알려 드립니다" } },
  box_no_code: {
    fan: { name: "코드 미기재 상자", desc: "주소에 6자리 코드가 없는 상자가 도착하면 알려 드립니다" },
    creator: { name: "코드 미기재 상자", desc: "주소에 6자리 코드가 없는 상자가 도착하면 알려 드립니다" },
  },
  box_missing: { fan: { name: "상자 미도착", desc: "결제 후 7일·14일이 지나도 상자가 도착하지 않으면 알려 드립니다 · 25일째 자동 취소 예정 안내" } },
  gift_pending_box: { fan: { name: "거절 후 도착한 상자", desc: "크리에이터가 거절한 선물의 상자가 뒤늦게 도착하면 알려 드립니다" } },
  gift_undelivered: { fan: { name: "선물 전달 실패", desc: "크리에이터가 거절했거나 7일 안에 승인하지 않으면 알려 드립니다" } },
  payment_canceled: { fan: { name: "결제 취소", desc: "결제나 추가 결제가 취소되면 알려 드립니다" } },
};

/** 화면 이름·설명. 문구가 없는 키(DB 에 새로 생긴 줄)는 키를 그대로 이름으로 보인다 — 숨기면 끌 수 없는 알림이 화면에서 빠진다 */
export function itemCopy(key: string, audience: NotificationAudience): Copy {
  const c = ITEM_COPY[key];
  return c?.[audience] ?? c?.fan ?? c?.creator ?? { name: key, desc: "" };
}

/** 카드 아래 늘 보이는 한 줄(명세 요소 목록 「항상 보내는 안내」, notifications INV-N31) */
export const ALWAYS_LINE: Record<NotificationAudience, string> = {
  fan: "인증번호, 계정·보안 안내, 1:1 문의 답변은 수신 설정과 관계없이 발송됩니다.",
  creator: "인증번호, 계정·보안 안내, 채널 인증 안내, 1:1 문의 답변은 수신 설정과 관계없이 발송됩니다.",
};

/** 이메일로 가는 알림 안내 — 묶음의 알림 전부가 카카오 템플릿이 없을 때와 일부만 없을 때 */
export const NO_TEMPLATE_TEXT = "카카오톡 준비 중이라 이메일로 발송됩니다.";
export const NO_TEMPLATE_SOME_TEXT = "일부 알림은 카카오톡 준비 중이라 이메일로 발송됩니다.";

export const SAVE_FAILED_TEXT = "저장하지 못했습니다. 다시 시도해 주세요.";

export type NotifyDraft = {
  channels: Record<NotificationCategory, NotificationChannelChoice>;
  /** 끌 수 있는 알림만 — 끌 수 없는 알림은 늘 켬이라 값을 들지 않는다 */
  items: Record<string, boolean>;
};

export function draftOf(settings: NotificationSettings, audience: NotificationAudience): NotifyDraft {
  const items: Record<string, boolean> = {};
  for (const i of itemsFor(settings, audience)) if (i.offable) items[i.key] = i.enabled;
  return { channels: { ...settings.channels }, items };
}

/** 저장 줄의 dirty 비교용 — 키 순서를 고정한다 */
export function draftSnapshot(d: NotifyDraft): string {
  return JSON.stringify([NOTIFICATION_CATEGORIES.map((c) => d.channels[c]), Object.keys(d.items).sort().map((k) => [k, d.items[k]])]);
}

/** 그 줄이 지금 값으로 받는가 — 끌 수 없는 알림은 늘, 끌 수 있는 알림은 묶음이 「알림 받지 않기」가 아니고 스위치가 켜졌을 때 */
export function rowReceives(item: NotificationSettingItem, d: NotifyDraft): boolean {
  if (!item.offable) return true;
  return d.channels[item.category] !== "none" && d.items[item.key] === true;
}

/** 묶음 줄의 요약 — 「N개 중 M개 받음」, 하나도 받지 않으면 「받지 않음」(시안 C3) */
export function categorySummary(list: readonly NotificationSettingItem[], d: NotifyDraft): string {
  const on = list.filter((i) => rowReceives(i, d)).length;
  return on === 0 ? "받지 않음" : `${list.length}개 중 ${on}개 받음`;
}

/** 받지 않기 안내(`none-notice`) — 그 묶음이 「알림 받지 않기」이고 끌 수 없는 알림이 있을 때만 */
export function noneNotice(category: NotificationCategory, list: readonly NotificationSettingItem[], d: NotifyDraft): string | null {
  if (d.channels[category] !== "none" || !list.some((i) => !i.offable)) return null;
  return `${CATEGORY_NAME[category]} 중 끌 수 없는 알림은 그대로 발송됩니다.`;
}

/** 그 알림이 카카오톡 알림 묶음인데 카카오 템플릿이 없어 메일로 가는가 */
export function showsNoTemplate(item: NotificationSettingItem, d: NotifyDraft): boolean {
  return d.channels[item.category] === "kakao" && !item.kakaoTemplate;
}

/** 이메일로 가는 알림 안내(`no-template-notice`) — 묶음당 한 번, 카카오톡 알림을 고른 묶음에 템플릿이 없는 알림이 하나라도 있을 때 */
export function noTemplateNotice(list: readonly NotificationSettingItem[], d: NotifyDraft): string | null {
  const missing = list.filter((i) => showsNoTemplate(i, d)).length;
  if (missing === 0) return null;
  return missing === list.length ? NO_TEMPLATE_TEXT : NO_TEMPLATE_SOME_TEXT;
}

/** 그 줄의 스위치를 누를 수 없는가 — 끌 수 없는 알림(켜진 채), 또는 묶음이 「알림 받지 않기」인 끌 수 있는 알림(꺼진 채, 저장한 스위치 값은 그대로 둔다) */
export function rowBlocked(item: NotificationSettingItem, d: NotifyDraft): boolean {
  return !item.offable || d.channels[item.category] === "none";
}

/** 저장 요청 본문 — 세 묶음의 받는 방법 전부와 이 역할이 보는 끌 수 있는 알림 스위치 전부 */
export function savePayload(d: NotifyDraft): { channels: NotifyDraft["channels"]; items: Record<string, boolean> } {
  return { channels: { ...d.channels }, items: { ...d.items } };
}
