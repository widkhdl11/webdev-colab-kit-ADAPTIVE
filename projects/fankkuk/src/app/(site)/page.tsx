import type { SupabaseClient } from "@supabase/supabase-js";
import { readActionItemsOrNull } from "@/entities/action-item/api/read-action-items";
import { readMyCreatorLink } from "@/entities/creator/api/creator-link-reads";
import { readCreatorCards, readCreatorLooks, readCreatorSearchLooks, readOwnCreatorId } from "@/entities/creator/api/creator-reads";
import { readMyCreatorSettings } from "@/entities/creator/api/my-creator-settings";
import { toCardLooks, type CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { newestFirst } from "@/entities/creator/model/newest-creators";
import { readFanProfile } from "@/entities/fan/api/read-fan-profile";
import { readMyReceivedBoxes } from "@/entities/gift-reply/api/gift-reply-reads";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { readMyGiftViews } from "@/entities/order/api/fan-gift-rows";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { readReceivedRevgiftsOrNull } from "@/entities/revgift/api/revgift-reads";
import { readEarlyBoard } from "@/entities/revgift-box/api/read-early-board";
import { viewerOwnName, type Viewer } from "@/entities/session/model/viewer";
import { readCreatorActionItemsOrNull } from "@/features/creator-action-items/api/read-creator-action-items";
import { followModeOf } from "@/features/creator-follow/model/follow-mode";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { OFFICIAL_ACCOUNTS, SITE_INFO } from "@/shared/config/site-info";
import { siteOrigin } from "@/shared/config/site-origin";
import { readMyGiftProgress } from "@/widgets/creator-gift-progress/api/read-gift-progress";
import { countProgress } from "@/widgets/creator-gift-progress/model/gift-progress";
import { EARLY_BOARD_ON, earlyBoardCards } from "@/widgets/home/model/early-board";
import { mainBannerSlides, sideBannerSlides } from "@/widgets/home/model/main-banners";
import { SCROLL_ROW_MAX } from "@/widgets/home/ui/front-slots";
import { giftSendOpenFor } from "@/features/creator-follow/model/creator-gift-open";
import { LandingPage, type PriceSideKind } from "@/widgets/home/ui/landing-page";
import { MainBannerCarousel } from "@/widgets/home/ui/main-banner-carousel";
import { creatorMemberCard, fanMemberCard, type MemberCardData } from "@/widgets/home/ui/member-card";
import { SideFloatBanner } from "@/widgets/home/ui/side-float-banner";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, signedInHome } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 엔진에 사이트 이름을 알려 주는 구조화 데이터(2026-12-01 사용자, schema.org WebSite). 고정 값뿐이라 사용자 입력이 들어가지 않는다.
// 2026-12-03 사용자: 구글이 검색어 「팬꾹」을 「팬쿸」으로 고쳐 보여서 영문 이름(alternateName)과 운영 주체(Organization)를 같이 담는다.
// WebSite 는 첫 화면에만 둔다. 로고는 헤더 로고와 같은 그림(shared/ui/logo — 400×400), 이메일은 사이트 하단이 보여 주는 고객센터 주소(SITE_INFO).
// 자식 글자로 넣는다(innerHTML 을 쓰지 않는다 — 보안 게이트 NO_INNERHTML). React 19 는 script 안 글자를 따옴표 그대로 내보내 JSON 이 유지된다.
// 그래도 Next 안내대로 「<」를 유니코드 이스케이프(백슬래시 u003c)로 바꿔, 나중에 값이 바뀌어도 </script> 로 태그가 끊기지 않게 한다.
const SITE_URL = siteOrigin().origin;
const HOME_JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "팬꾹", alternateName: ["fankkuk", "Fankkuk"], url: SITE_URL },
    {
      "@type": "Organization",
      name: "팬꾹",
      alternateName: "fankkuk",
      url: SITE_URL,
      logo: `${SITE_URL}/images/logo-mark.png`,
      email: SITE_INFO.supportEmail,
      sameAs: OFFICIAL_ACCOUNTS,
    },
  ],
}).replace(/</g, "\\u003c");

