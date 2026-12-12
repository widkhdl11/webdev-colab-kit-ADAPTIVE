import { ACTION_CENTER_HREF } from "@/entities/action-item/model/action-items";
import { CREATOR_ACTION_CENTER_HREF } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import { CREATOR_TO_CREATOR_GIFT_OPEN } from "@/features/creator-follow/model/creator-gift-open";
import { CREATOR_ACCOUNT, SIGNED_IN_HOME, CREATOR_PROFILE_EDIT, CREATOR_SETTINGS, FAN_ACCOUNT_SETTINGS, FAN_PROFILE_EDIT } from "@/entities/session/model/home-path";

// 로그인 후 왼쪽 앱 사이드바 메뉴(design-rules 00절, 시안 docs/design/mockups/site/v18/home-fan.html·home-creator.html).
// 크리에이터 메뉴의 칸·하위 줄은 design-rules 11절(시안 docs/design/mockups/site/v19-sidebar/creator-a.html), 설정 칸은 12절(프로필 수정·계정 설정(옛 상세 설정) — 꾸미기는 2026-11-14 없앰 —
// 주소 관리는 계정 설정 안, 알림 설정은 아래 이름 메뉴. 시안 v21-addendum3/cre-*.html). 「지금 할 일」 숫자 뱃지는 0 이면 없다(INV-J2).
// 2026-12-12 팬 메뉴는 묶음 이름 대신 구분선, 설정 칸은 맨 아래 고정, 메뉴 아래 「팔로우한 크리에이터」 구역(시안 mockups/fan-sidebar-follow-20261212 A, 아래 AppMenu).
// 크리에이터 메뉴는 묶음 이름 넷(기본·받기·보내기·설정) 그대로 — 구성을 새로 짠 시안을 사용자가 고른 뒤에 바꾼다(2026-12-12 사용자 범위 변경).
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
 * 묶음 하나. label 이 있으면 묶음 머리 줄(크리에이터 메뉴), 없으면 머리 없이 앞 묶음과 구분선으로 나눈다(팬 메뉴 — 2026-12-12 시안 fan-sidebar-follow-20261212 A).
 * label 이 빈 글자면 머리 없이 칸만 그린다(크리에이터 「내 팬꾹」 단독 칸).
 */
export type AppMenuGroup = { label?: string; items: readonly AppMenuItem[] };

/**
 * 사이드바 메뉴 = 위 묶음들(사이에 구분선) + 그 아래 「팔로우한 크리에이터」 구역(구역은 메뉴가 아니라 ui/follow-zone.tsx) + 맨 아래 고정 설정 칸(foot).
 * 2026-12-12 카드 fankkuk-20261212-3-d1 고를 것 1(사용자 「시안 A 그림대로」): 묶음 이름(기본·보내기·받기·설정)을 구분선으로, 설정 칸은 맨 아래 고정,
 * 메뉴의 「팔로우한 크리에이터」 줄은 구역 제목(→ /me/following)이 맡는다. 그 밖의 칸·순서는 그대로(design-rules 00절, DECISIONS 2026-12-09 로그인 뒤 화면 틀).
 */
export type AppMenu = {
  groups: readonly AppMenuGroup[];
  foot: readonly AppMenuItem[];
};

/** 팔로우 목록 화면 — 사이드바에서는 구역 제목이 이 주소로 간다 */
export const FOLLOWING_HREF = "/me/following";

/**
 * 팬 메뉴 — 홈 · 지금 할 일(숫자 뱃지, 처리할 일 읽기 결과의 줄 수, INV-J2) · 선물 보내기 · 보낸 선물 · 받은 선물, 맨 아래 프로필 수정 · 계정 설정.
 * 칸 순서는 12-10 카드 fankkuk-20261210-1-d1 「묶음 넷 + 설정 올림」 그대로이고 묶음 이름만 없다(2026-12-12). 설정 두 칸은 그때 아래 이름 메뉴에서 올라왔다(이름 메뉴는 로그아웃만).
 * 2026-12-09(DECISIONS 로그인 뒤 화면 틀): 「크리에이터 찾기」는 상단 바 검색칸이 맡아 뺐고, 「문의」는 상단 바 「고객센터」와 같은 화면이라 뺐다.
 * 「물품 보관소」는 그 화면(design-rules 20절)을 만들 때 받은 선물 다음에 들어간다.
 */
