import type { SupabaseClient } from "@supabase/supabase-js";
import { readMyVerifications, readMyVerificationState } from "@/entities/creator/api/creator-verification-reads";
import { myVerificationPanel } from "@/entities/creator/model/creator-verification";
import { channelVerifyNeed } from "@/features/creator-action-items/model/channel-verify-need";

// 본인이 자기 공개 페이지를 볼 때 「내 팬꾹」 꼬리표 옆 회색 배지 「채널 인증 확인 중」을 보일지 (UX 명세 handle.md 2026-12-04, 시안 channel-verify-gift-gate-20261204 [4]).
// 처리할 일의 채널 인증 보안 줄(signup INV-U23)과 같은 판단이다 — 인증 전이고 확인 대기일 때만. 이미 인증된 크리에이터의 채널 이사 대기는 아니다.
// 읽기는 크리에이터 본인용 기존 함수(my_creator_verification_state · my_creator_verifications)다. 본인일 때만 부른다(부르는 쪽이 정한다).
// 읽지 못하면 배지 없이 둔다 — 배지 하나 때문에 페이지를 막지 않는다.

export async function readSelfVerifyWaiting(client: Pick<SupabaseClient, "rpc">): Promise<boolean> {
  try {
    const [state, rows] = await Promise.all([readMyVerificationState(client), readMyVerifications(client)]);
    if (!state) return false;
    return channelVerifyNeed(myVerificationPanel(state, rows))?.stage === "waiting";
  } catch (e) {
    console.error(e instanceof Error ? e.message : "본인 확인 단계를 읽지 못했다");
    return false;
  }
}
