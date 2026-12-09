import { redirect } from "next/navigation";
import { readMyBlockedSenders } from "@/entities/creator/api/blocked-senders";
import { readMyAddressStatus } from "@/entities/address/api/my-address-status";
import { readMyCreatorSettings } from "@/entities/creator/api/my-creator-settings";
import { readMyCreatorReceiving } from "@/entities/creator/api/receiving-reads";
import { readMySignatureLink } from "@/entities/creator/api/signature-link-reads";
import { kstToday } from "@/entities/creator/model/receiving";
import { readMyHardItems } from "@/entities/gift-item/api/hard-items-reads";
import { readMyChannelTodo } from "@/features/creator-action-items/api/read-creator-action-items";
import { CREATOR_SETTINGS, SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { readSealingPublicKeyPem } from "@/shared/lib/envelope/sealing-key-config";
import { CreatorLeaveBody, CreatorSecurityRows } from "@/widgets/creator-account/ui/creator-account-page";
import { CreatorSettingsPage } from "@/widgets/creator-settings/ui/creator-settings-page";
import { MyShell } from "@/widgets/my-nav/ui/my-shell";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 2026-11-13 같은 날 사용자 지시: 이 화면은 「계정 설정」 — 보안(비밀번호·휴대폰 번호)·회원 탈퇴가 여기로 왔다. 휴대폰 번호(가린 값)를 my_creator_settings 에서 읽는다(연락처가 담겨 요청마다 그린다).
// 2026-11-13 재분류: 팬덤(팬덤 이름·테마 색·카드 미리보기)과 선물 링크 주소는 프로필 수정 「채널」 탭으로 옮겼고, 그 칸에 쓰던 읽기(my_creator_settings·my_creator_link·my_creator_look·creator_by_id·채널 본인 확인)도 그 화면(app/(site)/creator/profile/page.tsx)으로 옮겼다.
// 아래는 옮기기 전 설명이다.
// 크리에이터 상세 설정 (design-rules 12절 · 27절, 틀 폭 1200 — 「팬덤」 입력 + 미리보기 두 단). 모두 로그인한 크리에이터 본인 것만 읽는다:
// 팬덤 이름·테마 색(my_creator_settings — creator-link INV-E13)과 카드 미리보기에 쓰는 사진·배경·심볼(my_creator_link · my_creator_look)·공개 카드 값(creator_by_id),
// 차단 목록(INV-D9)·주소 등록 여부(INV-P13 — 주소는 값이 아니라 등록 여부와 봉인에 넣을 크리에이터 ID 만), 채널 본인 확인(creator-verification INV-V11),
// 알림 두 칸(my_account — INV-A11), 받는 상태·팬당 한도·생일·기념일(creator-receiving INV-B1·B6), 받기 어려운 품목(hard-items INV-H3·H6),
// 링크용 아이디(creator-link INV-E1·E4), 승인 서명 연결 여부와 연결한 때(approval-signature INV-S16).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  if (viewer?.role !== "creator") redirect(`/login?next=${CREATOR_SETTINGS}`);
  const [header, blockedFans, address, receiving, hardItems, signatureLink, settings, channelTodo] = await Promise.all([
    readSiteHeader(supabase, viewer, "/creator/settings"),
    readMyBlockedSenders(supabase),
    readMyAddressStatus(supabase),
    readMyCreatorReceiving(supabase),
    readMyHardItems(supabase),
    readMySignatureLink(supabase),
    readMyCreatorSettings(supabase),
    // 2026-12-06 「선물을 받으려면 먼저 해 주세요」의 채널 타일 — 처리할 일의 채널 줄과 같은 판정(signup INV-U21·U23)
    readMyChannelTodo(supabase),
  ]);
  // 크리에이터 역할인데 크리에이터 줄이 없으면 이 화면을 그릴 수 없다 — 숨기지 않고 오류로 드러낸다
  if (!address || !receiving || !settings) throw new Error("크리에이터 줄을 찾지 못했다");
  return (
    <>
      <SiteHeader {...header} />
      {/* 입력·설정형 720 틀, 사이드바를 뺀 영역 가운데(design-rules 00절 「본문 틀」). 2026-12-05 까지는 1200 틀 안 왼쪽 720 이라 승인 서명 화면(720 가운데)으로 넘어가면 본문이 옆으로 옮겨졌다 */}
      <MyShell width="form" backdrop="form">
        <CreatorSettingsPage
          address={address}
          sealingKeyPem={readSealingPublicKeyPem(process.env)}
          blockedFans={blockedFans}
          receiving={receiving}
          hardItems={hardItems}
          today={kstToday(new Date())}
          signatureLink={signatureLink}
          channelTodo={channelTodo}
          security={<CreatorSecurityRows phoneMasked={settings.phoneMasked} />}
          leave={<CreatorLeaveBody />}
        />
      </MyShell>
      <SiteFooter />
    </>
  );
}
