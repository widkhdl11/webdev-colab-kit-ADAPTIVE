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

/**
 * 「나를 팔로우한 팬」 구역을 그릴지 — 팔로워 0명이고 공개 페이지가 없으면(복사할 주소가 없어 그릴 줄이 없다) 구분선까지 접는다(INV-FF4).
 * 제목 줄만 남기면 읽기 실패 모양(INV-FF6)과 같아진다 — 팬 구역 0명과 같은 까닭(2026-12-12 code-reviewer).
 */
export function fanZoneShown(zone: FanZone, pageHref: string | null): boolean {
  return zone.status !== "ok" || zone.items.length > 0 || pageHref !== null;
}

/** 구역에 지금 그릴 줄 — 앞 FOLLOW_ZONE_VISIBLE 명, 펼치면 FOLLOW_ZONE_MAX 명까지. 더 있으면 「더보기」/「접기」 줄(INV-FZ3 · FF4) */
export function zoneSlice<T>(items: readonly T[] | null, more: boolean): { shown: readonly T[]; hasMore: boolean } {
  if (!items) return { shown: [], hasMore: false };
  return { shown: items.slice(0, more ? FOLLOW_ZONE_MAX : FOLLOW_ZONE_VISIBLE), hasMore: items.length > FOLLOW_ZONE_VISIBLE };
}

/**
 * 구역 값 — 읽기 실패(error)는 제목 줄만 그리고, 0명이면 구역을 그리지 않는다(INV-FZ7 · FZ3).
 * fixed: 맨 위에 서버 순서로 고정된 줄 수(선물한 사람 앞 3명까지, INV-FZ8 ②) — 그 아래는 서버가 섞은 순서이고,
 * 같은 화면(같은 경로)에서 다시 그려질 때는 화면이 직전에 그린 순서를 지킨다(follow-zone.tsx). 선물 횟수 자체는 싣지 않는다.
 */
export type FollowZone = { status: "ok"; fixed: number; items: readonly FollowZoneItem[] } | { status: "error" };

/**
 * 크리에이터 사이드바 「나를 팔로우한 팬」 줄 하나 — 닉네임과 사진 주소뿐(sidebar-follow-autocomplete INV-FF2).
 * 사진은 공개 시행일 전이면 DB 가 비워 보내고, 그때 화면은 기본 그림을 그린다. 팬 페이지 주소는 없다(줄을 누를 수 없다 — INV-FF5).
 */
export type FanZoneItem = { id: string; name: string; photoUrl: string | null };

/**
 * 「나를 팔로우한 팬」 구역 값 — 읽기 실패(error)는 0명과 다르게 그린다(INV-FF6).
 * 위 몇 명이 선물 순으로 고정인지 싣지 않는다(DB 가 선물 횟수를 넘기지 않는다) — 같은 화면 순서는 목록 전체를 지킨다(INV-FF3).
 */
export type FanZone = { status: "ok"; items: readonly FanZoneItem[] } | { status: "error" };

/** 화면이 직전에 그린 아래쪽 순서 — 어느 경로에서 어떤 id 순서로 그렸는지 */
export type FollowOrderMemory = { pathname: string; rest: readonly string[] };

/**
 * 같은 화면(같은 경로)에서 다시 그려질 때 아래쪽(fixed 다음) 순서를 직전에 그린 대로 지킨다(INV-FZ8 ②).
 * 경로가 바뀌었거나 아래쪽 사람이 달라졌으면(더해지거나 빠짐) 받은 순서를 쓴다. 위 fixed 줄은 늘 받은 순서.
 * 돌려주는 memory 는 이번에 그린 아래쪽 순서 — 화면은 그린 뒤 이 값을 다음 판단용으로 기억만 한다.
 */
export function keepFollowOrder<T extends { id: string }>(
  items: readonly T[],
  fixed: number,
  pathname: string,
  prev: FollowOrderMemory | null,
): { items: readonly T[]; memory: FollowOrderMemory } {
  const top = items.slice(0, fixed);
  const rest = items.slice(fixed);
  const restIds = rest.map((r) => r.id);
  if (prev && prev.pathname === pathname && sameIdSet(prev.rest, restIds)) {
    const byId = new Map(rest.map((r) => [r.id, r] as const));
    const kept = prev.rest.flatMap((id) => {
      const r = byId.get(id);
      return r ? [r] : [];
    });
    return { items: [...top, ...kept], memory: { pathname, rest: prev.rest } };
  }
  return { items, memory: { pathname, rest: restIds } };
}

/** 두 id 목록이 순서와 상관없이 같은 사람들인지(중복 없는 id 기준) */
export function sameIdSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((id) => s.has(id));
}
