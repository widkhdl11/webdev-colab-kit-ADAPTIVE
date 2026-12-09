import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { readMyCreatorLink, readMyCreatorLook } from "@/entities/creator/api/creator-link-reads";
import { readCreatorCards } from "@/entities/creator/api/creator-reads";
import { readTagOptions } from "@/entities/creator/api/creator-tag-reads";
import { readApiCheckPlatforms, readMyVerifications, readMyVerificationState } from "@/entities/creator/api/creator-verification-reads";
import { readMyCreatorSettings } from "@/entities/creator/api/my-creator-settings";
import { readMyCreatorReceiving } from "@/entities/creator/api/receiving-reads";
import { kstToday } from "@/entities/creator/model/receiving";
import { creatorBackgroundUrl, creatorPhotoUrl, creatorSymbolUrl } from "@/entities/creator/model/link-images";
import { CREATOR_PROFILE_EDIT, creatorProfileTabHref, SIGNED_IN_HOME, parseCreatorProfileTab } from "@/entities/session/model/home-path";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { CreatorChannelOwnerRow } from "@/widgets/creator-account/ui/creator-account-page";
import { NoticeSection } from "@/widgets/creator-customize/ui/customize-sections";
import { siteOrigin } from "@/shared/config/site-origin";
import { showsLinkSection } from "@/widgets/creator-profile-edit/model/channel-tab";
import { CreatorProfileEditPage } from "@/widgets/creator-profile-edit/ui/creator-profile-edit-page";
import { DaysSection } from "@/widgets/creator-settings/ui/days-section";
import { FandomDraftProvider, FandomPreview, LookForm } from "@/widgets/creator-settings/ui/fandom-section";
import { LinkSection } from "@/widgets/creator-settings/ui/link-section";
import { MyShell } from "@/widgets/my-nav/ui/my-shell";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 크리에이터 프로필 수정 — 세 탭(?tab=profile|look|channel — 2026-12-03 꾸미기 탭 더함, 카드 fankkuk-20261203-1-d1, 없거나 모르는 값이면 프로필 — 옛 ?tab=account 도 프로필. 2026-11-13 재분류 — UX 명세 creator-profile).
// 로그인·역할 확인은 옮기기 전과 같은 함수(loadSession)와 같은 갈래다. 모두 로그인한 크리에이터 본인 것만 읽는다:
// - 모든 탭: 공개 이름·소개·찾기 노출·태그·팬덤 이름·두 색(my_creator_settings — 같은 읽기에 실려 오는 가린 휴대폰 번호는 이 화면에서 쓰지 않는다. 보안은 계정 설정), 프로필 사진·링크용 아이디(my_creator_link), 배경사진·심볼(my_creator_look).
//   태그 선택지는 고를 수 있는 것(숨기지 않은 것)만 — creator-tags INV-T3.
// - 프로필 탭만: 생일과 기념일(my_creator_receiving — 2026-11-14 계정 설정 「받기 설정」에서 옮김, creator-receiving INV-B1·B7).
// - 채널 탭만(옛 상세 설정·계정 설정에서 옮김): 채널 본인 확인(creator-verification INV-V11 — 링크 칸이 확인 여부를 쓰고 채널 소유자 확인 줄이 그린다),
//   팬덤 카드 미리보기의 공개 카드 값(creator_by_id — 본인 확인 전이라 공개 카드가 없으면 설정 값으로 채운다).
//   공지 이미지 다운로드(2026-11-14 「꾸미기」 메뉴를 없애고 옮김 — 크리에이터 ID·링크 아이디·본인 확인 여부).
// 2026-12-03 나눔: 꾸미기 탭 = 배경 사진 · 팬덤 · 태그 · 찾기 노출 · 팬덤 카드 미리보기,
//   채널 탭 = 팬꾹 링크 · 채널 소유자 확인 · 공지 이미지 다운로드(미리보기 없음). 채널 본인 확인 읽기는 두 탭 다 쓴다 —
//   꾸미기 탭은 카드 미리보기의 크리에이터 ID, 채널 탭은 링크 칸·확인 판.
// 2026-12-06 v3(UX 명세 「2026-12-05 바뀌는 것 — v3」): 링크 미리보기 이미지 고르기 구역을 없앴다 — 미리보기는 늘 프로필 사진(creator-link INV-E10 S10b).
//   꾸미기 탭은 한 판(LookForm — 배경 사진 · 팬덤 이름 · 팬마크 · 테마 색 · 태그 · 찾기 노출, 저장 줄 하나).
// 꾸미기 탭 미리보기는 팬덤 카드 하나(오른쪽 열) — 입력 판과 카드가 입력 중 값(배경 사진 포함)을 같이 보도록 FandomDraftProvider 로 감싼다.
// 2026-12-06 v4(UX 명세 「v4」, design-rules 58절): 세 탭 같은 카드 미리보기(오른쪽) — 그래서 채널 본인 확인 읽기와 공개 카드 값은 세 탭 모두 읽는다.
//   채널 탭은 인증 상태가 맨 위(완료면 한 줄, 아니면 안내 판) → 내 팬꾹 링크 → 공지 이미지. 틀은 세 탭 같은 폭(broad).
// 요청마다 그린다(force-dynamic).
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const tab = parseCreatorProfileTab((await searchParams).tab);
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  // 로그인 뒤 같은 탭으로 돌아온다(주소 끝 #앵커는 서버가 받지 못해 탭까지만)
  if (viewer?.role !== "creator") redirect(`/login?next=${encodeURIComponent(creatorProfileTabHref(tab))}`);
  const [header, settings, tagOptions, link, myLook] = await Promise.all([
    readSiteHeader(supabase, viewer, CREATOR_PROFILE_EDIT),
    readMyCreatorSettings(supabase),
    // 태그 선택지는 꾸미기 탭만 쓴다 — 다른 탭은 빈 목록(2026-12-03 code 리뷰 낮음)
    tab === "look" ? readTagOptions(supabase) : Promise.resolve([]),
    readMyCreatorLink(supabase),
    readMyCreatorLook(supabase),
  ]);
  // 크리에이터 역할인데 크리에이터 줄이 없으면 이 화면을 그릴 수 없다 — 숨기지 않고 오류로 드러낸다
  if (!settings || !link || !myLook) throw new Error("크리에이터 줄을 찾지 못했다");
  const photoBase = readPublicStorageBase();

  let profileSections: ReactNode = null;
  if (tab === "profile") {
    const receiving = await readMyCreatorReceiving(supabase);
    if (!receiving) throw new Error("크리에이터 줄을 찾지 못했다");
    profileSections = <DaysSection initial={receiving} today={kstToday(new Date())} />;
  }

  let lookTab: { sections: ReactNode; preview: ReactNode } | null = null;
  let channelSections: ReactNode = null;
  // 채널 본인 확인 — 세 탭의 카드 미리보기(크리에이터 ID · 확인 체크)와 채널 탭의 확인 판 · 링크 칸이 쓴다
  const state = await readMyVerificationState(supabase);
  if (!state) throw new Error("크리에이터 줄을 찾지 못했다");
  // 카드 미리보기 — 찾기 화면과 같은 카드 값(채널 이름·태그·평균 승인 시간). 본인 확인 전이라 공개 카드가 없으면 설정 값으로 채운다
  const [ownCard] = await readCreatorCards(supabase, { signedIn: false, followedIds: [], onlyId: state.creatorId });
  const card = { faceTone: ownCard?.faceTone ?? "", tags: ownCard?.tags ?? [], verified: state.verified };
  if (tab === "look") {
    lookTab = {
      sections: (
        <LookForm
          fanName={settings.fanName}
          colors={settings.colors}
          photoBase={photoBase}
          bgPath={myLook.bgPath}
          visibleInSearch={settings.visibleInSearch}
          tagIds={settings.tagIds}
          customTag={settings.customTag}
          tagOptions={tagOptions}
        />
      ),
      preview: (
        <FandomPreview
          publicName={settings.publicName}
          photoUrl={creatorPhotoUrl(photoBase, link.photoPath)}
          card={{
            creatorId: state.creatorId,
            channelTitle: ownCard?.channelTitle ?? "",
            intro: ownCard?.intro ?? settings.intro,
            tags: card.tags,
            approvalMinutes: ownCard?.approvalMinutes ?? null,
            faceTone: card.faceTone,
            verified: state.verified,
          }}
        />
      ),
    };
  } else if (tab === "channel") {
    // 확인 요청 목록·자동 확인 플랫폼은 채널 탭(확인 판·링크 칸)만 쓴다
    const [rows, apiPlatforms] = await Promise.all([readMyVerifications(supabase), readApiCheckPlatforms(supabase)]);
    const linkShown = showsLinkSection(state, rows);
    const linkOrigin = siteOrigin().origin;
    // 인증 상태(맨 위) → 링크 → 공지 이미지(v4 시안 순서)
    channelSections = (
      <>
        <CreatorChannelOwnerRow verification={{ state, rows, apiPlatforms: [...apiPlatforms], loginId: viewer.loginId ?? null }} />
        {/* 확인 판이 ① 팬꾹 링크 만들기를 그리는 동안에는 링크 칸이 둘이 되지 않게 빼 둔다 */}
        {linkShown ? <LinkSection initial={link} /> : null}
        {/* 공지 이미지는 채널 소유자 확인 뒤에 받을 수 있어 맨 아래 */}
        <NoticeSection creatorId={state.creatorId} verified={state.verified} handle={link.handle} siteOrigin={linkOrigin} linkPlace={linkShown ? "link" : "verify"} />
      </>
    );
  }

  return (
    <>
      <SiteHeader {...header} />
      {/* 세 탭 모두 카드들 + 미리보기 320 이라 같은 틀(2026-12-06 v4 — 채널 탭에도 미리보기) */}
      {/* 회색 바탕 + 흰 카드 — 흰 바탕 위 흰 카드가 구분되지 않아서(2026-12-06 사용자, 이 화면만 — design-rules 58절) */}
      <MyShell width="broad" backdrop="form">
        <FandomDraftProvider
          key={tab}
          fanName={settings.fanName}
          colors={settings.colors}
          symbolUrl={creatorSymbolUrl(photoBase, myLook.symbolPath)}
          backgroundUrl={creatorBackgroundUrl(photoBase, myLook.bgPath)}
        >
        <CreatorProfileEditPage
          // 탭마다 입력 상태를 새로 — 다른 탭에서 저장한 값을 서버에서 다시 받는다
          key={tab}
          tab={tab}
          profileSections={profileSections}
          lookSections={lookTab?.sections}
          lookPreview={lookTab?.preview}
          channelSections={channelSections}
          card={card}
          name={settings.publicName}
          intro={settings.intro}
          fanName={settings.fanName}
          colors={settings.colors}
          photoPath={link.photoPath}
          bgPath={myLook.bgPath}
          symbolUrl={creatorSymbolUrl(photoBase, myLook.symbolPath)}
          photoBase={photoBase}
        />
        </FandomDraftProvider>
      </MyShell>
      <SiteFooter />
    </>
  );
}
