import { INQUIRY_PAGE_PATH } from "@/shared/config/inquiry-page";
import { ACTION_CENTER_HREF } from "@/entities/action-item/model/action-items";
import { CREATOR_ACTION_CENTER_HREF } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import { CREATOR_TO_CREATOR_GIFT_OPEN } from "@/features/creator-follow/model/creator-gift-open";
import { CREATOR_ACCOUNT, SIGNED_IN_HOME, CREATOR_PROFILE_EDIT, CREATOR_SETTINGS, FAN_ACCOUNT_SETTINGS, FAN_PROFILE_EDIT } from "@/entities/session/model/home-path";

// 로그인 후 왼쪽 앱 사이드바 메뉴(design-rules 00절, 시안 docs/design/mockups/site/v18/home-fan.html·home-creator.html).
// 크리에이터 메뉴는 2026-12-12 부터 시안 CA-3(design-rules 00절 크리에이터 줄 — 11절의 묶음 넷을 대신한다), 설정 칸은 12절(프로필 수정·계정 설정(옛 상세 설정) — 꾸미기는 2026-11-14 없앰 —
// 주소 관리는 계정 설정 안, 알림 설정은 아래 이름 메뉴. 시안 v21-addendum3/cre-*.html). 「지금 할 일」 숫자 뱃지는 0 이면 없다(INV-J2).
// 2026-12-12 팬 메뉴는 묶음 이름 대신 구분선, 설정 칸은 맨 아래 고정, 메뉴 아래 「팔로우한 크리에이터」 구역(시안 mockups/fan-sidebar-follow-20261212 A, 아래 AppMenu).
// 크리에이터 메뉴는 시안 CA-3(2026-12-12 사용자 선택) — 큰 메뉴 / 팔로우한 크리에이터 한 줄 / 소분류 「선물 기록」 / 맨 아래 설정(아래 CREATOR_APP_MENU).
// 아이콘 이름은 lucide 선 아이콘 이름 — 그림은 ui/app-icons.tsx 에 있다.

export type AppIcon =
  | "house"
  | "search"
  | "gift"
  | "heart"
  | "package"
  | "mail"
  | "message-circle"
  | "inbox"
  | "list-checks"
  | "eye"
  | "map-pin"
  | "settings"
  | "package-plus"
  | "history"
  | "palette"
  | "user-round"
  | "clipboard-list"
  | "truck"
  | "circle-user-round";

/** 부모 칸 아래 들여 쓴 하위 줄. soon 은 아직 없는 기능 — 링크 없이 「준비 중」 태그만(design-rules 11절) */
export type AppMenuSub = { label: string; href: string } | { label: string; soon: true };

/**
 * badge: 이 칸 옆에 숫자를 붙일 자리. 숫자는 헤더가 넘긴다(actions = 처리할 일 읽기 결과의 줄 수 — 칸 이름 「지금 할 일」, action-center INV-J2).
 * also: 이 칸이 현재 칸으로 켜지는 다른 주소(한 칸이 탭으로 이은 두 화면을 맡을 때 — 「보낸 내역」).
 * sub: 늘 펼쳐 두는 하위 줄.
 */
export type AppMenuItem = {
  href: string;
  label: string;
  icon: AppIcon;
  badge?: AppBadge;
  also?: readonly string[];
  sub?: readonly AppMenuSub[];
};
export type AppBadge = "actions";

/**
 * 숫자 뱃지의 뜻 — 낭독기용(숫자 자체는 aria-hidden). 링크 이름은 「칸 이름, 이 말」로 읽힌다.
 * 지금 할 일은 칸 이름이 이미 뜻이라 수만 붙인다(시안 뱃지 aria-label="3건") — 「지금 할 일 지금 할 일 3건」이 되지 않게.
 */
export const BADGE_SPEECH: Readonly<Record<AppBadge, (n: number) => string>> = {
  actions: (n) => `${n}건`,
};

/**
 * 묶음 하나. 두 번째 묶음부터는 앞 묶음과 구분선으로 나눈다(2026-12-12 시안 A·CA-3).
 * label: 구분선 아래 작은 회색 제목(소분류 — 크리에이터 「선물 기록」). 없으면 제목 없이 칸만.
 * big: 매일 쓰는 큰 메뉴 — 진한 글자·굵게(크리에이터 CA-3 첫 묶음). 없으면 지금 사이드바 글자 그대로.
 */
