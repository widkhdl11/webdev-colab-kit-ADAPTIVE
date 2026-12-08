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

/** 접힘에서 둘째 줄이 보이는 높이(home.md 요소 5 — 둘째 줄 윗부분 56px) */
export const FOLD_PEEK = 56;

export type FoldMetrics =
  | { fits: true }
  | {
      fits: false;
      /** 둘째 줄 첫 카드의 순서 — 접힘에서 이 카드부터 탭 키가 들어가지 않는다 */
      secondIndex: number;
      /** 접힘 높이 — 둘째 줄 위 끝 + 56 */
      shut: number;
      /** 펼침 높이 — 두 줄 반(셋째 줄 윗부분이 보여 안에서 더 내릴 수 있음이 보인다), 화면 높이 80% 이하, 접힘보다 120 이상 */
      open: number;
    };

/**
 * 카드 줄의 펼치기 높이. tops 는 카드마다 줄 안에서의 위 끝(px, 줄 안쪽 여백 포함), viewportH 는 화면 높이.
 * 한 줄에 다 들어가면 fits — 단추·흐림이 없다.
 */
export function foldMetrics(tops: readonly number[], viewportH: number): FoldMetrics {
  const first = tops[0];
  if (first === undefined) return { fits: true };
  // 2px 여유 — 소수점 배치로 같은 줄 카드의 위 끝이 1px 어긋나도 같은 줄로 본다
  const secondIndex = tops.findIndex((t) => t > first + 2);
  if (secondIndex < 0) return { fits: true };
  const second = tops[secondIndex] as number;
  const shut = second + FOLD_PEEK;
  const rowH = second - first;
  const open = Math.max(Math.min(first + rowH * 2.4, Math.round(viewportH * 0.8)), shut + 120);
  return { fits: false, secondIndex, shut, open };
}
