import type { ActionItem } from "@/entities/action-item/model/action-items";
import type { CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import type { FanGiftView } from "@/entities/order/model/fan-view";
import { sentGiftCounts } from "@/entities/order/ui/fan-stage-copy";
import { ALL_GIFTS_PATH } from "@/entities/together/model/together-path";

// 로그인한 팬·크리에이터 홈(MemberHome)의 숫자 칸 셋 — 진행 중 · 받은 선물 · 보낸 선물(home.md · 결정 5).
// 읽기는 새로 만들지 않는다 — 라우트가 읽은 결과로 센다. 숫자 칸 이름은 두 역할이 같고 링크는 각자 화면.

export type MemberStat = { label: "진행 중" | "받은 선물" | "보낸 선물"; href: string; /** 못 읽었으면 null — 숫자만 비우고 칸은 둔다 */ count: number | null };
export type MemberCardData = { nickname: string; stats: readonly MemberStat[] };

/** 받은 선물 화면 — 상수가 없는 주소(BACKLOG) */
const FAN_RECEIVED_HREF = "/me/revgifts";
/** 크리에이터 받은 선물 — 같은 값의 상수(CREATOR_BOXES_HREF)가 사이드바 위젯 안에 있어 가져올 수 없다(BACKLOG) */
const CREATOR_RECEIVED_HREF = "/creator/boxes";

/** 팬 — 진행 중·보낸 선물은 선물 내역(/gifts)의 「진행 중」 탭·머리 숫자와 같은 셈 */
export function fanMemberCard(input: {
  nickname: string;
  actions: readonly ActionItem[] | null;
  gifts: readonly FanGiftView[] | null;
  receivedCount: number | null;
}): MemberCardData {
  const actions = input.actions ?? [];
  const sent = input.gifts ? sentGiftCounts(input.gifts, actions) : null;
  return {
    nickname: input.nickname,
    stats: [
      { label: "진행 중", href: ALL_GIFTS_PATH, count: sent ? sent.ongoing : null },
      { label: "받은 선물", href: FAN_RECEIVED_HREF, count: input.receivedCount },
      { label: "보낸 선물", href: ALL_GIFTS_PATH, count: sent ? sent.all : null },
    ],
  };
}

/** 크리에이터 — 보낸 선물은 /gifts 머리 숫자와 같은 셈 */
export function creatorMemberCard(input: {
  nickname: string;
  actions: readonly CreatorActionItem[] | null;
  ongoingCount: number | null;
  receivedCount: number | null;
  sentGifts: readonly FanGiftView[] | null;
}): MemberCardData {
  const actions = input.actions ?? [];
  return {
    nickname: input.nickname,
    stats: [
      { label: "진행 중", href: CREATOR_GIFT_PROGRESS_HREF, count: input.ongoingCount },
      { label: "받은 선물", href: CREATOR_RECEIVED_HREF, count: input.receivedCount },
      { label: "보낸 선물", href: ALL_GIFTS_PATH, count: input.sentGifts ? sentGiftCounts(input.sentGifts, actions).all : null },
    ],
  };
}

