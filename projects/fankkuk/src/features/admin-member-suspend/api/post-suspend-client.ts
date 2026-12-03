import { postJson, type PostJsonOutcome } from "@/shared/lib/http/post-json-client";
import type { SuspendWrite, UnsuspendWrite } from "../model/suspend-member";

// 브라우저에서 이용 정지·해제를 보낸다(/api/admin/members/suspend · unsuspend, member-suspension INV-MS1).
const FAILED = "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";

export function postSuspend(write: SuspendWrite): Promise<PostJsonOutcome> {
  return postJson("/api/admin/members/suspend", write, FAILED);
}

export function postUnsuspend(write: UnsuspendWrite): Promise<PostJsonOutcome> {
  return postJson("/api/admin/members/unsuspend", write, FAILED);
}
