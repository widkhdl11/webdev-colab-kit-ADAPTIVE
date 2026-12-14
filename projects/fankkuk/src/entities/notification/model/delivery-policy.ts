// 알림 종류와 묶음·끌 수 있는지 (notification-preferences INV-NP2·NP4, notifications 「알림 종류와 끌 수 있는지」 표 — 2026-12-11 개정).
// 정본은 스펙의 표이고 시험이 이 목록과 표를 맞대어 본다. 실제로 보낼지·어느 통로로 보낼지는 DB 가 보내는 순간에 정한다
// (public.notification_send_decision) — 이 목록은 안내 문구를 만드는 거울이다. DB 판정과 이 목록이 같은지는 통합 시험이 본다.

export const NOTIFICATION_KINDS = [
  "approval_request",
  // 승인 재알림 — 결제 완료 3일째·6일째(notification-batching INV-NB2)
  "approval_reminder",
  "arrived",
  "inspected",
  "shipped",
  "in_transit",
  "delivered",
  "hold",
  "box_arrived",
  "hold_fan",
  "box_missing",
  "gift_pending_box",
  "gift_undelivered",
  "difference_due",
  "payment_canceled",
  "difference_canceled",
  "gift_reply",
  "gift_received",
  "creator_check",
  "box_no_code",
  "revgift_offer",
  // 반송 주소 확인과 14일 재알림(INV-N22, office-workflow INV-W15) — 주문을 보낸 사람(팬 선물은 팬, 역조공은 보낸 크리에이터)에게
  "return_address",
  "return_address_reminder",
  // 「한 번에 받기」를 켠 크리에이터의 승인 대기 묶음(「승인 대기 N건」, notification-batching INV-NB5 ② — 2026-12-11). 승인 요청 줄에 들어 끌 수 없다
  "status_digest",
  // 2026-12-09 알림 채널 정리 — 결제 완료(INV-N23) · 크리에이터가 승인함(INV-N24) · 1:1 문의 답변(INV-N25) · 채널 인증 안내 메일(INV-N26)
  "payment_done",
  "gift_approved",
  "inquiry_reply",
  "channel_verify",
  // 선물함 결제 요청(INV-N27, 2026-12-14) — 선물함 명세서가 나오면 주인 크리에이터에게
  "revgift_box_invoice",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationAudience = "fan" | "creator";

/**
 * 2026-12-09 알림을 끈 종류 — 입고·검수 끝·상자 도착·받았다고 확인(notifications INV-N3·N14, 종류 표). DB 가 더 만들지 않는다.
 * 그 전에 생긴 줄을 보내고 운영자 화면에 이름을 보이려고 종류 목록에는 남긴다. 메일 문구 모음에서는 뺀다.
 */
export const RETIRED_KINDS = ["arrived", "inspected", "box_arrived", "gift_received"] as const satisfies readonly NotificationKind[];

export function isRetiredKind(kind: NotificationKind): boolean {
  return (RETIRED_KINDS as readonly NotificationKind[]).includes(kind);
}

/** 알림 묶음 — 선물·배송 알림(progress) · 확인 요청 알림(request) · 문제 발생 알림(trouble) (notification-preferences 용어) */
export type NotificationCategory = "progress" | "request" | "trouble";

type Policy = {
  /** 설정으로 막을 수 없는가 — 끌 수 없는 알림이거나 항상 가는 알림. DB 의 public.notification_kind_must_deliver 와 같다 */
  mustDeliver: boolean;
  /** 묶음 — 항상 가는 알림은 null */
  category: NotificationCategory | null;
  /** 알림 스위치 키(화면의 알림 줄 하나, 그 줄의 대표 종류 코드) — 항상 가는 알림·없앤 종류는 null */
  itemKey: NotificationKind | null;
  /** 회원이 끌 수 있는가(notification-preferences INV-NP2 ①) */
  offable: boolean;
  /** 설정을 보지 않고 항상 가는가(INV-NP2 ③) — 1:1 문의 답변·채널 인증 안내 */
  always: boolean;
  /** 설정 화면 「끌 수 없는 알림」에 보일 이름 — 꼭 가는 알림만 */
  label: string | null;
  /** 이 종류를 받는 쪽(설정 화면 안내를 고를 때만 쓴다) */
  audience: NotificationAudience;
  /** 다른 쪽도 받는 종류 — 반송 주소 알림은 보낸 사람이 팬이든 크리에이터(보낸 역조공·보낸 팬 선물)든 간다(INV-N22) */
  alsoAudience?: NotificationAudience;
};

type Base = { label: string | null; audience: NotificationAudience; alsoAudience?: NotificationAudience };
/** 끌 수 있는 알림 */
const off = (category: NotificationCategory, itemKey: NotificationKind | null, b: Base): Policy => ({ mustDeliver: false, category, itemKey, offable: true, always: false, ...b, label: null });
/** 끌 수 없는 알림 */
const locked = (itemKey: NotificationKind, b: Base): Policy => ({ mustDeliver: true, category: "request", itemKey, offable: false, always: false, ...b });
/** 항상 가는 알림 */
const always = (b: Base): Policy => ({ mustDeliver: true, category: null, itemKey: null, offable: false, always: true, ...b });

// 새 종류를 더하면 여기서 타입 오류가 난다 — 묶음·끌 수 있는지를 정하지 않은 종류는 만들 수 없다.
// 정본: 화면 명세 docs/ux/pages/notify-settings.md 「알림 줄과 묶음」 표, notifications 「알림 종류와 끌 수 있는지」 표(2026-12-11 req-fankkuk-20261211-1).
// DB 판정(public.notification_kind_policy)과 같은지는 통합 시험이 본다.
export const NOTIFICATION_POLICY: Record<NotificationKind, Policy> = {
  // ── 확인 요청 알림 — 끌 수 없음 ──
  // 승인 요청 · 승인 재알림 · 「한 번에 받기」 묶음(승인 대기 N건)은 한 줄 「승인 요청」이다(notification-batching INV-NB2·NB5)
  approval_request: locked("approval_request", { label: "승인 요청", audience: "creator" }),
  approval_reminder: locked("approval_request", { label: "승인 요청", audience: "creator" }),
  status_digest: locked("approval_request", { label: "승인 요청", audience: "creator" }),
  // 추적기 아님 블루투스·RF 상자를 받을지 묻는다 — 7일 안에 답이 없으면 반송(2026-10-12 (2) D3 ②)
  creator_check: locked("creator_check", { label: "선물 수령 여부 확인", audience: "creator" }),
  difference_due: locked("difference_due", { label: "추가 결제 요청", audience: "fan" }),
  // 반송 주소를 확인하지 않으면 반송되지 않고 30일 뒤 처분된다(INV-N22) — 첫 알림과 재알림이 한 이름으로 보인다
  return_address: locked("return_address", { label: "반송 주소 확인", audience: "fan", alsoAudience: "creator" }),
  return_address_reminder: locked("return_address", { label: "반송 주소 확인", audience: "fan", alsoAudience: "creator" }),
  // 역조공 몫 결제 완료 때·72시간 뒤 받는 팬에게(INV-N20) — 7일 안에 정하지 않으면 받지 않음이 된다
  revgift_offer: locked("revgift_offer", { label: "크리에이터가 보낸 선물 수락 요청", audience: "fan" }),
  // 결제 완료 — 상자 보내는 방법 안내(INV-N23, 2026-12-11)
  payment_done: locked("payment_done", { label: "결제 완료", audience: "fan" }),
  // 선물함 결제 요청(INV-N27, 2026-12-14) — 결제 기한까지 결제하지 않으면 선물이 착불로 돌아간다
  revgift_box_invoice: locked("revgift_box_invoice", { label: "선물함 결제 요청", audience: "creator" }),
  // ── 문제 발생 알림 ──
  // 상자 미도착은 끌 수 없다(30일이 지나면 그 상자가 닫히고 환불이 바뀐다)
  box_missing: { ...locked("box_missing", { label: "미도착 상자", audience: "fan" }), category: "trouble" },
  hold_fan: off("trouble", "hold_fan", { label: null, audience: "fan" }),
  // 검수에서 위치 추적기가 나와 사무실에 보관한 상자(INV-N13). 종류 코드는 처음 이름 그대로
  hold: off("trouble", "hold", { label: null, audience: "creator" }),
  // 6자리 없이 온 상자가 닉네임과 맞았을 때(INV-N21) — 보낸 역조공 몫이면 크리에이터도 받는다
  box_no_code: off("trouble", "box_no_code", { label: null, audience: "fan", alsoAudience: "creator" }),
  gift_pending_box: off("trouble", "gift_pending_box", { label: null, audience: "fan" }),
  gift_undelivered: off("trouble", "gift_undelivered", { label: null, audience: "fan" }),
  payment_canceled: off("trouble", "payment_canceled", { label: null, audience: "fan" }),
  difference_canceled: off("trouble", "payment_canceled", { label: null, audience: "fan" }),
  // ── 선물·배송 알림 ──
  gift_approved: off("progress", "gift_approved", { label: null, audience: "fan" }),
  shipped: off("progress", "shipped", { label: null, audience: "fan" }),
  in_transit: off("progress", "delivered", { label: null, audience: "fan" }),
  delivered: off("progress", "delivered", { label: null, audience: "fan" }),
  gift_reply: off("progress", "gift_reply", { label: null, audience: "fan" }),
  // 2026-12-09 없앤 종류 — 그 전에 생긴 줄만 남아 있다. 스위치 없음, 묶음 받는 방법만 따른다
  arrived: off("progress", null, { label: null, audience: "fan" }),
  inspected: off("progress", null, { label: null, audience: "fan" }),
  box_arrived: off("progress", null, { label: null, audience: "fan" }),
  gift_received: off("progress", null, { label: null, audience: "fan" }),
  // ── 항상 가는 알림 — 설정을 보지 않는다 ──
  // 물은 것의 답이다(INV-N25) — 팬과 크리에이터 모두 문의를 남긴다
  inquiry_reply: always({ label: "1:1 문의 답변", audience: "fan", alsoAudience: "creator" }),
  // 채널 인증 안내 메일(INV-N26)
  channel_verify: always({ label: "채널 인증 안내", audience: "creator" }),
};

export const MUST_DELIVER_KINDS: readonly NotificationKind[] = NOTIFICATION_KINDS.filter((k) => NOTIFICATION_POLICY[k].mustDeliver);

function isKnownKind(kind: string): kind is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(kind);
}

/** 꼭 가는 알림인가. 모르는 종류는 아니다(DB 판정과 같다). */
export function isMustDeliver(kind: string): boolean {
  return isKnownKind(kind) && NOTIFICATION_POLICY[kind].mustDeliver;
}

/** 설정 화면 「끌 수 없는 알림」 목록 — 받는 쪽의 끌 수 없는 알림 이름(항상 가는 알림은 따로 안내한다), 겹치는 이름은 한 번, 표 순서대로 */
export function mustDeliverLabels(audience: NotificationAudience): string[] {
  const out: string[] = [];
  for (const kind of MUST_DELIVER_KINDS) {
    const p = NOTIFICATION_POLICY[kind];
    if (p.always) continue;
    if ((p.audience === audience || p.alsoAudience === audience) && p.label && !out.includes(p.label)) out.push(p.label);
  }
  return out;
}
