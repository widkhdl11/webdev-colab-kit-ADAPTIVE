import type { ChannelVerifyStage } from "@/entities/action-item/model/creator-action-items";
import type { MyVerificationPanel } from "@/entities/creator/model/creator-verification";

// signup INV-U23: 채널 확인 칸의 단계로 채널 인증 보안 줄을 띄울지 정한다.
// 확인 전(팬꾹 링크 전 포함)·반려·확인 대기(2026-12-04 오후 — 기다리는 동안에도 선물을 받지 못하므로 남긴다).
// 확인됨·재확인 유예·신청 마감(더 요청할 수 없음)에는 띄우지 않는다.
// 이미 인증된 크리에이터의 채널 이사 요청(mode "move")이 확인 대기여도 띄우지 않는다 — 인증은 이미 끝났다.

export function channelVerifyNeed(panel: Pick<MyVerificationPanel, "stage" | "mode">): { stage: ChannelVerifyStage } | null {
  if (panel.mode === "move") return null;
  const stage = panel.stage;
  if (stage === "idle" || stage === "link_needed") return { stage: "idle" };
  if (stage === "rejected") return { stage: "rejected" };
  if (stage === "waiting") return { stage: "waiting" };
  return null;
}
