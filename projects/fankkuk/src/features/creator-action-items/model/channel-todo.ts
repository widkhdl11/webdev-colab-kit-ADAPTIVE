import type { ChannelCreateItem, ChannelVerifyItem } from "@/entities/action-item/model/creator-action-items";
import { myVerificationPanel, type MyVerification, type MyVerificationState } from "@/entities/creator/model/creator-verification";
import { channelVerifyNeed } from "./channel-verify-need";

// 채널 줄 하나의 판정(signup INV-U21·U23) — 처리할 일 목록(홈 한 줄·사이드바 숫자·처리할 일 화면)과 계정 설정의 채널 타일이 같이 부른다.
// 판정을 두 읽기에 따로 적으면 한쪽만 고쳐 타일과 할 일 줄이 갈라진다(2026-12-06 코드 리뷰) — 판정은 여기 하나다.
// 채널이 없으면 만들기, 만들었고 인증을 마치지 않았으면(확인 대기 포함) 인증, 끝났거나 더 요청할 수 없거나 크리에이터 줄이 없으면(state null) 없음.

export function channelTodoOf(
  hasChannel: boolean,
  state: MyVerificationState | null,
  rows: readonly MyVerification[],
): ChannelCreateItem | ChannelVerifyItem | null {
  if (!hasChannel) return { kind: "channel_create" };
  const need = state ? channelVerifyNeed(myVerificationPanel(state, rows)) : null;
  return need ? { kind: "channel_verify", stage: need.stage } : null;
}
