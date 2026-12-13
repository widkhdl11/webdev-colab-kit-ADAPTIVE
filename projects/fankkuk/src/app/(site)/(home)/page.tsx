import type { SupabaseClient } from "@supabase/supabase-js";
import { readActionItemsOrNull } from "@/entities/action-item/api/read-action-items";
import { readPublicBannersOrNull } from "@/entities/banner/api/read-banners";
import { readCreatorCards, readCreatorJoinOrder, readCreatorLooks, readCreatorSearchLooks, readOwnCreatorId } from "@/entities/creator/api/creator-reads";
import { readMyCreatorSettings } from "@/entities/creator/api/my-creator-settings";
import { toCardLooks, type CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { newestFirst } from "@/entities/creator/model/newest-creators";
import { readFanProfile } from "@/entities/fan/api/read-fan-profile";
import { fanImageUrl } from "@/entities/fan/model/fan-profile";
import { creatorBackgroundMobileUrl } from "@/entities/creator/model/link-images";
import { readMyReceivedBoxes } from "@/entities/gift-reply/api/gift-reply-reads";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { readMyGiftViews } from "@/entities/order/api/fan-gift-rows";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { readReceivedRevgiftsOrNull } from "@/entities/revgift/api/revgift-reads";
import { readEarlyBoard } from "@/entities/revgift-box/api/read-early-board";
import { readMyEarlyStatus } from "@/entities/revgift-box/api/read-early-status";
import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import { viewerOwnName, type Viewer } from "@/entities/session/model/viewer";
import { readCreatorActionItemsOrNull } from "@/features/creator-action-items/api/read-creator-action-items";
import { followModeOf } from "@/features/creator-follow/model/follow-mode";
import { FollowButton } from "@/features/creator-follow/ui/follow-button";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { OFFICIAL_ACCOUNTS, SITE_INFO } from "@/shared/config/site-info";
import { siteOrigin } from "@/shared/config/site-origin";
import type { StatusTone } from "@/shared/ui/status-tone";
import { readMyGiftProgress } from "@/widgets/creator-gift-progress/api/read-gift-progress";
import { countProgress, receivedStepOf, sentStepOf, type GiftProgress, type ProgressStepKey } from "@/widgets/creator-gift-progress/model/gift-progress";
import { PROGRESS_STEP_LABEL } from "@/widgets/creator-gift-progress/ui/gift-progress-page";
import { EARLY_BOARD_ON, earlyBoardCards } from "@/widgets/home/model/early-board";
import { earlyStatusParts } from "@/widgets/home/model/early-status";
import { sideBannerSlides } from "@/widgets/home/model/main-banners";
import { CREATOR_PROGRESS_ROWS, creatorTodoList, fanProgressList, fanTodoList, type HomeList, type HomeRow } from "@/widgets/home/model/member-home";
import { mainBannerSlot } from "@/widgets/home/ui/banner-slots";
import { CreatorCardRow, SCROLL_ROW_MAX } from "@/widgets/home/ui/front-slots";
import { giftSendOpenFor } from "@/features/creator-follow/model/creator-gift-open";
import { LandingPage } from "@/widgets/home/ui/landing-page";
import { creatorMemberCard, fanMemberCard, type MemberStat } from "@/widgets/home/ui/member-card";
import { MemberHome } from "@/widgets/home/ui/member-home";
import { SideFloatBanner } from "@/widgets/home/ui/side-float-banner";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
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

// 홈 진행 중인 선물 뱃지 색(design-rules 35절 「진행 상태 색 뱃지」) — 옛 크리에이터 홈(/creator)에서 옮김. 팬 화면 뱃지(fanBadge)와 같은 갈래:
// 기다리는 단계 warn · 움직이는 단계 info · 문제·끝나지 않는 단계 danger. 단계 이름은 PROGRESS_STEP_LABEL 그대로
const PROGRESS_STEP_TONE: Record<ProgressStepKey, StatusTone> = {
  approval_waiting: "warn",
  to_office: "warn",
  inspecting: "warn",
  inspected: "info",
  shipped: "info",
  in_transit: "info",
  reply_waiting: "warn",
  not_received: "danger",
  late: "danger",
  returning: "danger",
  dispose_due: "danger",
};

/** 홈 「진행 중인 선물」 칸의 단계 넷 — 선물 현황 막대의 칠한 칸 수(1~4)대로 묶는다(받는 선물·보낸 선물 모두) */
const CREATOR_STAGE_LABEL = ["승인·수락", "도착 대기", "검수", "출고·배송"] as const;

/** 크리에이터 진행 중인 선물 — 선물 현황과 같은 읽기의 순서·단계 표시, 받은 선물 먼저(옛 크리에이터 홈과 같다). 줄은 모두 선물 현황으로 */
function creatorProgressList(progress: GiftProgress | null): HomeList {
  const all = { href: CREATOR_GIFT_PROGRESS_HREF, label: "선물 현황 모두 보기" };
  if (!progress) return { count: null, rows: [], all };
  const received = progress.received.map((row): HomeRow => {
    const key = receivedStepOf(row).key;
    return { id: row.orderNo, title: `${row.nickname}님이 보낸 선물`, description: row.itemKind, status: PROGRESS_STEP_LABEL[key], tone: PROGRESS_STEP_TONE[key], href: CREATOR_GIFT_PROGRESS_HREF };
  });
  const sent = progress.sent
    .flatMap((group) => group.rows)
    .map((row): HomeRow => {
      const key = sentStepOf(row).key;
      return { id: row.shareId, title: `${row.nickname}님께 보낸 선물`, description: row.orderNo, status: PROGRESS_STEP_LABEL[key], tone: PROGRESS_STEP_TONE[key], href: CREATOR_GIFT_PROGRESS_HREF };
    });
  const steps = [...progress.received.map(receivedStepOf), ...progress.sent.flatMap((group) => group.rows).map(sentStepOf)];
  const stages = CREATOR_STAGE_LABEL.map((label, i) => ({ label, count: steps.filter((st) => st.cells === i + 1).length }));
  return { count: countProgress(progress), rows: [...received, ...sent].slice(0, CREATOR_PROGRESS_ROWS), all, stages };
}

type MemberViewer = Viewer & { role: "fan" | "creator" };
type MineLook = { photoUrl: string | null; background: { wide: string; narrow: string } | null };
type MineHome = { nickname: string; stats: readonly MemberStat[]; todo: HomeList; progress: HomeList; actions: readonly unknown[] | null } & MineLook;

/**
 * 크리에이터 본인의 프로필 사진·배경 사진(홈 맨 위 사진 판 — 2026-12-10 재디자인 2안). 공개 페이지 머리와 같은 읽기(creator_by_id · 꾸밈 읽기)라 새 경로가 없다.
 * 배경은 PC 구역(2.8:1)과 휴대폰 구역(2:1)이 따로 있다(creator-link INV-E9). 꾸밈이라 못 읽으면 기본 모양으로 그린다.
 */
async function readCreatorOwnLook(supabase: SupabaseClient, storageBase: string, ownId: Promise<string | null>): Promise<MineLook> {
  const id = await ownId;
  if (!id) return { photoUrl: null, background: null };
  const [cards, looks] = await Promise.all([readCreatorCards(supabase, { signedIn: true, onlyId: id, followedIds: [] }), readCreatorLooks(supabase, [id])]);
  const card = cards[0];
  if (!card) return { photoUrl: null, background: null };
  const look = toCardLooks([card], looks, storageBase)[card.id];
  const wide = look?.backgroundUrl ?? null;
  return { photoUrl: look?.photoUrl ?? null, background: wide ? { wide, narrow: creatorBackgroundMobileUrl(wide) ?? wide } : null };
}

/**
 * 홈 역할별 구역(DECISIONS 2026-12-09) — 새 읽기 경로를 만들지 않고 옛 역할 홈(/home · /creator)과 옛 개인 카드가 부르던 읽기를 그대로 부른다.
 * 모두 그 사람의 세션으로 부르는 본인 읽기다(INV-L2 로 확인한 사람 — 남의 값은 읽기 함수 쪽 권한 규칙이 막는다).
 * 할 일 읽기 결과는 사이드바 숫자에도 같이 넘긴다(action-center INV-J2·J6 — 따로 세지 않는다).
 */
async function readMineHome(supabase: SupabaseClient, viewer: MemberViewer, storageBase: string, ownId: Promise<string | null>): Promise<MineHome> {
  if (viewer.role === "fan") {
    const [profile, actions, gifts, received] = await Promise.all([
      orNull(readFanProfile(supabase, viewer.userId), "팬 프로필"),
      readActionItemsOrNull(supabase),
      orNull(readMyGiftViews(supabase), "보낸 선물"),
      readReceivedRevgiftsOrNull(supabase),
    ]);
    const nickname = profile?.nickname || viewerOwnName(viewer);
    const card = fanMemberCard({ nickname, actions, gifts, receivedCount: received?.length ?? null });
    // 팬 배경 사진은 한 장(3:1)이라 PC·휴대폰 칸에 같은 사진 — 휴대폰 2:1 칸에서는 가운데가 보인다
    const bg = fanImageUrl(storageBase, profile?.bgPath ?? null);
    const look: MineLook = { photoUrl: fanImageUrl(storageBase, profile?.photoPath ?? null), background: bg ? { wide: bg, narrow: bg } : null };
    return { nickname, stats: card.stats, todo: fanTodoList(actions), progress: fanProgressList(gifts), actions, ...look };
  }
  const [settings, actions, progress, boxes, gifts, look] = await Promise.all([
    orNull(readMyCreatorSettings(supabase), "공개 이름"),
    readCreatorActionItemsOrNull(supabase),
    orNull(readMyGiftProgress(supabase), "선물 현황"),
    orNull(readMyReceivedBoxes(supabase), "받은 선물"),
    orNull(readMyGiftViews(supabase), "보낸 선물"),
    orNull(readCreatorOwnLook(supabase, storageBase, ownId), "프로필 사진"),
  ]);
  // 인사 이름 — 공개 이름, 없으면 본인 이름(채널을 만들기 전이면 로그인 아이디 — 본인만 보는 자리)
  const nickname = settings?.publicName || viewerOwnName(viewer);
  const card = creatorMemberCard({ nickname, actions, ongoingCount: progress ? countProgress(progress) : null, receivedCount: boxes ? boxes.length : null, sentGifts: gifts });
  return { nickname, stats: card.stats, todo: creatorTodoList(actions), progress: creatorProgressList(progress), actions, photoUrl: look?.photoUrl ?? null, background: look?.background ?? null };
}

/**
 * 크리에이터 구역 「팔로우」 탭의 카드(home.md 요소 4·6) — 옛 팬 홈(/home)과 같은 읽기다. 팔로우한 크리에이터는 찾기 노출을 꺼도 그 팬에게 보이므로(list_creators)
 * 찾기 목록이 아니라 팔로우 목록에서 고르고, 꾸밈도 보이는 카드만 ID 로 읽는다.
 */
async function readFollowRow(supabase: SupabaseClient, storageBase: string): Promise<{ cards: CreatorCard[]; looks: Record<string, CardLook> }> {
  const cards = (await readCreatorCards(supabase, { signedIn: true })).filter((c) => c.following).slice(0, SCROLL_ROW_MAX);
  if (cards.length === 0) return { cards, looks: {} };
  return { cards, looks: toCardLooks(cards, await readCreatorLooks(supabase, cards.map((c) => c.id)), storageBase) };
}

/** 공지 — 「팬꾹 소식」 칸이 왼쪽 큰 칸(고정한 공지 중 가장 최근)과 오른쪽 최근 줄을 고른다(widgets/home/model/notice-board) */
function latestNotices(rows: Awaited<ReturnType<typeof readNotices>>) {
  return rows.map(({ id, title, date, pinned }) => ({ id, title, date, pinned }));
}

function isMember(viewer: Viewer | null): viewer is MemberViewer {
  return viewer?.role === "fan" || viewer?.role === "creator";
}

// `/` 하나가 손님에게는 소개 첫 화면(design-rules 16절 — 내용 그대로), 로그인한 팬·크리에이터에게는 홈이다(DECISIONS 2026-12-09 로그인 뒤 화면 틀 — 옛 /home · /creator 를 합쳤다).
// 운영자는 운영 화면이 따로 있어 손님과 같은 소개 첫 화면을 본다.
// 손님: 바로가기 아래는 배너 넘김 칸(home.md 요소 3 — 개발용 그림 목록), 옆에 떠 있는 세로 배너(요소 9, 개발 서버만). 「신규 크리에이터」는 크리에이터 찾기와 같은 목록(my-account INV-A10)을 최근 순으로 최대 열둘.
// 로그인 뒤 홈: 역할별 구역 카드 → 운영자 광고 배너(banners INV-Y8 — 옛 역할 홈과 같은 읽기, 소개 그림이 첫 장이라 늘 있다) → 그 아래는 로그인 전 메인과 같은 화면
// (크리에이터(팔로우·신규 탭) → 초기 크리에이터 판 → 소개 띠 → 요금 → 팬꾹 소식 — 2026-12-09 사용자 「메인배너 아래 디자인은 다 통일시켜」).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const storageBase = readPublicStorageBase();
  if (isMember(viewer)) return <SignedInHome supabase={supabase} viewer={viewer} storageBase={storageBase} />;
  // 「신규 크리에이터」 카드의 팔로우 버튼(2026-12-08 사용자 「당연히 넣어야지」) — 로그인 전은 로그인으로 보내는 「팔로우」
  // 초기 크리에이터 판(home.md 요소 5) — 누구나 읽는 판 읽기(revgift-box INV-GB24)가 한도·찬 자리 수·ID 순서만 준다. 카드는 위의 찾기 목록에서 그 순서로 고른다.
  // 큰 배너 — 로그인 뒤 홈과 같은 공개 읽기·같은 넓은 넘김 칸(banners 스펙 「메인(로그인 전·후 같음)」, 2026-12-09 사용자 「로그인전, 팬, 크리에이터 모두 똑같은 배너」)
  // 「신규 크리에이터」 순서는 가입 순(2026-12-13) — 찾기 목록은 인증된 사람이 앞이라 가입 순서를 따로 같이 읽는다
  const [prices, creators, joinOrder, looks, noticeRows, board, banners] = await Promise.all([
    readPublicPrices(supabase),
    readCreatorCards(supabase, { signedIn: viewer !== null, forSearch: true }),
    readCreatorJoinOrder(supabase),
    readCreatorSearchLooks(supabase),
    readNotices(supabase),
    EARLY_BOARD_ON ? orNull(readEarlyBoard(supabase), "초기 크리에이터 판") : Promise.resolve(null),
    readPublicBannersOrNull(supabase, storageBase, "main"),
  ]);
  const newest = newestFirst(creators, SCROLL_ROW_MAX, joinOrder);
  const earlyCards = board ? earlyBoardCards(board.ids, creators) : [];
  return (
    <>
      <script type="application/ld+json">{HOME_JSON_LD}</script>
      <SiteHeader role="guest" current="/" />
      <LandingPage
        prices={prices}
        newest={newest}
        looks={toCardLooks(newest, looks, storageBase)}
        notices={latestNotices(noticeRows)}
        banner={mainBannerSlot(banners, "wide")}
        followMode={followModeOf(viewer)}
        canSend={giftSendOpenFor(viewer)}
        // 판의 「내 팬꾹 만들기」는 로그인 전에만(운영자는 가입하지 않는다)
        early={board ? { data: board, cards: earlyCards, looks: toCardLooks(earlyCards, looks, storageBase), join: viewer ? null : "/signup" } : null}
      />
      <SideFloatBanner slides={sideBannerSlides(process.env)} />
      <SiteFooter />
    </>
  );
}

