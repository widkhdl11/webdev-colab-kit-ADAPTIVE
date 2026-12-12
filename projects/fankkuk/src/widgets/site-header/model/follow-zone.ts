// 사이드바 「팔로우한 크리에이터」 구역의 화면 값(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7). 시험은 이 상수를 부른다.
import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";

/** 처음에 보이는 사람 수 — 더 있으면 「더보기」(INV-FZ3) */
export const FOLLOW_ZONE_VISIBLE = 5;

/**
 * 구역 닫힘을 기억하는 브라우저 저장소 키 하나(INV-FZ4) — 값은 "1"(닫힘) 하나뿐, 크리에이터 이름·id·사진은 남기지 않는다.
 * 첫 그림 전에 public/sidebar-boot.js 가 같은 키를 읽어 <html data-follow-closed="1"> 을 단다(키 이름을 그 파일과 같게 둔다).
 */
export const FOLLOW_ZONE_CLOSED_KEY = "sidebar-follows-closed";
export const FOLLOW_ZONE_CLOSED_ATTR = "data-follow-closed";

/** 구역 줄 하나 — 사진(없으면 얼굴 색)·이름·그 크리에이터 페이지 주소뿐(INV-FZ7). 선물 보낸 횟수 같은 정렬 키는 싣지 않는다 */
export type FollowZoneItem = { id: string; name: string; href: string; photoUrl: string | null; faceTone: string };

/**
 * 구역을 그릴지 — 팔로우 0명이면 구분선까지 구역 전체를 접는다(INV-FZ3, 2026-12-12 사용자 「추천대로」: 바로 위 큰 메뉴 「크리에이터 찾기」 줄과 같은 일을 하는 줄이 두 번 보였다).
 * 읽기 실패는 0명과 다르게 그린다 — 제목 줄만 남긴다(INV-FZ7).
 */
export function followZoneShown(zone: FollowZone): boolean {
  return zone.status !== "ok" || zone.items.length > 0;
}

/** 구역에 지금 그릴 줄 — 앞 FOLLOW_ZONE_VISIBLE 명, 펼치면 FOLLOW_ZONE_MAX 명까지. 더 있으면 「더보기」/「접기」 줄(INV-FZ3 · FF4) */
export function zoneSlice<T>(items: readonly T[] | null, more: boolean): { shown: readonly T[]; hasMore: boolean } {
  if (!items) return { shown: [], hasMore: false };
  return { shown: items.slice(0, more ? FOLLOW_ZONE_MAX : FOLLOW_ZONE_VISIBLE), hasMore: items.length > FOLLOW_ZONE_VISIBLE };
}

/**
 * 구역 값 — 읽기 실패(error)는 제목 줄만 그리고, 0명이면 구역을 그리지 않는다(INV-FZ7 · FZ3).
 * fixed: 맨 위에 서버 순서로 고정된 줄 수(선물한 사람 앞 3명까지, INV-FZ8 ②) — 그 아래는 서버가 섞은 순서이고,
 * 다시 그려질 때는(다른 화면으로 옮겨도) 화면이 직전에 그린 순서를 지킨다(follow-zone.tsx). 선물 횟수 자체는 싣지 않는다.
 */
export type FollowZone = { status: "ok"; fixed: number; items: readonly FollowZoneItem[] } | { status: "error" };

/**
 * 크리에이터 사이드바 「나를 팔로우한 팬」 줄 하나 — 닉네임과 사진 주소뿐(sidebar-follow-autocomplete INV-FF2).
 * 사진은 공개 시행일 전이면 DB 가 비워 보내고, 그때 화면은 기본 그림을 그린다.
 * 줄을 누르면 그 팬의 공개 프로필 화면(/creator/fans/{id})으로 간다 — 주소는 화면이 id 로 만든다(INV-FF5 개정 · creator-fan-profile INV-CP6).
 */
export type FanZoneItem = { id: string; name: string; photoUrl: string | null };

/**
 * 「나를 팔로우한 팬」 구역 값 — 읽기 실패(error)는 0명과 다르게 그린다(INV-FF6).
 * 위 몇 명이 선물 순으로 고정인지 싣지 않는다(DB 가 선물 횟수를 넘기지 않는다) — 직전 순서는 목록 전체를 지킨다(INV-FF3).
 */
export type FanZone = { status: "ok"; items: readonly FanZoneItem[] } | { status: "error" };

/**
 * 화면이 직전에 그린 구역 줄(그린 그대로 — id·이름·사진 주소)과 위 고정 줄 수.
 * 브라우저 메모리에만 둔다 — 저장소(localStorage·sessionStorage·쿠키)에는 넣지 않는다(INV-FF6 · FZ4).
 */
export type FollowOrderMemory<T> = { items: readonly T[]; fixed: number };

/**
 * 새로 불러오기 전까지 직전에 그린 구역을 지킨다(INV-FZ8 ② · FF3, 2026-12-12 카드 d2 「A」·d3 「1」).
 * - 기억이 없으면(페이지를 새로 불러옴) 받은 값.
 * - 아래쪽(fixed 다음) 사람이 같으면 아래쪽은 직전 순서, 위 fixed 줄은 받은 순서(선물 취소가 바로 보인다).
 * - 상한(FOLLOW_ZONE_MAX)을 채운 목록끼리인데 사람이 다르면 — DB 가 상한 밖에서 다른 사람을 골라 왔으므로 직전에 그린 줄 그대로.
 *   팬 줄을 누른 뒤 그 팬이 구역에서 빠지지 않게. 그사이 팔로우를 끊거나 탈퇴·정지된 사람은 새로 불러올 때 빠진다.
 * - 상한 아래(전원이 온 목록)에서 사람이 바뀌면(팔로우 끊기·더하기) 받은 값.
 * 돌려주는 memory 는 이번에 그린 값 — 화면은 그린 뒤 이것을 다음 판단용으로 기억만 한다.
 */
export function keepFollowOrder<T extends { id: string }>(
  items: readonly T[],
  fixed: number,
  prev: FollowOrderMemory<T> | null,
): { items: readonly T[]; memory: FollowOrderMemory<T> } {
  if (!prev) return { items, memory: { items, fixed } };
  const top = items.slice(0, fixed);
  const rest = items.slice(fixed);
  const prevRest = prev.items.slice(prev.fixed).map((r) => r.id);
  if (sameIdSet(prevRest, rest.map((r) => r.id))) {
    const byId = new Map(rest.map((r) => [r.id, r] as const));
    const kept = prevRest.flatMap((id) => {
      const r = byId.get(id);
      return r ? [r] : [];
    });
    const drawn = [...top, ...kept];
    return { items: drawn, memory: { items: drawn, fixed } };
  }
  if (items.length >= FOLLOW_ZONE_MAX && prev.items.length >= FOLLOW_ZONE_MAX) return { items: prev.items, memory: prev };
  return { items, memory: { items, fixed } };
}

/** 두 id 목록이 순서와 상관없이 같은 사람들인지(중복 없는 id 기준) */
export function sameIdSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((id) => s.has(id));
}
