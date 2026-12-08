import { z } from "zod";
import { formatMonthDayKo } from "@/shared/lib/format/datetime";

// 지금 할 일 줄 (action-center INV-J1·J2·J3 — 2026-10-21 화면 이름 「처리할 일」 → 「지금 할 일」). DB 읽기 함수 하나(my_action_items)의 줄을 그대로 카드로 쓴다 — 저장된 목록이 아니라
// 읽을 때마다 원천 상태에서 계산된 결과다. 사이드바 숫자·홈 한 줄·처리할 일 화면·선물 상세 맨 위 한 줄은 모두 이 배열 하나에서 나온다(J2).
// 숫자는 배열 길이다 — 따로 세는 길을 만들지 않는다.

export type ActionItem =
  | {
      kind: "difference";
      orderNo: string;
      boxId: string;
      boxLabel: string;
      boxSeq: number;
      creatorName: string;
      declaredTier: string;
      measuredTier: string;
      amountKrw: number;
      /** 기한 = 그 상자의 검수 완료 스캔 + 168시간(payment INV-M13, 2026-10-21). 스캔 전(실측만 있음)이면 null */
      dueAt: string | null;
    }
  | { kind: "missing_box"; orderNo: string; boxId: string; boxLabel: string; boxSeq: number; creatorName: string; declaredTier: string; dueAt: string }
  | { kind: "revgift"; orderNo: string; creatorName: string; tier: string; dueAt: string }
  // 반송 주소 확인(office-workflow INV-W15) — 반송 대기 · 확인 전 상자 하나. 기한 = 반송 대기 + 30일(지나면 처분 대상).
  | { kind: "return_address"; orderNo: string; boxId: string; boxLabel: string; boxSeq: number; creatorName: string; declaredTier: string; dueAt: string }
  // 결제 미완료(payment INV-M22, action-center INV-J1 표) — 결제 대기 주문 하나. 금액 = 처음 결제 대기에 저장한 금액, 기한 = 처음 결제 대기 + 24시간(INV-M15 가 닫는 때)
  | { kind: "unpaid"; orderNo: string; creatorName: string; amountKrw: number; dueAt: string };

const base = { order_no: z.string(), creator_name: z.string(), tier: z.string(), due_at: z.string() };

const rowShape = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("difference"),
    box_id: z.string().uuid(),
    box_label: z.string(),
    box_seq: z.number().int(),
    measured_tier: z.string(),
    amount_krw: z.number().int().positive(),
    due_at: z.string().nullable(),
  }),
  z.object({ ...base, kind: z.literal("missing_box"), box_id: z.string().uuid(), box_label: z.string(), box_seq: z.number().int() }),
  z.object({ ...base, kind: z.literal("revgift") }),
  z.object({ ...base, kind: z.literal("return_address"), box_id: z.string().uuid(), box_label: z.string(), box_seq: z.number().int() }),
  // 결제 미완료는 상자가 아니라 주문 하나의 줄이다 — 상자·구간 칸이 비어 있다
  z.object({ ...base, kind: z.literal("unpaid"), tier: z.null(), amount_krw: z.number().int().positive() }),
]);

/** 꼴이 다른 줄이 하나라도 있으면 예외 — 숫자와 목록이 서로 다른 줄 수를 말하지 않게 일부만 버리지 않는다. */
export function parseActionItems(data: unknown): ActionItem[] {
  return z
    .array(rowShape)
    .parse(data ?? [])
    .map((r): ActionItem => {
      if (r.kind === "difference") {
        return {
          kind: r.kind,
          orderNo: r.order_no,
          boxId: r.box_id,
          boxLabel: r.box_label,
          boxSeq: r.box_seq,
          creatorName: r.creator_name,
          declaredTier: r.tier,
          measuredTier: r.measured_tier,
          amountKrw: r.amount_krw,
          dueAt: r.due_at,
        };
      }
      if (r.kind === "missing_box" || r.kind === "return_address") {
        return {
          kind: r.kind,
          orderNo: r.order_no,
          boxId: r.box_id,
          boxLabel: r.box_label,
          boxSeq: r.box_seq,
          creatorName: r.creator_name,
          declaredTier: r.tier,
          dueAt: r.due_at,
        };
      }
      if (r.kind === "unpaid") return { kind: r.kind, orderNo: r.order_no, creatorName: r.creator_name, amountKrw: r.amount_krw, dueAt: r.due_at };
      return { kind: r.kind, orderNo: r.order_no, creatorName: r.creator_name, tier: r.tier, dueAt: r.due_at };
    });
}

/** 팬 쪽 할 일 줄의 제목 — 지금 할 일 목록 줄과 보낸 선물 카드의 할 일 한 줄이 같은 글자를 쓴다(2026-10-22 리뷰: 두 벌이던 것을 하나로). 받은 역조공 줄은 제목에 이름이 들어가 따로 만든다 */
export const FAN_TODO_TITLE: Record<Exclude<ActionItem["kind"], "revgift">, string> = {
  difference: "추가 결제",
  missing_box: "미도착 상자 확인",
  return_address: "반송 주소 확인",
  unpaid: "결제 대기",
};