export type AppMenuGroup = { label?: string; big?: boolean; items: readonly AppMenuItem[] };

/**
 * 사이드바 메뉴 = 위 묶음들(사이에 구분선) + 그 아래 「팔로우한 크리에이터」 구역(구역은 메뉴가 아니라 ui/follow-zone.tsx) + 맨 아래 고정 설정 칸(foot).
 * 2026-12-12 카드 fankkuk-20261212-3-d1 고를 것 1(사용자 「시안 A 그림대로」): 묶음 이름(기본·보내기·받기·설정)을 구분선으로, 설정 칸은 맨 아래 고정,
 * 메뉴의 「팔로우한 크리에이터」 줄은 구역 제목(→ /me/following)이 맡는다. 그 밖의 칸·순서는 그대로(design-rules 00절, DECISIONS 2026-12-09 로그인 뒤 화면 틀).
 */
export type AppMenu = {
  groups: readonly AppMenuGroup[];
  foot: readonly AppMenuItem[];
};

/**
 * 「크리에이터 찾기」 칸 — 두 사이드바 모두 큰 메뉴 「홈」 바로 아래(2026-12-12 사용자 「두 사이드바에 모두 크리에이터 찾기도 만들어줘. 홈 아래에」).
 * 이름·주소는 로그인 전 상단 바(SITE_NAV)와 같고, 그림은 상단 바 검색과 같은 돋보기. 크리에이터 상세 화면도 머리에 /creators 를 넘겨 이 칸이 켜진다.
 */
const FIND_CREATORS: AppMenuItem = { href: "/creators", label: "크리에이터 찾기", icon: "search" };
/** 맨 아래 칸 「계정 설정」 바로 아래(팬·크리에이터 같음) — 1:1 문의 화면(2026-12-13 req-fankkuk-20261213-1, UX 명세 support-inquiry) */
const INQUIRY_ITEM: AppMenuItem = { href: INQUIRY_PAGE_PATH, label: "문의", icon: "message-circle" };

/** 팔로우 목록 화면 — 사이드바에서는 구역 제목이 이 주소로 간다 */
export const FOLLOWING_HREF = "/me/following";

/**
 * 팬 메뉴 — 홈 · 지금 할 일(숫자 뱃지, 처리할 일 읽기 결과의 줄 수, INV-J2) · 선물 보내기 · 보낸 선물 · 받은 선물, 맨 아래 프로필 수정 · 계정 설정.
 * 칸 순서는 12-10 카드 fankkuk-20261210-1-d1 「묶음 넷 + 설정 올림」 그대로이고 묶음 이름만 없다(2026-12-12). 설정 두 칸은 그때 아래 이름 메뉴에서 올라왔다(이름 메뉴는 로그아웃만).
 * 2026-12-09(DECISIONS 로그인 뒤 화면 틀): 「크리에이터 찾기」는 상단 바 검색칸이 맡아 뺐다가 2026-12-12 사용자 요청으로 홈 바로 아래에 돌아왔다(검색칸은 그대로). 「문의」는 상단 바 「고객센터」와 같은 화면이라 뺐다.
 * 「물품 보관소」는 그 화면(design-rules 20절)을 만들 때 받은 선물 다음에 들어간다.
 */
export const FAN_APP_MENU: AppMenu = {
  groups: [
    {
      items: [
        { href: SIGNED_IN_HOME, label: "홈", icon: "house" },
        FIND_CREATORS,
        {
          href: ACTION_CENTER_HREF,
          label: "지금 할 일",
          icon: "clipboard-list",
          badge: "actions",
        },
        { href: "/gifts/new", label: "선물 보내기", icon: "gift" },
        { href: "/gifts", label: "보낸 선물", icon: "package" },
        { href: "/me/revgifts", label: "받은 선물", icon: "mail" },
      ],
    },
  ],
  foot: [
    { href: FAN_PROFILE_EDIT, label: "프로필 수정", icon: "user-round" },
    { href: FAN_ACCOUNT_SETTINGS, label: "계정 설정", icon: "settings" },
    INQUIRY_ITEM,
  ],
};

// 「받은 선물」은 시안대로 승인 화면과 나뉜 화면이다(creator-boxes.html → /creator/boxes).
export const CREATOR_BOXES_HREF = "/creator/boxes";

