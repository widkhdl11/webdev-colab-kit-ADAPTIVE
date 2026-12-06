import type { SupabaseClient } from "@supabase/supabase-js";
import { readCreatorActionRows } from "@/entities/action-item/api/read-action-items";
import {
  withAddressRegisterItem,
  withChannelCreateItem,
  withChannelVerifyItem,
  withSignatureLinkItem,
  type ChannelCreateItem,
  type ChannelVerifyItem,
  type CreatorActionItem,
} from "@/entities/action-item/model/creator-action-items";
import { readMyAddressRegisteredOrThrow } from "@/entities/address/api/my-address-status";
import { readMyChannelMadeOrThrow } from "@/entities/creator/api/my-channel-reads";
import { readMySignatureLinkOrThrow } from "@/entities/creator/api/signature-link-reads";
import { readMyVerifications, readMyVerificationState } from "@/entities/creator/api/creator-verification-reads";
import { channelTodoOf } from "../model/channel-todo";

// 크리에이터 처리할 일 읽기(action-center INV-J5·J6·J7) — DB 줄(entities/action-item)과 승인 서명 연결 여부(entities/creator)를 한 결과로 합친다.
// 한 화면에서 한 번 부르고 그 결과를 사이드바 숫자·홈 한 줄·처리할 일 목록에 함께 넘긴다(숫자는 줄 수 — 따로 세지 않는다).
// 연결 전이면 맨 앞에 승인 서명 연결 줄(signup INV-U20 · approval-signature INV-S16). 연결 여부를 못 읽으면 줄을 지어내지도 빼지도 않고 전체가 실패.
// 채널을 만들기 전(닉네임 없음)이면 그보다 위에 채널 만들기 줄(signup INV-U21), 만든 뒤 채널 인증을 마치지 않았으면(확인 대기 포함) 그 자리에 채널 인증 보안 줄(INV-U23), 주소가 없으면 맨 위에 배송지 등록 줄(signup INV-U22 — 가입 순서대로 4단계가 5단계보다 먼저). 계정 칸·주소 상태를 못 읽어도 전체가 실패.

export async function readCreatorActionItems(client: Pick<SupabaseClient, "rpc">): Promise<CreatorActionItem[]> {
  const [rows, link, hasChannel, hasAddress, verifyState, verifyRows] = await Promise.all([
    readCreatorActionRows(client),
    readMySignatureLinkOrThrow(client),
    readMyChannelMadeOrThrow(client),
    readMyAddressRegisteredOrThrow(client),
    readMyVerificationState(client),
    readMyVerifications(client),
  ]);
  // signup INV-U21·U23: 채널 줄 판정은 계정 설정 채널 타일과 같은 함수(channelTodoOf) — 만들기 전이면 만들기 줄, 만든 뒤 인증을 마치지 않았으면 인증 줄
  const channel = channelTodoOf(hasChannel, verifyState, verifyRows);
  return withChannelVerifyItem(
    withAddressRegisterItem(withChannelCreateItem(withSignatureLinkItem(rows, link.linked), channel?.kind !== "channel_create"), hasAddress),
    channel?.kind === "channel_verify" ? channel : null,
  );
}

/** 계정 설정 「선물을 받으려면 먼저 해 주세요」의 채널 타일 — 처리할 일의 채널 줄과 같은 판정 함수(channelTodoOf, signup INV-U21·U23).
 *  채널이 없으면 채널 만들기, 만들었고 인증을 마치지 않았으면(확인 대기 포함) 채널 인증, 끝났거나 더 요청할 수 없으면 null. 못 읽으면 전체가 실패 */
export async function readMyChannelTodo(client: Pick<SupabaseClient, "rpc">): Promise<ChannelCreateItem | ChannelVerifyItem | null> {
  const [hasChannel, verifyState, verifyRows] = await Promise.all([readMyChannelMadeOrThrow(client), readMyVerificationState(client), readMyVerifications(client)]);
  return channelTodoOf(hasChannel, verifyState, verifyRows);
}

/** 숫자만 곁들이는 화면(사이드바·홈)용 — 못 읽으면 null(뱃지와 한 줄이 함께 빠진다) */
export async function readCreatorActionItemsOrNull(client: Pick<SupabaseClient, "rpc">): Promise<CreatorActionItem[] | null> {
  try {
    return await readCreatorActionItems(client);
  } catch (e) {
    console.error(e instanceof Error ? e.message : "크리에이터 처리할 일을 읽지 못했다");
    return null;
  }
}