/** 읽기 하나가 실패해도 메인은 그린다 — 그 칸의 숫자(판이면 판 전체)만 빠진다. 기록에는 오류 문장만(사람 정보 없음) */
function orNull<T>(p: Promise<T>, what: string): Promise<T | null> {
  return p.catch((e: unknown) => {
    console.error(`메인 — ${what}:`, e instanceof Error ? e.message : "읽지 못했다");
    return null;
  });
}

/**
 * 로그인한 사람의 개인 카드(home.md 요소 1-1)와 요금 옆 카드(요소 7) — 새 읽기 경로를 만들지 않고 역할 홈(/home · /creator)이 부르는 읽기를 그대로 부른다.
 * 모두 그 사람의 세션으로 부르는 본인 읽기다(INV-L2 로 확인한 사람 — 남의 값은 읽기 함수 쪽 권한 규칙이 막는다). 손님·운영자(아직 화면 없음)는 null.
 */
async function readMine(supabase: SupabaseClient, viewer: Viewer | null): Promise<{ member: MemberCardData; side: PriceSideKind } | null> {
  if (viewer?.role === "fan") {
    const [profile, actions, gifts, received] = await Promise.all([
      readFanProfile(supabase, viewer.userId),
      readActionItemsOrNull(supabase),
      orNull(readMyGiftViews(supabase), "보낸 선물"),
      readReceivedRevgiftsOrNull(supabase),
    ]);
    const nickname = profile?.nickname || viewerOwnName(viewer);
    return { member: fanMemberCard({ nickname, actions, gifts, receivedCount: received?.length ?? null }), side: { kind: "fan" } };
  }
  if (viewer?.role === "creator") {
    const [settings, actions, progress, boxes, gifts, link] = await Promise.all([
      orNull(readMyCreatorSettings(supabase), "공개 이름"),
      readCreatorActionItemsOrNull(supabase),
      orNull(readMyGiftProgress(supabase), "선물 현황"),
      orNull(readMyReceivedBoxes(supabase), "받은 선물"),
      orNull(readMyGiftViews(supabase), "보낸 선물"),
      orNull(readMyCreatorLink(supabase), "팬꾹 링크"),
    ]);
    // 크리에이터 홈 인사와 같은 이름 — 공개 이름, 없으면 본인 이름(채널을 만들기 전이면 로그인 아이디)
    const nickname = settings?.publicName || viewerOwnName(viewer);
    return {
      member: creatorMemberCard({
        nickname,
        actions,
        ongoingCount: progress ? countProgress(progress) : null,
        receivedCount: boxes ? boxes.length : null,
        sentGifts: gifts,
      }),
      side: link?.handle ? { kind: "creator", handle: link.handle } : { kind: "none" },
    };
  }
  return null;
}

/**
 * 크리에이터 구역 「팔로우」 탭의 카드(home.md 요소 4·6) — 팬 홈(/home)과 같은 읽기다. 팔로우한 크리에이터는 찾기 노출을 꺼도 그 팬에게 보이므로(list_creators)
 * 찾기 목록이 아니라 팔로우 목록에서 고르고, 꾸밈도 보이는 카드만 ID 로 읽는다. 팬·크리에이터만 — 손님·운영자는 null(탭 없음).
 */
async function readFollowRow(supabase: SupabaseClient, viewer: Viewer | null, storageBase: string): Promise<{ cards: CreatorCard[]; looks: Record<string, CardLook> } | null> {
  if (viewer?.role !== "fan" && viewer?.role !== "creator") return null;
  const cards = (await readCreatorCards(supabase, { signedIn: true })).filter((c) => c.following).slice(0, SCROLL_ROW_MAX);
  if (cards.length === 0) return { cards, looks: {} };
  return { cards, looks: toCardLooks(cards, await readCreatorLooks(supabase, cards.map((c) => c.id)), storageBase) };
}