/** 「팬에게 보내기」 — 내 선물함 목록(revgift-box INV-GB22) */
export const CREATOR_GIFT_BOXES_HREF = "/creator/revgift-boxes";

/** 「보낸 내역」 한 칸이 맡는 두 화면 — 팬에게 보낸 역조공과 크리에이터에게 보낸 선물(탭으로 잇는다) */
export const CREATOR_SENT_HREFS = {
  fans: "/creator/revgifts",
  creators: "/gifts",
} as const;

/**
 * 크리에이터 메뉴 — 시안 CA-3(2026-12-12 사용자 선택, mockups/fan-sidebar-follow-20261212 index.html?v=ca3, notes.md 「CA-3」).
 * 나누는 기준은 사람과 기록: 매일 쓰는 큰 메뉴(진한 글자·굵게) / 사람 — 「팔로우한 크리에이터」 한 줄 / 지난 기록 — 소분류 「선물 기록」 / 맨 아래 고정 설정.
 * 묶음 이름 넷(기본·받기·보내기·설정)은 없앴다. 칸 이름·주소는 그대로이고 자리만 옮겼다(열네 항목 누락 0 — notes.md 표).
 * 큰 메뉴와 「팔로우한 크리에이터」 사이(구분선 바로 아래)는 「나를 팔로우한 팬」 구역(ui/fan-zone.tsx — 2026-12-12 카드 d3).
 */
export const CREATOR_APP_MENU: AppMenu = {
  groups: [
    {
      big: true,
      items: [
        { href: SIGNED_IN_HOME, label: "홈", icon: "house" },
        FIND_CREATORS,
        // 선물 현황은 읽기 전용 목록이라 숫자가 없다. 지금 할 일 숫자는 크리에이터 처리할 일 읽기의 줄 수(action-center INV-J6)
        { href: CREATOR_GIFT_PROGRESS_HREF, label: "선물 현황", icon: "truck" },
        {
          href: CREATOR_ACTION_CENTER_HREF,
          label: "지금 할 일",
          icon: "clipboard-list",
          badge: "actions",
        },
        { href: CREATOR_BOXES_HREF, label: "받은 선물", icon: "package" },
        // 팬에게 보내기는 선물함 흐름 하나뿐이다 — 내 선물함 목록이 입구이고, 1페이지(설명 → 만들기)에서도 이 칸이 켜진다(revgift-box INV-GB22)
        {
          href: CREATOR_GIFT_BOXES_HREF,
          label: "팬에게 보내기",
          icon: "package-plus",
          also: ["/creator/revgift-boxes/new"],
        },
        // 크리에이터끼리 선물은 지금 닫아 둔다(2026-11-11 사용자) — 다시 열면 팬에게 보내기 바로 아래에 이 줄이 돌아온다
        ...(CREATOR_TO_CREATOR_GIFT_OPEN
          ? [
              {
                href: "/gifts/new",
                label: "다른 크리에이터에게 선물",
                icon: "gift",
              } as const,
            ]
          : []),
      ],
    },
    {
      // (이 묶음 앞에 「나를 팔로우한 팬」 구역이 있다 — app-sidebar.tsx)
      // 크리에이터끼리 선물은 둘 중 한쪽이 팔로우해야 보낸다(creators_follow_either_way) — 팔로우 목록은 팬과 같은 화면(2026-10-22 사용자)
      items: [{ href: FOLLOWING_HREF, label: "팔로우한 크리에이터", icon: "heart" }],
    },
    {
      // 소분류 — 팬 구역 제목과 같은 작은 회색 제목, 줄이 셋뿐이라 접지 않는다. 순서: 받은 쪽 → 보낸 쪽 → 가장 드물게 보는 것(notes.md CA-1)
      label: "선물 기록",
      items: [
        // 「#」 붙은 주소라 현재 칸으로 켜지지 않는다(currentMenuItem — 그 화면에서는 「지금 할 일」이 아니라 아무 칸도 켜지지 않는 규칙 그대로)
        { href: "/creator/requests#done", label: "승인 내역", icon: "list-checks" },
        {
          href: CREATOR_SENT_HREFS.fans,
          label: "보낸 내역",
          icon: "history",
          also: [CREATOR_SENT_HREFS.creators],
        },
        { href: "/creator/log", label: "열람 기록", icon: "eye" },
      ],
    },
  ],
  // 맨 아래 고정(팬과 같은 자리). 「꾸미기」는 내 팬꾹 설정의 탭, 알림 설정은 아래 이름 메뉴(ACCOUNT_MENU)
  foot: [
    // 2026-12-06 「프로필 수정」 → 「내 팬꾹 설정」(주소 그대로)
    { href: CREATOR_PROFILE_EDIT, label: "내 팬꾹 설정", icon: "user-round" },
    // 옛 「상세 설정」 — 2026-11-13 「계정 설정」으로 이름을 바꿈(주소 그대로)
    { href: CREATOR_SETTINGS, label: "계정 설정", icon: "settings" },
    INQUIRY_ITEM,
  ],
};

