import { z } from "zod";
import { NEXT_STEPS, PARCEL_KINDS, PARCEL_STATES, PARCEL_TIERS, type NextStep, type ParcelKind, type ParcelState, type OfficeTier } from "./office-parcel";

// 작업대 단계별 목록 (office-workflow INV-W18). DB 함수 admin_work_stage_list 의 답을 검사하고, 서울 날짜로 묶는다.
// 한 번에 STAGE_PAGE_SIZE 줄 — 전체 건수(total)가 같이 와서 화면이 「더 보기」로 나머지를 읽는다(말없이 잘리지 않는다).

export const STAGE_KEYS = ["inbound", "inspect", "outbound_ready", "outbound_waiting"] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

/** DB 함수가 한 번에 주는 줄 수와 같아야 한다(마이그레이션 20261210000800 의 limit 100) */
export const STAGE_PAGE_SIZE = 100;

/** 입고 대기에는 아직 송장이 없는 상자(no_waybill)도 있다 */
const stateValue = z.union([z.enum(PARCEL_STATES), z.literal("no_waybill")]);

const rowShape = z.object({
  qr: z.string().nullable(),
  kind: z.enum(PARCEL_KINDS),
  order_no: z.string(),
  sender_nickname: z.string().nullable(),
  receiver_name: z.string().nullable(),
  tier: z.enum(PARCEL_TIERS).nullable(),
  item: z.string().nullable(),
  state: stateValue,
  next_step: z.enum(NEXT_STEPS),
  entered_at: z.string().nullable(),
  total_count: z.union([z.number(), z.string()]),
});

export type StageRow = {
  qr: string | null;
  kind: ParcelKind;
  orderNo: string;
  sender: string | null;
  receiver: string | null;
  tier: OfficeTier | null;
  item: string | null;
  state: ParcelState | "no_waybill";
  nextStep: NextStep;
  enteredAt: string | null;
};

export type StagePage = { rows: StageRow[]; total: number };

/** 꼴이 다른 답이면 null */
export function stagePageFromRows(data: unknown): StagePage | null {
  const parsed = z.array(rowShape).safeParse(data);
  if (!parsed.success) return null;
  const rows = parsed.data.map((r) => ({
    qr: r.qr,
    kind: r.kind,
    orderNo: r.order_no,
    sender: r.sender_nickname,
    receiver: r.receiver_name,
    tier: r.tier,
    item: r.item,
    state: r.state,
    nextStep: r.next_step,
    enteredAt: r.entered_at,
  }));
  const total = parsed.data.length === 0 ? 0 : Number(parsed.data[0].total_count);
  if (!Number.isInteger(total) || total < rows.length) return null;
  return { rows, total };
}

const seoulDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

export type StageDay = { day: string | null; rows: StageRow[] };

/**
 * 서울 날짜(YYYY-MM-DD)로 묶는다. 들어온 순서(DB 가 오래된 것부터 준다)를 그대로 지키고,
 * 시각이 없는 줄은 맨 끝 묶음(day null)으로 모은다.
 */
export function groupByDay(rows: readonly StageRow[]): StageDay[] {
  const groups: StageDay[] = [];
  const undated: StageRow[] = [];
  for (const row of rows) {
    if (!row.enteredAt) {
      undated.push(row);
      continue;
    }
    const day = seoulDay.format(new Date(row.enteredAt));
    const last = groups.at(-1);
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  if (undated.length > 0) groups.push({ day: null, rows: undated });
  return groups;
}

/** 이어 읽은 쪽을 붙인다 — 같은 상자가 두 번 오면(사이에 목록이 바뀜) 뒤의 것을 버린다 */
export function appendPage(current: StagePage, next: StagePage): StagePage {
  const key = (r: StageRow) => r.qr ?? r.orderNo;
  const seen = new Set(current.rows.map(key));
  return { rows: [...current.rows, ...next.rows.filter((r) => !seen.has(key(r)))], total: next.total };
}

// 확인창의 상자 요약 (요청 결정 4 — 상자 번호·크리에이터·물품). DB 함수 admin_work_parcel_brief 의 답.
const briefShape = z.array(
  z.object({ qr: z.string(), kind: z.enum(PARCEL_KINDS), order_no: z.string().nullable(), receiver_name: z.string().nullable(), item: z.string().nullable(), state: z.string() }),
);

export type ParcelBrief = { qr: string; kind: ParcelKind; orderNo: string | null; receiver: string | null; item: string | null };

/** 없는 상자면 null — 꼴이 다른 답도 null */
export function parcelBriefFromRows(data: unknown): ParcelBrief | null {
  const parsed = briefShape.safeParse(data);
  if (!parsed.success || parsed.data.length !== 1) return null;
  const r = parsed.data[0];
  return { qr: r.qr, kind: r.kind, orderNo: r.order_no, receiver: r.receiver_name, item: r.item };
}

const briefBody = z.object({ qr: z.string(), kind: z.enum(PARCEL_KINDS), orderNo: z.string().nullable(), receiver: z.string().nullable(), item: z.string().nullable() });

/** 화면이 받은 응답 본문(`{ brief }`)을 검사한다 */
export function parcelBriefFromBody(body: Record<string, unknown>): ParcelBrief | null {
  const parsed = briefBody.safeParse(body.brief);
  return parsed.success ? parsed.data : null;
}

/** 화면이 받은 응답 본문(`{ page }`)을 검사한다 */
export function stagePageFromBody(body: Record<string, unknown>): StagePage | null {
  const page = z
    .object({
      rows: z.array(
        z.object({
          qr: z.string().nullable(),
          kind: z.enum(PARCEL_KINDS),
          orderNo: z.string(),
          sender: z.string().nullable(),
          receiver: z.string().nullable(),
          tier: z.enum(PARCEL_TIERS).nullable(),
          item: z.string().nullable(),
          state: stateValue,
          nextStep: z.enum(NEXT_STEPS),
          enteredAt: z.string().nullable(),
        }),
      ),
      total: z.number().int().min(0),
    })
    .safeParse(body.page);
  return page.success ? page.data : null;
}
