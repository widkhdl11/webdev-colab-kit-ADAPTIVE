import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { JsonReply } from "@/shared/lib/http/private-json";
import { officeErrorReply } from "../model/office-error";
import { parcelBriefFromRows, STAGE_KEYS, stagePageFromRows, type StageKey, type StagePage } from "../model/stage-list";

// 작업대 단계별 목록·확인창 요약 읽기 (office-workflow INV-W18). 로그인한 운영자의 세션 클라이언트로 부른다 —
// 운영자가 아니면 DB 가 42501 로 거부한다. 관리자(서비스) 키는 쓰지 않는다. 꼴이 다른 답은 오류로 다룬다.

type Rpc = Pick<SupabaseClient, "rpc">;
const MESSAGES = { limit: "목록 요청의 형식이 맞지 않아요.", failed: "목록을 읽지 못했어요. 잠시 뒤 다시 해 주세요." };
const BRIEF_MESSAGES = { limit: "라벨 QR 형식이 아니에요.", failed: "상자 정보를 읽지 못했어요. 잠시 뒤 다시 해 주세요." };

/** 서버 화면이 처음 그릴 때. 실패하면 null — 화면은 목록 자리에 오류 문구를 보이고 스캔 작업은 그대로 한다. */
export async function readStagePage(client: Rpc, stage: StageKey, offset = 0): Promise<StagePage | null> {
  const { data, error } = await client.rpc("admin_work_stage_list", { p_stage: stage, p_offset: offset });
  if (error) return null;
  return stagePageFromRows(data);
}

const moreShape = z.object({ stage: z.enum(STAGE_KEYS), offset: z.number().int().min(0).max(1_000_000) }).strict();

/** 「더 보기」 요청(`{ stage, offset }`)의 응답. 운영자가 아니면 DB 가 거부한다(42501 → 403) */
export async function stagePageReply(client: Rpc, body: unknown): Promise<JsonReply> {
  const shaped = moreShape.safeParse(body);
  if (!shaped.success) return { status: 400, body: { message: MESSAGES.limit } };
  const { stage, offset } = shaped.data;
  const { data, error } = await client.rpc("admin_work_stage_list", { p_stage: stage, p_offset: offset });
  if (error) return officeErrorReply(error.code, MESSAGES);
  const page = stagePageFromRows(data);
  if (!page) return { status: 500, body: { message: MESSAGES.failed } };
  return { status: 200, body: { page } };
}

/** 확인창 요약의 응답 — 없는 상자는 404 */
export async function parcelBriefReply(client: Rpc, qr: string): Promise<JsonReply> {
  const { data, error } = await client.rpc("admin_work_parcel_brief", { p_qr: qr });
  if (error) return officeErrorReply(error.code, BRIEF_MESSAGES);
  if (Array.isArray(data) && data.length === 0) return { status: 404, body: { message: "없는 상자예요." } };
  const brief = parcelBriefFromRows(data);
  if (!brief) return { status: 500, body: { message: BRIEF_MESSAGES.failed } };
  return { status: 200, body: { brief } };
}
