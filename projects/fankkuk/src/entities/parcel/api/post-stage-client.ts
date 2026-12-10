import { stagePageFromBody, type StageKey, type StagePage } from "../model/stage-list";
import { postOffice } from "./post-office-client";

// 브라우저에서 작업대 목록의 다음 쪽을 읽는다(/api/admin/work/stage-list, office-workflow INV-W18). 꼴이 다르면 실패로 돌려준다.
export async function fetchStagePage(stage: StageKey, offset: number): Promise<{ ok: true; page: StagePage } | { ok: false; message: string }> {
  const outcome = await postOffice("/api/admin/work/stage-list", { stage, offset });
  if (outcome.kind === "failed") return { ok: false, message: outcome.message };
  const page = stagePageFromBody(outcome.body);
  return page ? { ok: true, page } : { ok: false, message: "목록을 읽지 못했어요. 잠시 뒤 다시 해 주세요." };
}
