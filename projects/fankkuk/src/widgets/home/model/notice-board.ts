// 메인 「팬꾹 소식」 칸(로그인 전 메인·로그인한 홈 같은 화면) — 2026-12-09 사용자 「왼쪽에는 가장 최근 고정 공지글이 크게 뜨는거다」.
// 왼쪽 큰 칸 = 고정한 공지 중 가장 최근 것(고정한 것이 없으면 가장 최근 공지), 오른쪽 목록 = 그 밖의 최근 공지 몇 개.

export type BoardNotice = { id: string; title: string; date: string; pinned: boolean };

/** 오른쪽 목록 줄 수(참고 그림 「홈 (크리에이터가 보는 화면)」 — 셋) */
export const NOTICE_LIST_ROWS = 3;

export function noticeBoard<T extends BoardNotice>(notices: readonly T[]): { lead: T | null; rest: T[] } {
  const byDate = notices.toSorted((a, b) => b.date.localeCompare(a.date));
  const lead = byDate.find((n) => n.pinned) ?? byDate[0] ?? null;
  return { lead, rest: byDate.filter((n) => n !== lead).slice(0, NOTICE_LIST_ROWS) };
}
