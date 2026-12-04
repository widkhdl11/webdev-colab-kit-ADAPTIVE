import { isResting, parseIsoDate, restingNotice, type CalendarDate, type CreatorReceiving } from "@/entities/creator/model/receiving";
import { receiverBlock, SENDER_REFUSAL_MESSAGE, type ReceiverBlock } from "./sender-rule";

/**
 * 선물 보내기 화면의 쉬는 중 안내 — 「선물 받기 일시 중단 · 10월 20일부터 재개」(creator-receiving INV-B2, 문구 3 다듬은본).
 * 쉬는 중인지는 restingNotice 와 같은 판정(isResting)이다. 크리에이터 페이지는 restingNotice 문구를 그대로 쓴다.
 */
export function restingStopText(resumeOn: string | null, today: CalendarDate): string | null {
  if (resumeOn === null || !isResting(resumeOn, today)) return null;
  const r = parseIsoDate(resumeOn);
  const when = r ? `${r.month}월 ${r.day}일` : resumeOn;
  return `선물 받기 일시 중단 · ${when}부터 재개`;
}

/**
 * 고른 크리에이터가 쉬는 중이면 그 안내, 아니면 null (creator-receiving INV-B2). 팬당 한도는 2026-11-14 없앴다.
 * 화면 안내일 뿐이다. 등록은 DB 등록 함수가 같은 처리 안에서 다시 판정한다(화면을 연 뒤 쉬는 중이 돼도 막힌다).
 */
export function receivingNotice(
  picked: { receiving?: CreatorReceiving } | undefined,
  today: CalendarDate,
): string | null {
  const resting = restingStopText(picked?.receiving?.resumeOn ?? null, today);
  return resting;
}

/** 지금 보낼 수 없는 이유 — 채널 인증 전(creator-verification INV-V22) · 채널 이사 중(INV-V12) · 쉬는 중(creator-receiving INV-B2). 승인 서명 연결은 고르기 칸이 모른다 */
export type StopReason = Exclude<ReceiverBlock, "unsigned">;

/** verified 는 반드시 넣는다 — 값이 빠진 칸이 「인증됨」으로 지나가지 않게(목록 읽기가 creators.identity_verified 로 넣는다) */
type Pickable = { moving?: boolean; receiving?: CreatorReceiving; verified: boolean };

/**
 * 고른(또는 카드의) 크리에이터에게 지금 보낼 수 없는 이유, 없으면 null. 겹치면 receiverBlock(sender-rule)의 순서 하나만 —
 * 인증 전 → 이사 중 → 쉬는 중. 링크 페이지·DB 등록 함수와 같은 순서다.
 * 1단계 회색 카드·둘째 줄 안내와 「다음」·결제 직전 판정(creatorBlockNotice)이 같은 이 판정을 쓴다(2026-10-22 d113 D-2) —
 * 화면 파일에서 따로 판정하면 회색 카드와 「다음」 차단이 서로 다르게 갈린다(리뷰 지적).
 */
export function stopReason(c: Pickable | undefined, today: CalendarDate): StopReason | null {
  if (!c) return null;
  // 승인 서명 연결 여부는 고르기 칸에 없다 — 연결 전 등록은 DB 주문 생성이 막는다(INV-S16)
  const block = receiverBlock({ verified: c.verified, moving: c.moving === true, resting: restingNotice(c.receiving?.resumeOn ?? null, today) !== null, linked: true });
  return block === "unsigned" ? null : block;
}

/** 이유마다 「다음」·결제 직전 안내 — 인증 전·이사 중은 서버 거부와 같은 문구, 쉬는 중은 재개 날짜 */
const STOP_NOTICE: Record<StopReason, (c: Pickable, today: CalendarDate) => string> = {
  unverified: () => SENDER_REFUSAL_MESSAGE.unverified,
  moving: () => SENDER_REFUSAL_MESSAGE.moving,
  resting: (c, today) => restingStopText(c.receiving?.resumeOn ?? null, today) ?? SENDER_REFUSAL_MESSAGE.resting,
};

/** 「다음」·결제 직전에 보일 안내 — stopReason 결과를 문구로 바꾼다(순서는 stopReason 하나). 등록은 DB 가 다시 막는다 */
export function creatorBlockNotice(c: Pickable | undefined, today: CalendarDate): string | null {
  const reason = stopReason(c, today);
  return c && reason ? STOP_NOTICE[reason](c, today) : null;
}