/**
 * 크리에이터 메뉴 + 「내 팬꾹」 칸(옛 「내 페이지」, DECISIONS 2026-11-17 카드 d6 「메뉴에 한 칸」) — 공개로 열리는 본인 페이지가 있으면 큰 메뉴 맨 위 칸(CA-3).
 * 없으면(공개 페이지 없음·읽기 실패) 칸이 없고 메뉴는 CREATOR_APP_MENU 그대로다.
 */
export function creatorAppMenu(myPageHref: string | null): AppMenu {
  if (!myPageHref) return CREATOR_APP_MENU;
  const [first, ...rest] = CREATOR_APP_MENU.groups;
  return {
    groups: [{ ...first!, items: [{ href: myPageHref, label: "내 팬꾹", icon: "circle-user-round" }, ...first!.items] }, ...rest],
    foot: CREATOR_APP_MENU.foot,
  };
}

/**
 * 아래 이름 메뉴 — 팬은 「계정 설정」 /me, 크리에이터는 「알림 설정」(옛 크리에이터 계정 설정 화면, 2026-11-13 알림만 남음. 처음엔 본인 확인·알림·계정 보안, 시안 v21-addendum3/cre-account-settings.html, 2026-10-16).
 */
export const ACCOUNT_HREF = {
  fan: FAN_ACCOUNT_SETTINGS,
  creator: CREATOR_ACCOUNT,
} as const;

/** 팬 프로필 수정 화면(my-account INV-A12, design-rules 12절) — 2026-12-10 부터 사이드바 칸(옛: 이름 메뉴, 2026-12-12 부터 맨 아래 고정). 홈 프로필 구간에서도 간다. */
export const FAN_PROFILE_EDIT_HREF = FAN_PROFILE_EDIT;

/** 아래 이름 메뉴의 링크(로그아웃 위). 팬은 없다 — 「프로필 수정」·「계정 설정」은 2026-12-10 사이드바로 올라갔다(카드 fankkuk-20261210-1-d1, 2026-12-12 부터 사이드바 맨 아래). 크리에이터는 「알림 설정」 하나(2026-11-13 재분류 — 옛 계정 설정 화면, 주소 그대로. 보안·회원 탈퇴는 「계정 설정」, 본인 채널 인증은 프로필 수정 채널 탭으로). */
export const ACCOUNT_MENU: Record<"fan" | "creator", readonly { label: string; href: string }[]> = {
  fan: [],
  creator: [{ label: "알림 설정", href: ACCOUNT_HREF.creator }],
};

/**
 * 지금 화면에 해당하는 메뉴 칸 하나 — 주소(또는 also 의 주소)가 current 와 글자 그대로 같은 첫 칸(위 묶음 → 맨 아래 칸 순서). 하위 줄은 고르지 않는다(부모가 켜진다).
 * 「#」 붙은 칸(승인 내역 = /creator/requests#done)은 current 와 같을 수 없어 고르지 않는다 — 한 화면에서 두 칸이 동시에 켜지지 않게.
 * 팔로우 목록 화면(FOLLOWING_HREF)은 팬 메뉴에는 칸이 없어 null — 팬은 구역 제목이 현재 표시를 받는다. 크리에이터 메뉴에는 「팔로우한 크리에이터」 칸이 있어 그 칸이 켜진다.
 */
export function currentMenuItem(menu: AppMenu, current: string | undefined): AppMenuItem | null {
  if (!current) return null;
  for (const it of [...menu.groups.flatMap((g) => g.items), ...menu.foot]) {
    if (it.href === current || it.also?.includes(current)) return it;
  }
  return null;
}
