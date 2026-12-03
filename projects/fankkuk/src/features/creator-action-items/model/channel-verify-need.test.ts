import { describe, expect, it } from "vitest";
import type { PanelStage } from "@/entities/creator/model/creator-verification";
import { channelVerifyNeed } from "./channel-verify-need";

// signup INV-U23: 채널을 만들었지만 확인을 요청하지 않은 크리에이터에게만 「채널 확인 요청」 줄.

describe("INV-U23: 채널 확인 요청 줄을 띄울 단계", () => {
  it("INV-U23 (S23): 확인 전(팬꾹 링크 전 포함)은 줄, 반려는 반려 표시가 붙은 줄", () => {
    expect(channelVerifyNeed("idle")).toEqual({ rejected: false });
    expect(channelVerifyNeed("link_needed")).toEqual({ rejected: false });
    expect(channelVerifyNeed("rejected")).toEqual({ rejected: true });
  });

  it("INV-U23 (S23a, 실패경로): 확인 대기 · 확인됨 · 재확인 유예 · 신청 마감에는 줄이 없다", () => {
    const none: PanelStage[] = ["waiting", "verified", "recheck_missing", "locked"];
    for (const stage of none) expect(channelVerifyNeed(stage)).toBeNull();
  });
});