/**
 * 팬 할 일 줄의 글 — 일 이름 · 어느 선물인지. 지금 할 일 화면의 줄과 메인(`/`) 개인 카드의 첫 줄이 같은 글자를 쓴다.
 * 도착이 늦어요에 붙던 태그 「송장번호 입력」은 뺐다 — 아직 보내지 않은 팬에게는 맞지 않는 말이다(2026-10-22 d113 진단 C-1).
 */
export function fanTodoCopy(item: ActionItem): { title: string; meta: string } {
  if (item.kind === "difference") return { title: FAN_TODO_TITLE.difference, meta: `${item.creatorName}님께 보낸 선물 · 상자 ${item.boxSeq}` };
  if (item.kind === "missing_box") return { title: FAN_TODO_TITLE.missing_box, meta: `${item.creatorName}님께 보낸 선물 · 상자 ${item.boxSeq}` };
  if (item.kind === "unpaid") return { title: FAN_TODO_TITLE.unpaid, meta: `${item.creatorName}님께 보낼 선물` };
  if (item.kind === "return_address") return { title: FAN_TODO_TITLE.return_address, meta: `${item.creatorName}님께 보낸 선물 · 상자 ${item.boxSeq}` };
  return { title: `${item.creatorName}님이 보낸 선물 받기`, meta: "선물 수락 여부 선택" };
}

/** 선물 상세 맨 위 「지금 할 일」 칸(action-center INV-J13) — 같은 읽기 결과에서 그 주문(역조공은 몫)의 줄만. 상세가 따로 계산하지 않는다 */
export function actionItemsOfOrder(items: readonly ActionItem[], orderNo: string): ActionItem[] {
  return items.filter((it) => it.orderNo === orderNo);
}

/** 지금 할 일 화면 주소(2026-10-21 카드 d104 — 화면 이름 「지금 할 일」, 주소는 그대로) */
export const ACTION_CENTER_HREF = "/me/actions";

/** 선물 상세의 「지금 할 일」 칸 조각 이름 — 칸의 id 이자 링크의 고정 조각(action-center INV-J13, notifications INV-N9) */
export const TODO_FRAGMENT = "todo";

/**
 * 선물 상세 주소(action-center INV-J12) — 팬 선물(FC-)도 받은 역조공 몫(RG-)도 `/gifts/{주문번호}` 하나다.
 * todo = 지금 할 일 줄·알림에서 갈 때 — 고정 조각 `#todo` 만 붙인다(그 자체로는 아무것도 처리하지 않는다).
 */
export function giftDetailHref(orderNo: string, todo = false): string {
  return `/gifts/${orderNo}${todo ? `#${TODO_FRAGMENT}` : ""}`;
}

/**
 * 결제창에서 실패하고 선물 보내기로 돌아왔을 때의 「결제하기 ›」 주소(2026-10-22 d113 진단 D-3, payment INV-M22 ⑤).
 * 쿼리로 온 주문번호는 믿지 않는다 — 로그인한 사람의 지금 할 일 읽기 결과(INV-J3)에 그 주문의 결제 미완료 줄이 있을 때만 주소를 준다.
 * 남의 주문번호·결제가 끝난 주문·형식이 틀린 값·읽기 실패(null)는 모두 null — 링크를 그리지 않는다. 주소는 줄의 주문번호로 만든다.
 */
export function unpaidResumeHref(items: readonly ActionItem[] | null, orderParam: unknown): string | null {
  if (items === null || typeof orderParam !== "string") return null;
  const line = items.find((it) => it.kind === "unpaid" && it.orderNo === orderParam);
  return line ? giftDetailHref(line.orderNo, true) : null;
}

/** 가장 급한 줄이 먼저 — 기한이 이른 순, 기한이 아직 없는 줄(검수 완료 스캔 전 차액)은 뒤. 같은 기한이면 읽은 순서 그대로 */
export function byUrgency(items: readonly ActionItem[]): ActionItem[] {
  const at = (it: ActionItem) => (it.dueAt ? Date.parse(it.dueAt) : Number.POSITIVE_INFINITY);
  return [...items].sort((a, b) => at(a) - at(b));
}

/** 선물 상세 요약 상자의 「추가 결제 N원」 — 맨 위 칸(INV-J13)에 뜨는 추가 결제 줄의 금액 합. 칸과 같은 줄에서 세므로 끝난 주문·반송 대기 상자의 차액은 들어가지 않는다 */
export function differenceDueKrw(items: readonly ActionItem[]): number {
  return items.reduce((sum, it) => (it.kind === "difference" ? sum + it.amountKrw : sum), 0);
}

/** 처분 예정 날짜 문장(office-workflow INV-W15, 용어집 dispose_due 행) — 기한은 반송 대기 + 30일, 날짜는 서울 날짜. 팬·크리에이터 처리할 일이 같이 쓴다 */
export function disposeDueText(dueAt: string): string {
  return `${formatMonthDayKo(dueAt)}까지 미확인 시 처분 대상`;
}
