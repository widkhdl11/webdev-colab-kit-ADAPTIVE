// 크리에이터 「지금 할 일」 건수 — 처리할 일 줄 수 + 선물함 카드 수(action-center INV-J6 2026-12-14 · revgift-box INV-GB26).
// 사이드바 숫자와 「지금 할 일」 제목 건수가 이 식 하나로 센다. 처리할 일 읽기가 실패했으면(null) 숫자를 그리지 않는 쪽(0)으로 센다.
export function creatorActionCount(items: readonly unknown[] | null, boxCards: readonly unknown[]): number {
  return items ? items.length + boxCards.length : 0;
}