/** 로그인한 팬·크리에이터의 홈 — 상단 바 + 사이드바 틀(사이드바 「홈」이 켜진다) */
async function SignedInHome({ supabase, viewer, storageBase }: { supabase: SupabaseClient; viewer: MemberViewer; storageBase: string }) {
  // 응답 시간(2026-12-12): 본문의 본인 크리에이터 ID 는 한 번만 묻고 사진 판·카드 버튼이 같이 쓴다(상단 바의 「내 팬꾹」 주소 읽기는 따로 묻는다).
  // 상단 바는 본문 할 일 읽기가 끝나기를 기다렸다 따로 묻지 않고 같이 묻는다 — 할 일 결과는 같은 것을 넘긴다(action-center INV-J2·J6)
  const ownIdRead = viewer.role === "creator" ? readOwnCreatorId(supabase) : Promise.resolve(null);
  const mineRead = readMineHome(supabase, viewer, storageBase, ownIdRead);
  const [mine, prices, creators, joinOrder, looks, noticeRows, banners, ownCreatorId, board, followed, earlyStatus, header] = await Promise.all([
    mineRead,
    readPublicPrices(supabase),
    readCreatorCards(supabase, { signedIn: true, forSearch: true }),
    readCreatorJoinOrder(supabase),
    readCreatorSearchLooks(supabase),
    readNotices(supabase),
    readPublicBannersOrNull(supabase, storageBase, "main"),
    ownIdRead,
    EARLY_BOARD_ON ? orNull(readEarlyBoard(supabase), "초기 크리에이터 판") : Promise.resolve(null),
    orNull(readFollowRow(supabase, storageBase), "팔로우한 크리에이터"),
    // 초기 크리에이터 본인 혜택 한 줄(revgift-box INV-GB25) — 크리에이터만 읽는다. 못 읽으면 줄 없이 그린다
    viewer.role === "creator" ? orNull(readMyEarlyStatus(supabase), "초기 크리에이터 상태") : Promise.resolve(null),
    readSiteHeader(supabase, viewer, "/", mineRead.then((m) => m.actions)),
  ]);
  const newest = newestFirst(creators, SCROLL_ROW_MAX, joinOrder);
  const earlyCards = board ? earlyBoardCards(board.ids, creators) : [];
  const canSend = giftSendOpenFor(viewer);
  const followMode = followModeOf(viewer);
  // 카드의 팔로우 버튼 — 자기 카드에는 없다(INV-L8). 팔로우 중이면 찾기와 같은 판정으로 「선물 보내기」
  const followAction = (c: CreatorCard) =>
    followMode === "hidden" || c.id === ownCreatorId ? null : (
      <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode={followMode} receiverVerified={c.verified} canSend={canSend} />
    );
  // 초기 크리에이터 판 카드는 오른쪽 위 팔로우 하나 — 「선물 보내기」 없음(design-rules 메인 세 구역 재디자인)
  const earlyFollowAction = (c: CreatorCard) =>
    followMode === "hidden" || c.id === ownCreatorId ? null : (
      <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode={followMode} receiverVerified={c.verified} canSend={false} />
    );
  return (
    <>
      <SiteHeader {...header} />
      <LandingPage
        top={<MemberHome role={viewer.role} nickname={mine.nickname} stats={mine.stats} todo={mine.todo} progress={mine.progress} photoUrl={mine.photoUrl} background={mine.background} early={earlyStatus ? earlyStatusParts(earlyStatus, new Date()) : null} />}
        prices={prices}
        newest={newest}
        looks={toCardLooks(newest, looks, storageBase)}
        notices={latestNotices(noticeRows)}
        banner={mainBannerSlot(banners, "wide")}
        follow={followed && followed.cards.length > 0 ? <CreatorCardRow id="follow-row" label="팔로우한 크리에이터" creators={followed.cards} looks={followed.looks} scroll main action={followAction} /> : null}
        action={followAction}
        earlyAction={earlyFollowAction}
        early={board ? { data: board, cards: earlyCards, looks: toCardLooks(earlyCards, looks, storageBase), join: null } : null}
      />
      <SiteFooter />
    </>
  );
}
