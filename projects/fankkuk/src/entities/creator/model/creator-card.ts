import { approvalTimeOf } from "./approval-time";
import type { CreatorProfile, CreatorSummary } from "./creator";
import type { CreatorColors } from "./creator-color";

// 크리에이터 목록·페이지가 보여 주는 한 사람의 모양 — 기본 정보 + 소개 + 팔로우 여부.

export type CreatorCard = {
  id: string;
  name: string;
  /** 방송 플랫폼(치지직·유튜브·SOOP). */
  platform: string;
  /** 태그 — 숨기지 않은 선택지 이름만, 선택지 순서(creator-tags INV-T4). */
  tags: readonly string[];
  channelTitle: string;
  intro: string;
  alias: string;
  /** 평균 승인 시간(분). approvalTimeOf 가 정한다. */
  approvalMinutes: number | null;
  faceTone: string;
  following: boolean;
  /** 링크용 아이디 — 없으면 null(creator-link INV-E5: 링크는 creatorPagePath 로 만든다). */
  handle: string | null;
  /** 프로필 사진 저장소 경로 — 없으면 null(INV-E9). */
  photoPath: string | null;
  /** 테마 색(creator-link INV-E13) — 공개 값. 없으면 기본 모양. */
  colors?: CreatorColors;
  /**
   * 본인 채널 인증을 마쳤는지(creator-verification INV-V22). 채널 인증 전 크리에이터도 목록·페이지에 나온다 —
   * 이 값은 이름 옆 인증 표시·찾기 순서(verifiedFirst)·선물 받기(인증 전이면 받을 수 없다, 2026-12-04)에 쓴다.
   */
  verified: boolean;
};

/**
 * 크리에이터 순서를 따르고, 소개(공개 읽기 줄)가 없는 크리에이터는 빼고 만든다.
 * orderApprovalMinutes 는 주문 기록으로 계산한 크리에이터별 평균 승인 시간(분) — 없는 크리에이터는 소개 칸 값을 쓴다.
 */
export function toCreatorCards(
  creators: readonly CreatorSummary[],
  profiles: readonly CreatorProfile[],
  followedIds: readonly string[],
  orderApprovalMinutes: Readonly<Record<string, number | null>> = {},
): CreatorCard[] {
  const followed = new Set(followedIds);
  return creators.flatMap((c) => {
    const p = profiles.find((x) => x.creatorId === c.id);
    if (!p) return [];
    return [
      {
        id: c.id,
        name: c.name,
        platform: c.channel,
        tags: p.tags,
        channelTitle: p.channelTitle,
        intro: p.intro,
        alias: p.alias,
        approvalMinutes: approvalTimeOf(orderApprovalMinutes[c.id] ?? null, p.avgApprovalHours),
        faceTone: p.faceTone,
        following: followed.has(c.id),
        handle: p.handle ?? null,
        photoPath: p.photoPath ?? null,
        ...(p.colors ? { colors: p.colors } : {}),
        verified: p.verified ?? false,
      },
    ];
  });
}

/**
 * 크리에이터 찾기 순서(creator-verification INV-V22 ②) — 확인된 크리에이터가 앞, 같은 묶음 안은 받은 순서 그대로.
 * DB 찾기(find_creators)도 같은 순서로 주지만, 화면이 받은 순서에만 기대지 않게 한 번 더 세운다(안정 정렬).
 */
export function verifiedFirst<T extends Pick<CreatorCard, "verified">>(cards: readonly T[]): T[] {
  return [...cards.filter((c) => c.verified), ...cards.filter((c) => !c.verified)];
}

/** 검색 규칙이 비교하는 모양 — 공백을 모두 빼고 소문자로. 자동완성의 받은 결과 거르기·기억 열쇠도 같은 함수를 쓴다(INV-CQ10) */
export function normalizeSearchText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

/** 검색이 보는 칸. 소개 칸(로마자 이름·태그)은 없을 수 있다. 채널 이름은 화면에 없어 검색하지 않는다(creator-display-name INV-CN4). */
export type CreatorSearchFields = Pick<CreatorCard, "name" | "platform"> & Partial<Pick<CreatorCard, "alias" | "tags">>;

/**
 * 실시간 검색 — 이름(닉네임)·로마자 이름·태그·방송 플랫폼 중 하나에 검색어가 들어 있으면 통과. 띄어쓰기·대소문자는 무시한다.
 * 크리에이터 찾기와 선물 보내기의 크리에이터 고르기가 같은 규칙을 쓴다.
 */
export function matchesCreatorQuery(card: CreatorSearchFields, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  return normalizeSearchText([card.name, card.alias, ...(card.tags ?? []), card.platform].filter(Boolean).join(" ")).includes(q);
}