export const FAN_APP_MENU: AppMenu = {
  groups: [
    {
      items: [
        { href: SIGNED_IN_HOME, label: "홈", icon: "house" },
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

/** 크리에이터 메뉴 — 묶음 넷(기본 / 받기 / 보내기 / 설정) 그대로(2026-12-12 사용자: 크리에이터 사이드바 구성은 시안을 고른 뒤에 바꾼다). */
export const CREATOR_APP_MENU: AppMenu = {
  groups: [
    {
      label: "기본",
      items: [
        { href: SIGNED_IN_HOME, label: "홈", icon: "house" },
        // 홈 → 선물 현황 → 지금 할 일(design-rules 13절 — 「크리에이터 찾기」는 2026-12-09 상단 바 검색칸으로). 선물 현황은 읽기 전용 목록이라 숫자가 없다.
        // 지금 할 일 숫자는 크리에이터 처리할 일 읽기의 줄 수(action-center INV-J6). 이름은 2026-10-21 팬 쪽과 같게 「지금 할 일」(카드 d104 ⑤)
        { href: CREATOR_GIFT_PROGRESS_HREF, label: "선물 현황", icon: "truck" },
        {
          href: CREATOR_ACTION_CENTER_HREF,
          label: "지금 할 일",
          icon: "clipboard-list",
          badge: "actions",
        },
      ],
    },
    {
      label: "받기",
      items: [
        {
          href: "/creator/requests#done",
          label: "승인 내역",
          icon: "list-checks",
        },
        { href: CREATOR_BOXES_HREF, label: "받은 선물", icon: "package" },
        { href: "/creator/log", label: "열람 기록", icon: "eye" },
      ],
    },
    {
      label: "보내기",
      items: [
        // 팬에게 보내기는 선물함 흐름 하나뿐이다 — 하위 줄 「몇 명에게 / 합포장」을 없애고 한 줄로(revgift-box INV-GB22, UX 명세 확정 1).
        // 내 선물함 목록이 입구이고, 1페이지(설명 → 만들기)에서도 이 칸이 켜진다
        {
          href: CREATOR_GIFT_BOXES_HREF,
          label: "팬에게 보내기",
          icon: "package-plus",
          also: ["/creator/revgift-boxes/new"],
        },
        // 크리에이터끼리 선물은 지금 닫아 둔다(2026-11-11 사용자) — 다시 열면 이 줄이 돌아온다
        ...(CREATOR_TO_CREATOR_GIFT_OPEN
          ? [
              {
                href: "/gifts/new",
                label: "다른 크리에이터에게 선물",
                icon: "gift",
              } as const,
            ]
          : []),
        // 크리에이터끼리 선물은 둘 중 한쪽이 팔로우해야 보낸다(creators_follow_either_way) — 팔로우 목록은 팬과 같은 화면(2026-10-22 사용자)
        { href: "/me/following", label: "팔로우한 크리에이터", icon: "heart" },
        {
          href: CREATOR_SENT_HREFS.fans,
          label: "보낸 내역",
          icon: "history",
          also: [CREATOR_SENT_HREFS.creators],
        },
      ],
    },
    {
      // 2026-12-03 사용자: 묶음 이름 「내 팬꾹」 → 「설정」(「내 팬꾹」은 공개 페이지 이름 — 용어집 7절). 「내 팬꾹」 칸은 같은 날 묶음 밖 단독 칸으로(creatorAppMenu)
      label: "설정",
      items: [
        // 「꾸미기」 메뉴는 2026-11-14 없앰 — 2026-12-03 부터 프로필 수정의 「꾸미기」 탭(배경 사진·팬덤·태그 등, 옛 주소 /creator/customize 도 그리로 — 링크 미리보기 이미지 고르기는 2026-12-06 없앰)·「채널」 탭(공지 이미지)
        {
          href: CREATOR_PROFILE_EDIT,
          label: "내 팬꾹 설정",
          icon: "user-round",
        }, // 2026-12-06 「프로필 수정」 → 「채널 설정」 → 같은 날 다시 「내 팬꾹 설정」(주소 그대로, 「채널」은 바깥 방송 채널만)
        // 옛 「상세 설정」 — 2026-11-13 「계정 설정」으로 이름을 바꿈(주소 그대로, 보안·회원 탈퇴가 여기로 옴)
        { href: CREATOR_SETTINGS, label: "계정 설정", icon: "settings" },
      ],
    },
  ],
  // 크리에이터는 설정 묶음이 위 묶음 안에 그대로 있다(맨 아래 고정 칸은 팬만 — 크리에이터 구성은 시안 고른 뒤)
  foot: [],
};

/**
 * 크리에이터 메뉴 + 「내 팬꾹」 칸(옛 「내 페이지」, DECISIONS 2026-11-17 카드 d6 「메뉴에 한 칸」) — 공개로 열리는 본인 페이지가 있으면 맨 위에 묶음 머리 없는 단독 칸.
 * 2026-12-03 설정 묶음 맨 앞에서 뺐다(UX 명세 creator-profile 「2026-12-03 바뀌는 것」, 카드 fankkuk-20261203-1-d1) — 공개 페이지는 설정이 아니다.
 * 없으면(공개 페이지 없음·읽기 실패) 칸이 없고 메뉴는 CREATOR_APP_MENU 그대로다.
 */
export function creatorAppMenu(myPageHref: string | null): AppMenu {
  if (!myPageHref) return CREATOR_APP_MENU;
  return {
    groups: [
      {
        label: "",
        items: [{ href: myPageHref, label: "내 팬꾹", icon: "circle-user-round" }],
      },
      ...CREATOR_APP_MENU.groups,
    ],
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
 * 팔로우 목록 화면(FOLLOWING_HREF)은 메뉴 칸이 없어 null — 그때는 구역 제목이 현재 표시를 받는다.
 */
export function currentMenuItem(menu: AppMenu, current: string | undefined): AppMenuItem | null {
  if (!current) return null;
  for (const it of [...menu.groups.flatMap((g) => g.items), ...menu.foot]) {
    if (it.href === current || it.also?.includes(current)) return it;
  }
  return null;
}
