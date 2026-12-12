// 사이드바 「팔로우한 크리에이터」 구역의 화면 값(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7). 시험은 이 상수를 부른다.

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

/** 구역 값 — 읽기 실패(error)는 0명(빈 목록)과 다르게 그린다: 제목 줄만(INV-FZ7) */
/**
 * fixed: 맨 위에 서버 순서로 고정된 줄 수(선물한 사람 앞 3명까지, INV-FZ8 ②) — 그 아래는 서버가 섞은 순서이고,
 * 같은 화면(같은 경로)에서 다시 그려질 때는 화면이 직전에 그린 순서를 지킨다(follow-zone.tsx). 선물 횟수 자체는 싣지 않는다.
 */
export type FollowZone = { status: "ok"; fixed: number; items: readonly FollowZoneItem[] } | { status: "error" };
