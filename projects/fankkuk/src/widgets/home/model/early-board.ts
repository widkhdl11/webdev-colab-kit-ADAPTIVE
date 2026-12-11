// 메인 초기 크리에이터 판(docs/ux/pages/home.md 요소 5 · 상태 early-empty·early-open·early-full)이 그리는 값.
// 판이 읽는 값은 둘뿐이다(revgift-box INV-GB24) — 찬 자리 수와, 찾기 목록에 나오는 초기 크리에이터의 순서. 한도(50)도 서버 값을 받는다.

import type { EarlyBoard } from "@/entities/revgift-box/api/read-early-board";

/** 판 읽기 결과 — 한도·찬 자리 수·판에 그릴 크리에이터 ID(들어온 순서). 모양은 판 읽기 함수(entities)가 정한다. */
export type EarlyBoardData = EarlyBoard;

export type EarlyBoardState = "empty" | "open" | "full";

/**
 * 오픈 이벤트 기간 스위치 — 끝나는 날짜가 정해지지 않았다(2026-12-08 결정 로그). 판은 마감(50명) 뒤에도 보이고,
 * 사용자가 내리라고 하면 이 값을 false 로 바꾼다.
 */
export const EARLY_BOARD_ON = true;

/** 머리에 겹쳐 보이는 얼굴 수(home.md 요소 5 — 6개 겹침 + 「+n」) */
export const EARLY_FACES_MAX = 6;

/** 0명 → empty, 한도 미만 → open, 한도 이상 → full */
export function earlyBoardState(d: Pick<EarlyBoardData, "max" | "taken">): EarlyBoardState {
  if (d.taken <= 0) return "empty";
  return d.taken >= d.max ? "full" : "open";
}

/** 남은 자리 = 한도 − 찬 자리 수. 빈 자리는 다시 채우지 않으므로 탈퇴한 계정의 자리도 찬 자리로 센다(INV-GB14 Q14). */
export function earlySeatsLeft(d: Pick<EarlyBoardData, "max" | "taken">): number {
  return Math.max(0, d.max - d.taken);
}

/** 판 ID 순서대로 카드를 고른다. 카드 목록에 없는 ID(두 읽기 사이에 노출이 바뀐 경우)는 건너뛴다. */
export function earlyBoardCards<T extends { id: string }>(ids: readonly string[], cards: readonly T[]): T[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return ids.flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
}

/**
 * 머리의 얼굴 묶음 — 앞 6명과 「+n」. n 은 찬 자리 수에서 보인 얼굴 수를 뺀 값이라, 찾기에서 숨은 크리에이터도 숫자로만 센다.
 * 보일 얼굴이 하나도 없으면 묶음을 그리지 않는다(more 0).
 */
export function earlyFaces<T>(cards: readonly T[], taken: number): { shown: T[]; more: number } {
  const shown = cards.slice(0, EARLY_FACES_MAX);
  if (shown.length === 0) return { shown, more: 0 };
  return { shown, more: Math.max(0, taken - shown.length) };
}

/**
 * 넘기는 카드 줄의 쪽 수(2026-12-10 슬라이드 — 시안 home-redesign-20261210 1안). 한 쪽 = 한 화면에 다 보이는 장수.
 * cardWidth·gap·viewWidth 는 줄에서 잰 값(px). 잴 수 없으면(폭 0) 한 쪽으로 본다 — 넘김 단추가 없다.
 * 끝까지 넘겼으면(남은 폭 2px 이하) 마지막 쪽. step 은 다음·이전 단추가 옮길 거리(보이는 장수 × 카드 한 칸).
 */
export function slidePages(m: { count: number; cardWidth: number; gap: number; viewWidth: number; scrollLeft: number; scrollWidth: number }): { cur: number; tot: number; step: number } {
  const cell = m.cardWidth + m.gap;
  if (m.count === 0 || m.cardWidth <= 0 || m.viewWidth <= 0) return { cur: 1, tot: 1, step: 0 };
  // 2px 여유 — 소수점 폭에서 마지막 한 장이 1px 모자라 한 쪽이 더 생기지 않게
  const per = Math.max(1, Math.floor((m.viewWidth + m.gap + 2) / cell));
  const tot = Math.max(1, Math.ceil(m.count / per));
  const atEnd = m.scrollLeft + m.viewWidth >= m.scrollWidth - 2;
  const cur = atEnd ? tot : Math.min(tot, Math.floor(Math.round(m.scrollLeft / cell) / per) + 1);
  return { cur, tot, step: per * cell };
}

/** 펼친 격자의 줄 수 — 한 쪽에 4줄(2026-12-11 사용자 「펼치기할땐 4행, 화살표로 페이지 넘기는 식」). */
export const FOLD_ROWS = 4;

/**
 * 펼친 격자에서 index 번째 카드의 자리(1부터). 한 쪽은 per 칸 × rows 줄이고, 쪽 안에서는 왼쪽에서 오른쪽, 위에서 아래로 읽는다.
 * 쪽은 옆으로 이어 붙는다 — 둘째 쪽의 첫 카드는 per + 1 번째 칸의 첫 줄.
 */
export function foldCell(index: number, per: number, rows: number = FOLD_ROWS): { row: number; col: number } {
  const p = Math.max(1, Math.floor(per));
  const size = p * rows;
  const within = index % size;
  return { row: Math.floor(within / p) + 1, col: Math.floor(index / size) * p + (within % p) + 1 };
}

/** 펼친 격자의 칸 수(쪽 수 × per) — 쪽 수 계산(slidePages)에 장수 대신 넣는다. */
export function foldColumns(count: number, per: number, rows: number = FOLD_ROWS): number {
  const p = Math.max(1, Math.floor(per));
  return Math.ceil(count / (p * rows)) * p;
}