// 소개 첫 화면(design-rules 16절). 2026-12-06 사용자 답 ① — 로그인한 사람도 `/` 에서 이 메인을 본다(전에는 역할 홈으로 보냈다).
// 로그인 후에는 세 군데만 바뀐다(home.md 「이 페이지만의 특이점」): 상단 바 입구 「내 홈」 하나(결정 4) · 첫 화면 오른쪽 개인 카드 · 요금 옆 카드.
// 상단 바는 사이드바가 아니라 위쪽 상단 바 그대로 — 역할 홈(/home · /creator)은 「내 홈」으로 가고 모양은 그대로다.
// 바로가기 아래는 배너 넘김 칸(home.md 요소 3) — 1번 장은 사용자 선택 소개 그림, 나머지는 임시 그림(widgets/home/model/main-banners).
// 옆에 떠 있는 세로 배너(요소 9)는 화면에 고정되므로 main 밖에 둔다. 광고 예시 그림은 개발 서버에서만 — 운영 빌드는 옆 배너 0장이라 그리지 않는다.
// 운영자 광고 배너는 다른 화면에서 기존대로 읽는다.
// 「신규 크리에이터」는 크리에이터 찾기와 같은 목록(본인 확인됨 + 찾기 노출 켜짐 — my-account INV-A10)을 최근 순으로 최대 열둘까지 넘겨 본다. 공지는 최신 셋.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const home = signedInHome(viewer);
  const storageBase = readPublicStorageBase();
  // 「신규 크리에이터」 카드의 팔로우 버튼(2026-12-08 사용자 「당연히 넣어야지」) — 크리에이터 찾기와 같게 로그인했으면 팔로우 상태를 같이 읽는다
  // 초기 크리에이터 판(home.md 요소 5) — 누구나 읽는 판 읽기(revgift-box INV-GB24)가 한도·찬 자리 수·ID 순서만 준다. 카드는 위의 찾기 목록에서 그 순서로 고른다.
  const [prices, creators, looks, noticeRows, mine, ownCreatorId, board, followed] = await Promise.all([
    readPublicPrices(supabase),
    readCreatorCards(supabase, { signedIn: viewer !== null, forSearch: true }),
    readCreatorSearchLooks(supabase),
    readNotices(supabase),
    readMine(supabase, viewer),
    viewer?.role === "creator" ? readOwnCreatorId(supabase) : Promise.resolve(null),
    EARLY_BOARD_ON ? orNull(readEarlyBoard(supabase), "초기 크리에이터 판") : Promise.resolve(null),
    orNull(readFollowRow(supabase, viewer, storageBase), "팔로우한 크리에이터"),
  ]);
  const newest = newestFirst(creators, SCROLL_ROW_MAX);
  const earlyCards = board ? earlyBoardCards(board.ids, creators) : [];
  const notices = noticeRows
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
    .map(({ id, title, date }) => ({ id, title, date }));
  return (
    <>
      <script type="application/ld+json">{HOME_JSON_LD}</script>
      <SiteHeader role="guest" current="/" member={home && viewer ? { homeHref: home, viewerId: viewer.userId } : undefined} />
      <LandingPage
        prices={prices}
        newest={newest}
        looks={toCardLooks(newest, looks, storageBase)}
        notices={notices}
        banner={<MainBannerCarousel slides={mainBannerSlides(process.env)} />}
        member={mine?.member ?? null}
        side={mine?.side ?? { kind: "guest" }}
        followMode={followModeOf(viewer)}
        ownCreatorId={ownCreatorId}
        followed={followed}
        canSend={giftSendOpenFor(viewer)}
        // 판의 「내 팬꾹 만들기」는 로그인 전에만 — 로그인한 팬은 계정 하나에 역할 하나라 크리에이터 가입으로 갈 수 없고, 크리에이터는 이미 만들었다(BACKLOG 2026-12-08)
        early={board ? { data: board, cards: earlyCards, looks: toCardLooks(earlyCards, looks, storageBase), join: viewer ? null : "/signup" } : null}
      />
      <SideFloatBanner slides={sideBannerSlides(process.env)} />
      <SiteFooter />
    </>
  );
}
