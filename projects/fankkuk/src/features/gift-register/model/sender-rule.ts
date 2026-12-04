import type { ViewerRole } from "@/entities/session/model/viewer";

// 누가 이 크리에이터에게 선물을 보낼 수 있는가 (session-login INV-L3·INV-L8·INV-L9).
// - 보내는 사람: 팬·크리에이터. 운영자는 못 보낸다(INV-L3).
// - 크리에이터는 자기 자신에게 못 보낸다(INV-L8).
// - 팬·크리에이터 모두 보내는 사람이 받는 크리에이터를 팔로우하고 있어야 한다(INV-L9, 2026-10-07 바뀜 — 카드 d41).
//   받는 쪽이 보내는 쪽을 팔로우한 것은 세지 않는다.
// - 받는 크리에이터가 채널 인증 전이면 못 보낸다(creator-verification INV-V22, 2026-12-04) — 보내는 쪽 인증은 보지 않는다.

/**
 * 보내는 사람과 받는 크리에이터 사이. receiverIsSelf 는 크리에이터가 자기 페이지로 보낼 때만 참이 된다.
 * receiverVerified 는 받는 크리에이터의 채널 인증(creators.identity_verified) — INV-V22.
 */
export type CreatorRelation = { receiverIsSelf: boolean; senderFollows: boolean; receiverVerified: boolean };

/** moving = 받는 크리에이터가 채널 이사 중(creator-verification INV-V12) — DB 등록 함수만 판정한다(화면은 안내만). */
/** resting·limit = 받는 크리에이터가 쉬는 중·이번 달 한도에 닿음(creator-receiving INV-B2·B4) — 역시 DB 등록 함수가 판정한다. */
/** hard_item = 고른 종류를 크리에이터가 「등록 막기」로 둠(hard-items INV-H7) — DB 등록 함수가 판정한다. */
/** unsigned = 받는 크리에이터가 승인 서명을 연결하지 않음(approval-signature INV-S16) — DB 주문 생성이 판정한다. */
/** unverified = 받는 크리에이터가 채널 인증 전(creator-verification INV-V22) — 서버가 먼저 보고 DB 등록 함수도 따로 판정한다(INV-V24). */
export type SenderRefusal = "role" | "self" | "no_follow" | "unknown_creator" | "moving" | "resting" | "limit" | "hard_item" | "unsigned" | "unverified";
export type SenderVerdict = { ok: true } | { ok: false; reason: SenderRefusal };

/** 역할만으로 정해지는 부분. 허락된 역할이면 관계(decideSender)를 더 본다. */
export function senderRoleAllowed(role: ViewerRole): boolean {
  return role === "fan" || role === "creator";
}

export function decideSender(role: ViewerRole, relation: CreatorRelation | null): SenderVerdict {
  if (!senderRoleAllowed(role)) return { ok: false, reason: "role" };
  // 받는 크리에이터를 찾지 못했으면 보내지 않는다(없는 크리에이터)
  if (!relation) return { ok: false, reason: "unknown_creator" };
  if (relation.receiverIsSelf) return { ok: false, reason: "self" };
  // INV-V22: 인증 전 판정은 팔로우보다 먼저다 — DB 등록 함수의 순서(인증 확인 → … → 팔로우 확인)와 같은 사유로 답한다
  if (!relation.receiverVerified) return { ok: false, reason: "unverified" };
  if (!relation.senderFollows) return { ok: false, reason: "no_follow" };
  return { ok: true };
}

export const SENDER_REFUSAL_MESSAGE: Record<SenderRefusal, string> = {
  role: "팬 또는 크리에이터 계정으로 로그인해 주세요.",
  self: "본인에게는 선물을 보낼 수 없습니다.",
  no_follow: "선물을 보낼 크리에이터를 먼저 팔로우해 주세요.",
  unknown_creator: "현재 이 크리에이터에게 선물을 보낼 수 없습니다.",
  moving: "채널 변경 확인 중에는 선물을 보낼 수 없습니다. 확인 완료 후 다시 시도해 주세요.",
  resting: "현재 선물 받기를 중단한 크리에이터입니다.",
  // INV-B6: 실제 문구는 다음 달 1일을 넣어 등록 처리가 만든다(limitReachedMessage) — 이 값은 날짜를 모를 때만
  limit: "이번 달 선물 한도에 도달했습니다. 다음 달 1일부터 다시 보낼 수 있습니다.",
  // hard-items INV-H7: 화면을 건너뛴 등록만 여기 닿는다 — 화면은 이 응답을 받으면 2단계로 돌아가 크리에이터 이름·품목을 넣은 안내를 다시 보인다
  hard_item: "현재 선택한 종류의 선물을 받지 않는 크리에이터입니다. 다른 종류를 선택해 주세요.",
  // INV-S16: 링크 페이지는 버튼을 숨기지만(creator-link INV-E15) 다른 길로 온 등록은 DB 가 막고 여기 닿는다
  unsigned: "승인 수단 등록 전인 크리에이터에게는 선물을 보낼 수 없습니다.",
  // creator-verification INV-V22: 인증 전 크리에이터 — 화면을 건너뛴 등록이나 화면을 연 뒤 승인이 취소된 경우(INV-V24)에 닿는다
  unverified: "채널 인증을 마친 크리에이터에게만 선물을 보낼 수 있습니다.",
};

/** 거부 응답 상태 — 없는 크리에이터는 404, 채널 이사 중·쉬는 중·한도·받기 어려운 품목·승인 서명 연결 전·채널 인증 전은 409(받는 쪽 상태가 바뀌면 풀린다), 나머지는 403. */
export function refusalStatus(reason: SenderRefusal): 403 | 404 | 409 {
  if (reason === "moving" || reason === "resting" || reason === "limit" || reason === "hard_item" || reason === "unsigned" || reason === "unverified") return 409;
  return reason === "unknown_creator" ? 404 : 403;
}

