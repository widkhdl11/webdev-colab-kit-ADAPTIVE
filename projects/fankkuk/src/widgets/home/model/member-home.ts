import { ACTION_CENTER_HREF, byUrgency, fanTodoCopy, giftDetailHref, type ActionItem } from "@/entities/action-item/model/action-items";
import { CREATOR_ACTION_CENTER_HREF, type CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import type { FanGiftView } from "@/entities/order/model/fan-view";
import { FAN_STEP_LABEL, fanBadge, fanGiftBucket } from "@/entities/order/ui/fan-stage-copy";
import { formatDate } from "@/shared/lib/format/datetime";
import { creatorActionRows, type HomeProgressRow } from "./creator-action-rows";

// 홈(`/`, 로그인한 팬·크리에이터)의 역할별 구역 목록 둘 — 지금 할 일 · 진행 중인 선물(DECISIONS 2026-12-09 로그인 뒤 화면 틀, UX 명세 home.md).
// 읽기는 새로 만들지 않는다 — 옛 역할 홈(/home · /creator)이 쓰던 읽기 결과를 라우트가 넘기고, 줄의 글·순서·뱃지도 그때와 같다.
// 홈에는 두 칸만 보인다(2026-12-12) — 지금 할 일은 건수와 가장 급한 한 건, 진행 중인 선물은 건수와 단계별 건수. 누르면 그 목록 화면으로 간다(일 설계 b·c).

/** 홈에 보이는 줄 수 — 지금 할 일 다섯 줄, 진행 중인 선물은 팬 다섯 줄 · 크리에이터 세 줄(크리에이터는 할 일이 중심이라 아래 목록을 짧게) */
export const HOME_TODO_ROWS = 5;
export const FAN_PROGRESS_ROWS = 5;
export const CREATOR_PROGRESS_ROWS = 3;

/** 줄 하나 — 누르면 가는 곳이 늘 있다 */
export type HomeRow = HomeProgressRow & { href: string };

/**
 * 목록 하나. count = 전체 건수(못 읽었으면 null — 목록 자리에 「불러오지 못했습니다」 한 줄), rows = 홈에 보일 앞 몇 줄,
 * all = 「모두 보기」 링크 — 글은 화면이 「(N건)」을 붙인다.
 */
export type HomeList = { count: number | null; rows: readonly HomeRow[]; all: { href: string; label: string }; stages?: readonly HomeStage[] };

/** 진행 중인 선물의 단계 하나와 그 단계에 있는 건수 — 홈 「진행 중인 선물」 칸의 작은 표시(2026-12-12, 시안 home-notice-tiles-20261212 compact) */
export type HomeStage = { label: string; count: number };

/** 팬 진행 중인 선물을 세는 단계 — 마지막으로 끝난 단계 기준(수령은 끝난 선물이라 없다) */
const FAN_STAGE_KEYS = ["registered", "received", "inspected", "shipped", "in_transit"] as const;

function fanStages(ongoing: readonly FanGiftView[]): HomeStage[] {
  const counts = new Map<string, number>(FAN_STAGE_KEYS.map((k) => [k, 0]));
  for (const g of ongoing) {
    const lastDone = [...g.steps].reverse().find((st) => st.state === "done")?.key;
    const key = lastDone !== undefined && counts.has(lastDone) ? lastDone : "registered";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return FAN_STAGE_KEYS.map((k) => ({ label: FAN_STEP_LABEL[k], count: counts.get(k) ?? 0 }));
}

/** 팬 지금 할 일 — 지금 할 일 화면과 같은 순서(가장 급한 것 먼저)와 같은 글, 누르면 그 선물 상세의 할 일 칸으로 */
export function fanTodoList(actions: readonly ActionItem[] | null): HomeList {
  const all = { href: ACTION_CENTER_HREF, label: "지금 할 일 모두 보기" };
  if (actions === null) return { count: null, rows: [], all };
  const rows = byUrgency(actions)
    .slice(0, HOME_TODO_ROWS)
    .map((item, i): HomeRow => {
      const copy = fanTodoCopy(item);
      return { id: `${item.kind}-${item.orderNo}-${i}`, title: copy.title, description: copy.meta, status: "", href: giftDetailHref(item.orderNo, true) };
    });
  return { count: actions.length, rows, all };
}

/** 팬 진행 중인 선물 — 선물 내역 「진행 중」 탭과 같은 기준(fanGiftBucket)·같은 뱃지(fanBadge), 최신순 그대로 */
export function fanProgressList(gifts: readonly FanGiftView[] | null): HomeList {
  const all = { href: "/gifts", label: "보낸 선물 모두 보기" };
  if (gifts === null) return { count: null, rows: [], all };
  const ongoing = gifts.filter((g) => fanGiftBucket(g) === "ongoing");
  const rows = ongoing.slice(0, FAN_PROGRESS_ROWS).map((g): HomeRow => {
    const badge = fanBadge(g);
    return { id: g.orderNo, title: `${g.creatorName}님께`, description: `상자 ${g.boxCount}개 · ${formatDate(g.registeredAt)} 등록`, status: badge.text, tone: badge.tone, href: `/gifts/${g.orderNo}` };
  });
  return { count: ongoing.length, rows, all, stages: fanStages(ongoing) };
}

/** 크리에이터 지금 할 일 — 옛 크리에이터 홈과 같은 줄(creatorActionRows). 갈 곳이 따로 없는 줄은 지금 할 일 화면으로 */
export function creatorTodoList(actions: readonly CreatorActionItem[] | null): HomeList {
  const all = { href: CREATOR_ACTION_CENTER_HREF, label: "지금 할 일 모두 보기" };
  if (actions === null) return { count: null, rows: [], all };
  const rows = creatorActionRows(actions.slice(0, HOME_TODO_ROWS)).map((r): HomeRow => ({ ...r, href: r.href ?? CREATOR_ACTION_CENTER_HREF }));
  return { count: actions.length, rows, all };
}
