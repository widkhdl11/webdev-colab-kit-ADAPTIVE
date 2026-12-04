import { describe, expect, it } from "vitest";
import type { PanelStage } from "@/entities/creator/model/creator-verification";
import { channelVerifyNeed } from "./channel-verify-need";

// signup INV-U23: 채널을 만들었지만 채널 인증을 마치지 않은 크리에이터에게 보안 줄 — 확인 전·반려·확인 대기(2026-12-04 오후, 기다리는 동안도 남긴다).

describe("INV-U23: 채널 인증 보안 줄을 띄울 단계", () => {
  it("INV-U23 (S23): 확인 전(팬꾹 링크 전 포함)은 인증 전 줄, 반려는 반려 줄", () => {
    expect(channelVerifyNeed({ stage: "idle", mode: "verify" })).toEqual({ stage: "idle" });
    expect(channelVerifyNeed({ stage: "link_needed", mode: "verify" })).toEqual({ stage: "idle" });
    expect(channelVerifyNeed({ stage: "rejected", mode: "verify" })).toEqual({ stage: "rejected" });
  });

  it("INV-U23 (S23c): 요청을 보내 확인 대기면 「확인 중」 줄 — 사라지지 않는다", () => {
    expect(channelVerifyNeed({ stage: "waiting", mode: "verify" })).toEqual({ stage: "waiting" });
  });

  it("INV-U23 (S23a, 실패경로): 확인됨 · 재확인 유예 · 신청 마감에는 줄이 없다", () => {
    const none: PanelStage[] = ["verified", "recheck_missing", "locked"];
    for (const stage of none) expect(channelVerifyNeed({ stage, mode: "verify" })).toBeNull();
  });

  it("INV-U23 (S23a, 실패경로): 이미 인증된 크리에이터의 채널 이사 요청이 확인 대기여도 줄이 없다", () => {
    expect(channelVerifyNeed({ stage: "waiting", mode: "move" })).toBeNull();
  });
});
