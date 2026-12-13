import type { CreatorCard } from "./creator-card";

// 첫 화면 「새로 들어온 크리에이터」의 순서와 개수(design-rules 16절 ④).

/**
 * searchable = 크리에이터 찾기 목록(find_creators — 찾기 노출 켜짐, my-account INV-A10). 「인증된 사람 먼저, 그 안에서 가입 순」으로 온다.
 * joinOrder = 가입 순서(오래된 것부터)의 크리에이터 ID — readCreatorJoinOrder. 주면 인증 여부와 상관없이 최근 가입 순으로 앞 limit 명
 * (2026-12-13 사용자 「응 고치고」 — 찾기 목록을 그대로 뒤집으면 미인증이 인증된 사람보다 앞에 섰다). 가입 순서에 없는 카드는 맨 뒤.
 * joinOrder 를 못 읽었으면(null) 받은 목록을 뒤집는 옛 순서 — 줄 하나 때문에 홈이 실패하지 않게.
 */
export function newestFirst(searchable: readonly CreatorCard[], limit: number, joinOrder: readonly string[] | null = null): CreatorCard[] {
  if (joinOrder === null) return searchable.toReversed().slice(0, limit);
  const rank = new Map(joinOrder.map((id, i) => [id, i]));
  return searchable.toSorted((a, b) => (rank.get(b.id) ?? -1) - (rank.get(a.id) ?? -1)).slice(0, limit);
}
