import type { PanelStage } from "@/entities/creator/model/creator-verification";

// signup INV-U23: 채널 확인 칸의 단계로 「채널 확인 요청」 줄을 띄울지 정한다.
// 확인 전(팬꾹 링크 전 포함)·반려만 — 요청을 보낸 뒤(확인 대기)·확인됨·재확인 유예·신청 마감(더 요청할 수 없음)에는 띄우지 않는다.

export function channelVerifyNeed(stage: PanelStage): { rejected: boolean } | null {
  if (stage === "idle" || stage === "link_needed") return { rejected: false };
  if (stage === "rejected") return { rejected: true };
  return null;
}
