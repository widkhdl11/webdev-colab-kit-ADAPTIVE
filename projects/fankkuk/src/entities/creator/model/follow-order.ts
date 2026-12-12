// 팔로우한 크리에이터의 순서(스펙 sidebar-follow-autocomplete INV-FZ2·FZ8).
// DB 의 구역 읽기 함수(my_follow_zone)가 줄을 「선물 보낸 횟수 많은 순 → 최근에 보낸 순 → 최근 팔로우한 순」으로 내고,
// 팔로우 목록 화면은 그 순서 그대로 쓴다(①). 사이드바는 선물한 사람 앞 3명만 그 순서로 두고 나머지를 섞는다(②).
// 섞기는 사이드바 값을 만드는 서버에서만 한다 — 브라우저는 받은 순서를 그대로 그린다(첫 그림 뒤 바뀌지 않게).

/** 사이드바 맨 위에 선물 보낸 횟수 순으로 고정하는 사람 수(INV-FZ8 ②) */
export const FOLLOW_TOP_COUNT = 3;

/**
 * 사이드바 구역이 「더보기」로 펼쳐 보이는 최대 사람 수 — DB 구역 읽기 함수도 이만큼만 돌려준다(INV-FZ3, 크리에이터 구역 INV-FF4 도 같은 상수).
 * 더 많으면 구역 제목(→ 팔로우 목록 화면)으로 전원을 본다. 2026-12-12 사용자 「100명 다 나오면 데이터 낭비에 쓸모도 없고 불편해」.
 * DB 함수(my_follow_zone)의 10 과 같아야 한다 — 통합 시험이 이 상수로 대조한다.
 */
export const FOLLOW_ZONE_MAX = 10;

/**
 * 사이드바 구역 순서. rows 는 구역 읽기 함수가 낸 순서 그대로 받는다.
 * 선물 보낸 횟수가 1 이상인 사람의 앞 FOLLOW_TOP_COUNT 명은 그 순서 그대로 맨 위, 나머지(넷째 선물한 사람 포함)는 random 으로 섞어 그 아래.
 * random 은 0 이상 1 미만을 돌려주는 함수(기본 Math.random) — 시험이 정해진 값을 넣는다.
 */
export function sidebarFollowOrder<T extends { giftCount: number }>(rows: readonly T[], random: () => number = Math.random): T[] {
  const top: T[] = [];
  const rest: T[] = [];
  for (const r of rows) {
    if (r.giftCount > 0 && top.length < FOLLOW_TOP_COUNT) top.push(r);
    else rest.push(r);
  }
  // 피셔-예이츠 섞기 — 모든 순서가 같은 확률
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const t = rest[i]!;
    rest[i] = rest[j]!;
    rest[j] = t;
  }
  return [...top, ...rest];
}
