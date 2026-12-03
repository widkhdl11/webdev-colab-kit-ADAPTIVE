import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Viewer } from "@/entities/session/model/viewer";
import type { JsonReply } from "@/shared/lib/http/private-json";

// 가입 마지막 화면의 「나중에 하기」 기록 — 앱 서버 (creator-verification INV-V23).
// 누구의 기록인지는 세션의 사람이고(DB 함수가 토큰의 크리에이터로 쓴다), 본문에는 종류 하나만 온다.
// 화면이 보낼 수 있는 것은 나중에 하기 두 종류뿐 — 거절 기록(verify_refused)은 확인 요청을 처리하는 서버만 남긴다.
// 기록이 실패해도 화면 이동을 막지 않게 200 을 돌려주고, 실패는 서버 로그에 코드만 남긴다.

export type SignupStopDeps = { session: Pick<SupabaseClient, "rpc">; viewer: Viewer | null };

export const SIGNUP_STOP_EVENTS = ["later_channel_new", "later_channel_made"] as const;
export type SignupStopEvent = (typeof SIGNUP_STOP_EVENTS)[number];

const bodyShape = z.object({ event: z.enum(SIGNUP_STOP_EVENTS) }).strict();

export async function recordSignupStop(deps: SignupStopDeps, body: unknown): Promise<JsonReply> {
  if (!deps.viewer) return { status: 401, body: { message: "로그인이 필요합니다." } };
  if (deps.viewer.role !== "creator") return { status: 403, body: { message: "크리에이터 계정만 이용할 수 있습니다." } };
  const shaped = bodyShape.safeParse(body);
  if (!shaped.success) return { status: 400, body: { message: "유효하지 않은 요청입니다." } };
  const { error } = await deps.session.rpc("record_creator_signup_stop", { p_event: shaped.data.event });
  if (error) console.error(`멈춤 기록을 남기지 못했다: ${error.code ?? "코드 없음"}`);
  return { status: 200, body: { ok: true } };
}
