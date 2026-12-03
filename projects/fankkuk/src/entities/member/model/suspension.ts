import { z } from "zod";

// 이용 정지 (member-suspension INV-MS1·MS7·MS10). 사유 갈래는 약관 제16조의 「서비스 이용을 제한할 수 있는」 세 경우다 —
// 글은 약관 문장 그대로 쓴다(약관과 같은지는 widgets/legal 의 시험이 본다). 갈래 값은 DB 의 검사와 같다.

export const SUSPENSION_GROUNDS = ["prohibited_items", "creator_impersonation", "payment_abuse"] as const;
export type SuspensionGround = (typeof SUSPENSION_GROUNDS)[number];

export const SUSPENSION_GROUND_LABEL: Record<SuspensionGround, string> = {
  prohibited_items: "보낼 수 없는 물품을 반복하여 보내는 경우",
  creator_impersonation: "크리에이터를 사칭하는 경우",
  payment_abuse: "결제를 악용하는 경우",
};

/** 사유 글 길이 — DB 가 앞뒤 빈칸을 뺀 1~200자로 다시 본다(INV-MS10) */
export const SUSPENSION_REASON_MAX = 200;

export function isSuspensionGround(v: unknown): v is SuspensionGround {
  return typeof v === "string" && (SUSPENSION_GROUNDS as readonly string[]).includes(v);
}

/** 지금 정지 상태(정지 중일 때만) */
export type MemberSuspension = { suspendedAt: string; ground: SuspensionGround; reason: string };

export type MemberActionKind = "suspend" | "unsuspend";
/** 정지·해제 조치 기록 한 줄 — 누가 · 언제 · 무엇을 · 왜 */
export type MemberAction = { at: string; actorNickname: string; action: MemberActionKind; ground: SuspensionGround | null; reason: string };

const ground = z.enum(SUSPENSION_GROUNDS);
const suspensionRow = z.object({ suspended_at: z.string(), ground, reason: z.string() });
const actionRow = z.object({
  at: z.string(),
  actor_nickname: z.string().nullable(),
  action: z.enum(["suspend", "unsuspend"]),
  ground: ground.nullable(),
  reason: z.string(),
});

/** 꼴이 다르면 undefined(지어내지 않는다), 정지 중이 아니면 null */
export function memberSuspensionFromRows(rows: unknown): MemberSuspension | null | undefined {
  const parsed = z.array(suspensionRow).max(1).safeParse(rows);
  if (!parsed.success) return undefined;
  const r = parsed.data[0];
  return r ? { suspendedAt: r.suspended_at, ground: r.ground, reason: r.reason } : null;
}

export function memberActionsFromRows(rows: unknown): MemberAction[] | null {
  const parsed = z.array(actionRow).safeParse(rows);
  if (!parsed.success) return null;
  return parsed.data.map((r) => ({ at: r.at, actorNickname: r.actor_nickname ?? "—", action: r.action, ground: r.ground, reason: r.reason }));
}