/**
 * INV-V12: 고른 크리에이터가 채널 이사 중이면 1단계에서 넘어가지 못하게 할 안내 문구. 아니면 null.
 * 화면 안내일 뿐이다 — 등록은 DB 등록 함수가 같은 처리 안에서 다시 판정한다(화면을 연 뒤 이사가 시작돼도 막힌다).
 */
export function movingNotice(picked: { moving?: boolean } | undefined): string | null {
  return picked?.moving ? SENDER_REFUSAL_MESSAGE.moving : null;
}

// ── 화면 표시용 (판정은 등록 때 서버·DB 가 다시 한다) ─────────────

/** 크리에이터 페이지·카드의 「선물 보내기」 자리. needs_follow 면 「팔로우하고 선물 보내기」(손님은 누르면 로그인으로). */
export type SendAvailability = "open" | "self" | "needs_follow";

export function sendAvailabilityOf(input: {
  viewerRole: ViewerRole | null;
  creatorId: string;
  ownCreatorId: string | null;
  /** 보는 사람이 이 크리에이터를 팔로우하고 있는가(손님은 false) */
  following: boolean;
}): SendAvailability {
  if (input.viewerRole === "creator" && input.ownCreatorId !== null && input.creatorId === input.ownCreatorId) return "self";
  return input.following ? "open" : "needs_follow";
}

/**
 * 받는 크리에이터의 상태로 지금 보낼 수 없는 이유 — 겹치면 이 순서의 앞 것 하나만 (docs/ux/pages/handle.md 2026-12-04 「겹칠 때의 순서」).
 * DB 등록 함수·서버 판정 순서와 같다: 채널 인증 전(creator-verification INV-V22) → 채널 이사 중(INV-V12) → 쉬는 중(creator-receiving INV-B2)
 * → 승인 서명 연결 전(approval-signature INV-S16). 본인(self)·운영자는 이 판정보다 먼저 갈린다.
 * 링크 페이지(sendOnLinkPage)·선물 보내기 고르기 칸(receiving-notice stopReason)이 모두 이것을 따른다.
 */
export const RECEIVER_BLOCK_ORDER = ["unverified", "moving", "resting", "unsigned"] as const;
export type ReceiverBlock = (typeof RECEIVER_BLOCK_ORDER)[number];
/** linked = 승인 서명 연결(INV-S16). 그 화면이 모르는 값은 부르는 쪽이 「막지 않음」으로 넣고 이유를 적는다 — 막는 것은 어느 쪽이든 DB 등록 함수다 */
export type ReceiverState = { verified: boolean; moving: boolean; resting: boolean; linked: boolean };

const BLOCKED_BY: Record<ReceiverBlock, (r: ReceiverState) => boolean> = {
  unverified: (r) => !r.verified,
  moving: (r) => r.moving,
  resting: (r) => r.resting,
  unsigned: (r) => !r.linked,
};

export function receiverBlock(r: ReceiverState): ReceiverBlock | null {
  return RECEIVER_BLOCK_ORDER.find((b) => BLOCKED_BY[b](r)) ?? null;
}

/**
 * 선물 링크 페이지의 「선물 보내기」 자리 — 카드와 같은 판단에 「쉬는 중이면 숨김」(hidden)·「승인 수단 등록 전」(unsigned)·
 * 「채널 인증 전」(unverified)이 더해진다. unverified 는 팔로우 여부를 담지 않는다 — 팔로우 버튼은 화면이 creator.following 으로 그린다(unsigned 와 같다).
 */
export type LinkPageSend = SendAvailability | "hidden" | "unsigned" | "unverified";

const LINK_PAGE_SEND: Record<ReceiverBlock, LinkPageSend | null> = {
  unverified: "unverified",
  // 링크 페이지는 이사 중을 따로 그리지 않는다(INV-V12 — 등록 함수만 판정한다). moving 은 넣지 않으므로 여기 닿지 않는다
  moving: null,
  resting: "hidden",
  unsigned: "unsigned",
};

/**
 * creator-verification INV-V22 · creator-receiving INV-B2 · creator-link INV-E15: 겹치면 receiverBlock 의 순서 — 인증 전이면 쉬는 중이어도 「준비 중」.
 * 크리에이터가 자기 페이지를 볼 때(self)는 쉬는 중·연결 전·인증 전이어도 「내 크리에이터 페이지예요」를 그대로 둔다(본인은 설정 화면에서 본다).
 */
export function sendOnLinkPage(availability: SendAvailability, receiver: Omit<ReceiverState, "moving">): LinkPageSend {
  if (availability === "self") return "self";
  const block = receiverBlock({ ...receiver, moving: false });
  return (block && LINK_PAGE_SEND[block]) ?? availability;
}

/** 선물 보내기 목록: 내가 팔로우한 크리에이터만(INV-L9), 크리에이터면 자기 자신은 뺀다(INV-L8). 등록 판정은 서버·DB 가 다시 한다. */
export function sendList<T extends { id: string; following: boolean }>(cards: readonly T[], ownCreatorId: string | null): T[] {
  return cards.filter((c) => c.following && c.id !== ownCreatorId);
}

/** 결제 확정을 요청한 사람 — 선물을 보낼 수 있는 역할(팬·크리에이터)이면 그 ID, 아니면 null(확정하지 않는다, INV-L3). */
export function checkoutRequesterId(viewer: { userId: string; role: ViewerRole } | null): string | null {
  return viewer && senderRoleAllowed(viewer.role) ? viewer.userId : null;
}
