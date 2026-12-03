import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SUSPENSION_GROUNDS } from "@/entities/member/model/suspension";
import { readAdminAccess } from "@/entities/session/api/read-admin-access";
import type { JsonReply } from "@/shared/lib/http/private-json";

// 회원 이용 정지·해제 (member-suspension INV-MS1·MS7·MS10). 대표 판정·사유 검사·기록·로그인 막기·세션 끊기는 DB 함수가 한 처리로 한다.
// 여기서는 어긋난 입력을 DB 까지 보내지 않고, DB 의 거부를 안내로 바꾼다. 세션 클라이언트로 부른다 — 「누가」는 DB 가 그 토큰의 사람으로 적는다.

export const SUSPEND_MESSAGE = {
  notFound: "요청한 항목을 찾을 수 없습니다.",
  ownerOnly: "이용 정지와 해제는 대표만 할 수 있어요.",
  badRequest: "유효하지 않은 요청입니다.",
  ground: "정지 사유를 하나 골라 주세요.",
  reasonLength: "사유를 1~200자로 써 주세요.",
  reasonDigits: "사유에 연락처나 계좌번호는 쓰지 마세요. 숫자가 10자리 이상 이어지면 받지 않아요.",
  notMember: "이용 정지할 수 있는 회원이 아니에요.",
  alreadySuspended: "이미 이용 정지된 회원이에요.",
  notSuspended: "이용 정지된 회원이 아니에요.",
  failed: "처리하지 못했어요. 잠시 뒤 다시 해 주세요.",
} as const;

// 사유 길이는 DB 가 다시 본다(앞뒤 빈칸을 뺀 1~200자) — 여기서는 터무니없이 긴 본문만 DB 앞에서 끊는다.
const suspendShape = z.object({ memberId: z.uuid(), ground: z.enum(SUSPENSION_GROUNDS), reason: z.string().max(1000) }).strict();
const unsuspendShape = z.object({ memberId: z.uuid(), reason: z.string().max(1000) }).strict();

export type SuspendWrite = z.input<typeof suspendShape>;
export type UnsuspendWrite = z.input<typeof unsuspendShape>;

function errorReply(code: string | undefined, kind: "suspend" | "unsuspend"): JsonReply {
  const m = SUSPEND_MESSAGE;
  if (code === "42501") return { status: 403, body: { message: m.ownerOnly } };
  if (code === "22023") return { status: 400, body: { message: m.ground, field: "ground" } };
  if (code === "P0026") return { status: 400, body: { message: m.reasonLength, field: "reason" } };
  if (code === "P0027") return { status: 400, body: { message: m.reasonDigits, field: "reason" } };
  if (code === "P0002") return { status: 404, body: { message: m.notMember } };
  if (code === "P0023") return { status: 409, body: { message: kind === "suspend" ? m.alreadySuspended : m.notSuspended } };
  return { status: 500, body: { message: m.failed } };
}

async function ownerGate(session: Pick<SupabaseClient, "rpc">): Promise<JsonReply | null> {
  // admin-console INV-K1: 운영자가 아니면 관리자 기능이 있는 줄도 모르게 404. INV-MS1: 직원은 403(최종 판정은 DB)
  const access = await readAdminAccess(session);
  if (access === "not_found") return { status: 404, body: { message: SUSPEND_MESSAGE.notFound } };
  if (access !== "owner") return { status: 403, body: { message: SUSPEND_MESSAGE.ownerOnly } };
  return null;
}

export async function suspendMember(session: Pick<SupabaseClient, "rpc">, body: unknown): Promise<JsonReply> {
  const gate = await ownerGate(session);
  if (gate) return gate;
  const input = suspendShape.safeParse(body);
  if (!input.success) return { status: 400, body: { message: SUSPEND_MESSAGE.badRequest } };
  const { error } = await session.rpc("admin_suspend_member", { p_member: input.data.memberId, p_ground: input.data.ground, p_reason: input.data.reason });
  if (error) return errorReply(error.code, "suspend");
  return { status: 200, body: { ok: true } };
}

export async function unsuspendMember(session: Pick<SupabaseClient, "rpc">, body: unknown): Promise<JsonReply> {
  const gate = await ownerGate(session);
  if (gate) return gate;
  const input = unsuspendShape.safeParse(body);
  if (!input.success) return { status: 400, body: { message: SUSPEND_MESSAGE.badRequest } };
  const { error } = await session.rpc("admin_unsuspend_member", { p_member: input.data.memberId, p_reason: input.data.reason });
  if (error) return errorReply(error.code, "unsuspend");
  return { status: 200, body: { ok: true } };
}
