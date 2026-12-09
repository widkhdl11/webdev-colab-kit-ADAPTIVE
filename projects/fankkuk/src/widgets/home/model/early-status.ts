// 로그인 뒤 홈 역할별 구역의 초기 크리에이터 혜택 한 줄(docs/ux/pages/home.md `member-early` · revgift-box INV-GB25).
// 값은 전부 서버가 준다(순번·남은 건수·한도·서비스료) — 300원·30건을 여기 적지 않는다.
// 남은 건수가 0 이어도 줄은 보인다 — 「다 썼다」가 가장 필요한 때다(카드 fankkuk-20261210-2-d1).

import type { EarlyStatus } from "@/entities/revgift-box/api/read-early-status";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

/** 다음 달 1일의 「M월 1일」 — 달은 한국 시간 달력 달(INV-GB15 와 같은 기준) */
export function nextMonthLabel(now: Date): string {
  const kstMonth = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric" }).format(now));
  return `${(kstMonth % 12) + 1}월 1일`;
}

/** 한 줄을 이루는 조각 — 화면은 가운뎃점으로 잇는다 */
export function earlyStatusParts(s: EarlyStatus, now: Date): readonly string[] {
  const head = `초기 크리에이터 ${s.rank}번`;
  if (s.left > 0) return [head, `팬에게 보내기 서비스료 ${won(s.feeKrw)}`, `이번 달 ${s.left}건 남음`];
  return [head, `이번 달 ${won(s.feeKrw)} ${s.monthly}건 모두 사용`, `${nextMonthLabel(now)}부터 다시 ${s.monthly}건`];
}
