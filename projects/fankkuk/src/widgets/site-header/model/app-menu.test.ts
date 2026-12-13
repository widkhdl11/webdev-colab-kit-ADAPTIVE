import { CREATOR_TO_CREATOR_GIFT_OPEN } from "@/features/creator-follow/model/creator-gift-open";
import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_MENU, BADGE_SPEECH, CREATOR_APP_MENU, creatorAppMenu, CREATOR_SENT_HREFS, currentMenuItem, FAN_APP_MENU, FAN_PROFILE_EDIT_HREF, FOLLOWING_HREF, type AppMenu } from "./app-menu";

// 크리에이터 앱 메뉴 구성 (디자인 기준 11절, 시안 docs/design/mockups/site/v19-sidebar/creator-a.html).
// 2026-12-12 팬 메뉴는 묶음 이름 대신 구분선, 설정 칸은 맨 아래 고정, 「팔로우한 크리에이터」 줄은 메뉴 아래 구역 제목(시안 fan-sidebar-follow-20261212 A, 카드 fankkuk-20261212-3-d1).
// 크리에이터 메뉴는 시안 CA-3(2026-12-12 사용자 선택) — 큰 메뉴 / 팔로우한 크리에이터 한 줄 / 소분류 「선물 기록」 / 맨 아래 설정.

const groupLabels = (menu: AppMenu) => menu.groups.map((g) => g.items.map((i) => i.label));
const allItems = (menu: AppMenu) => [...menu.groups.flatMap((g) => g.items), ...menu.foot];
const findItem = (menu: AppMenu, label: string) => allItems(menu).find((i) => i.label === label)!;

describe("크리에이터 메뉴 — 시안 CA-3 (2026-12-12 사용자 선택)", () => {
  it("큰 메뉴 → 팔로우한 크리에이터 한 줄 → 소분류 「선물 기록」 → 맨 아래 내 팬꾹 설정 · 계정 설정 — 묶음 이름 넷(기본·받기·보내기·설정)은 없다", () => {
    // 「다른 크리에이터에게 선물」은 크리에이터끼리 선물이 열려 있을 때만, 팬에게 보내기 바로 아래(2026-11-11 사용자가 닫음 — creator-gift-open)
    expect(groupLabels(CREATOR_APP_MENU)).toEqual([
      CREATOR_TO_CREATOR_GIFT_OPEN
        ? ["홈", "크리에이터 찾기", "선물 현황", "지금 할 일", "받은 선물", "팬에게 보내기", "다른 크리에이터에게 선물"]
        : ["홈", "크리에이터 찾기", "선물 현황", "지금 할 일", "받은 선물", "팬에게 보내기"],
      ["팔로우한 크리에이터"],
      ["승인 내역", "보낸 내역", "열람 기록"],
    ]);
    expect(CREATOR_APP_MENU.groups.map((g) => [g.label ?? null, g.big ?? false])).toEqual([
      [null, true],
      [null, false],
      ["선물 기록", false],
    ]);
    expect(CREATOR_APP_MENU.groups.some((g) => ["기본", "받기", "보내기", "설정"].includes(g.label ?? ""))).toBe(false);
    // 홈은 팬·크리에이터 같은 `/`(DECISIONS 2026-12-09)
    expect(CREATOR_APP_MENU.groups[0]!.items[0]!.href).toBe("/");
    expect(CREATOR_APP_MENU.groups[1]!.items[0]!.href).toBe(FOLLOWING_HREF);
  });

  it("(실패경로) 지금 메뉴 항목이 하나도 빠지지 않는다 — 칸 이름·주소는 그대로이고 자리만 옮겼다(notes.md 「CA-3」 누락 0 표)", () => {
    const pairs = allItems(CREATOR_APP_MENU).map((i) => [i.label, i.href]);
    expect(pairs).toEqual(
      expect.arrayContaining([
        ["홈", "/"],
        ["크리에이터 찾기", "/creators"],
        ["선물 현황", "/creator/progress"],
        ["지금 할 일", "/creator/actions"],
        ["승인 내역", "/creator/requests#done"],
        ["받은 선물", "/creator/boxes"],
        ["열람 기록", "/creator/log"],
        ["팬에게 보내기", "/creator/revgift-boxes"],
        ["팔로우한 크리에이터", FOLLOWING_HREF],
        ["보낸 내역", CREATOR_SENT_HREFS.fans],
        ["내 팬꾹 설정", "/creator/profile"],
        ["계정 설정", "/creator/settings"],
        ["문의", "/support/inquiry"],
      ]),
    );
    expect(pairs).toHaveLength(CREATOR_TO_CREATOR_GIFT_OPEN ? 14 : 13);
  });

  it("「다른 크리에이터에게 선물」을 켜면(플래그를 주입) 큰 메뉴 8번째 — 팬에게 보내기 바로 아래, 다른 칸 순서는 그대로", async () => {
    vi.resetModules();
    vi.doMock("@/features/creator-follow/model/creator-gift-open", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@/features/creator-follow/model/creator-gift-open")>()),
      CREATOR_TO_CREATOR_GIFT_OPEN: true,
    }));
    try {
      const on = await import("./app-menu");
      expect(groupLabels(on.CREATOR_APP_MENU)).toEqual([
        ["홈", "크리에이터 찾기", "선물 현황", "지금 할 일", "받은 선물", "팬에게 보내기", "다른 크리에이터에게 선물"],
        ["팔로우한 크리에이터"],
        ["승인 내역", "보낸 내역", "열람 기록"],
      ]);
      expect(on.CREATOR_APP_MENU.groups[0]!.items[6]!.href).toBe("/gifts/new");
      // 내 팬꾹이 있으면 맨 위에 붙어 8번째가 된다
      expect(on.creatorAppMenu("/haru").groups[0]!.items.map((i) => i.label).indexOf("다른 크리에이터에게 선물")).toBe(7);
    } finally {
      vi.doUnmock("@/features/creator-follow/model/creator-gift-open");
      vi.resetModules();
    }
  });

  it("(실패경로) 플래그가 꺼져 있으면(지금 값) 그 칸은 메뉴 어디에도 없다", () => {
    expect(CREATOR_TO_CREATOR_GIFT_OPEN).toBe(false);
    expect(allItems(CREATOR_APP_MENU).some((i) => i.href === "/gifts/new")).toBe(false);
  });

  it("맨 아래 고정 칸 (design-rules 12절): 내 팬꾹 설정 · 계정 설정 — 꾸미기는 2026-11-14 없앰, 주소 관리 줄은 없고 받는 주소는 계정 설정 안, 알림 설정은 이름 메뉴", () => {
    expect(CREATOR_APP_MENU.foot.map((i) => [i.label, i.href, i.icon])).toEqual([
      ["내 팬꾹 설정", "/creator/profile", "user-round"],
      ["계정 설정", "/creator/settings", "settings"],
      ["문의", "/support/inquiry", "message-circle"],
    ]);
    const all = allItems(CREATOR_APP_MENU);
    expect(all.some((i) => i.label === "주소 관리" || i.href.includes("#address"))).toBe(false);
    expect(all.some((i) => i.label === "알림 설정")).toBe(false);
  });

  it("승인 내역(#done)은 「#」 붙은 주소라 그 화면(/creator/requests — 주소에 # 이 없다)에서 켜지지 않는다 — 한 화면에서 두 칸이 켜지지 않게(규칙 그대로)", () => {
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/requests")).toBeNull();
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/log")?.label).toBe("열람 기록");
  });

  it("선물 현황 칸은 /creator/progress 로 가고 트럭 아이콘, 숫자 뱃지는 없다(design-rules 13절 — 읽기 전용 목록)", () => {
    const it2 = findItem(CREATOR_APP_MENU, "선물 현황");
    expect([it2.href, it2.icon, it2.badge]).toEqual(["/creator/progress", "truck", undefined]);
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/progress")?.label).toBe("선물 현황");
  });

  it("INV-J6: 지금 할 일 칸(2026-10-21 이름 — 팬 쪽과 같게)은 크리에이터 처리할 일 화면으로 가고 숫자는 그 뱃지 하나 — 승인 요청만 따로 세는 뱃지가 없다", () => {
    const all = allItems(CREATOR_APP_MENU);
    expect(all.filter((i) => i.badge).map((i) => [i.label, i.href, i.badge])).toEqual([["지금 할 일", "/creator/actions", "actions"]]);
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/actions")?.label).toBe("지금 할 일");
    // 크리에이터도 다른 크리에이터를 팔로우한다(follow-mode — 운영자·자기 자신만 숨김). 팔로우 목록은 팬과 같은 화면
    expect(currentMenuItem(CREATOR_APP_MENU, FOLLOWING_HREF)?.label).toBe("팔로우한 크리에이터");
  });

  it("프로필 수정·계정 설정 화면에서 그 칸이 켜진다", () => {
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/profile")?.label).toBe("내 팬꾹 설정");
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/settings")?.label).toBe("계정 설정");
  });

  it("꾸미기 칸은 없다(2026-11-14 — 두 구역은 프로필 수정 채널 탭으로)", () => {
    const all = allItems(CREATOR_APP_MENU);
    expect(all.filter((i) => i.label === "꾸미기" || i.href === "/creator/customize")).toEqual([]);
  });
});

describe("크리에이터 메뉴 — 팬에게 보내기는 한 줄 (revgift-box INV-GB22)", () => {
  const parent = findItem(CREATOR_APP_MENU, "팬에게 보내기");

  it("INV-GB22: 선물함 목록으로 가는 한 줄 — 하위 줄 「몇 명에게 / 합포장」이 없다", () => {
    expect(parent.href).toBe("/creator/revgift-boxes");
    expect(parent.sub).toBeUndefined();
    expect(allItems(CREATOR_APP_MENU).filter((i) => i.sub)).toEqual([]);
  });

  it("INV-GB22 (실패경로): 메뉴 어디에도 옛 보내기 화면(/creator/revgifts/new)으로 가는 링크가 없다", () => {
    const hrefs = allItems(CREATOR_APP_MENU).flatMap((i) => [i.href, ...(i.also ?? [])]);
    expect(hrefs.filter((h) => h.startsWith("/creator/revgifts/new"))).toEqual([]);
  });
});

describe("현재 칸 — 보낸 내역은 두 화면에서 켜진다", () => {
  it("팬에게 보낸 역조공 화면과 크리에이터에게 보낸 선물 화면 모두 「보낸 내역」", () => {
    expect(currentMenuItem(CREATOR_APP_MENU, CREATOR_SENT_HREFS.fans)?.label).toBe("보낸 내역");
    expect(currentMenuItem(CREATOR_APP_MENU, CREATOR_SENT_HREFS.creators)?.label).toBe("보낸 내역");
  });

  it("선물함 목록·1페이지(설명 → 만들기)는 「팬에게 보내기」", () => {
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/revgift-boxes")?.label).toBe("팬에게 보내기");
    expect(currentMenuItem(CREATOR_APP_MENU, "/creator/revgift-boxes/new")?.label).toBe("팬에게 보내기");
  });

  it("메뉴에 없는 주소는 아무 칸도 켜지 않는다", () => {
    expect(currentMenuItem(CREATOR_APP_MENU, "/gifts/1234")).toBeNull();
  });
});

describe("이름 메뉴 — 팬은 로그아웃만, 크리에이터는 알림 설정 (2026-12-10 카드 fankkuk-20261210-1-d1)", () => {
  it("팬 이름 메뉴에는 링크가 없다 — 프로필 수정·계정 설정은 사이드바(2026-12-12 부터 맨 아래)로 올라갔다", () => {
    expect(ACCOUNT_MENU.fan).toEqual([]);
  });

  it("크리에이터 이름 메뉴는 「알림 설정」 하나 — 옛 계정 설정 주소(/creator/account) 그대로(2026-11-13 재분류), 팬 프로필 수정 화면으로 가는 길이 없다", () => {
    expect(ACCOUNT_MENU.creator).toEqual([{ label: "알림 설정", href: "/creator/account" }]);
  });
});

describe("팬 메뉴 — 시안 A(2026-12-12 카드 fankkuk-20261212-3-d1, INV-J2)", () => {
  it("묶음 이름 없이 홈 · 크리에이터 찾기(2026-12-12 홈 바로 아래) · 지금 할 일 · 선물 보내기 · 보낸 선물 · 받은 선물, 맨 아래 프로필 수정 · 계정 설정", () => {
    expect(groupLabels(FAN_APP_MENU)).toEqual([["홈", "크리에이터 찾기", "지금 할 일", "선물 보내기", "보낸 선물", "받은 선물"]]);
    expect(FAN_APP_MENU.foot.map((i) => i.label)).toEqual(["프로필 수정", "계정 설정", "문의"]);
    // 2026-12-13 「문의」는 계정 설정 바로 아래(req-fankkuk-20261213-1, UX 명세 support-inquiry)
    expect(FAN_APP_MENU.foot[2]).toEqual({ href: "/support/inquiry", label: "문의", icon: "message-circle" });
    expect(FAN_APP_MENU.groups[0]!.items[0]!.href).toBe("/");
    // 위 묶음에는 「문의」가 없다 — 2026-12-13 부터 맨 아래 칸에만(위 단언). 「물품 보관소」는 그 화면을 만들 때 들어간다,
    // 「팔로우한 크리에이터」는 메뉴 아래 구역 제목(2026-12-12). 「크리에이터 찾기」는 2026-12-12 홈 아래로 돌아왔다(아래 describe)
    const groupItemLabels = FAN_APP_MENU.groups.flatMap((g) => g.items).map((i) => i.label);
    expect(groupItemLabels).not.toContain("문의");
    const labels = allItems(FAN_APP_MENU).map((i) => i.label);
    for (const gone of ["물품 보관소", "팔로우한 크리에이터"]) expect(labels).not.toContain(gone);
    expect(currentMenuItem(FAN_APP_MENU, FOLLOWING_HREF)).toBeNull();
  });

  it("맨 아래 칸은 프로필 수정(/me/profile)·계정 설정(/me) — 그 화면에서 그 칸이 켜진다", () => {
    expect(FAN_PROFILE_EDIT_HREF).toBe("/me/profile");
    expect(currentMenuItem(FAN_APP_MENU, FAN_PROFILE_EDIT_HREF)?.label).toBe("프로필 수정");
    expect(currentMenuItem(FAN_APP_MENU, "/me")?.label).toBe("계정 설정");
  });

  it("INV-J2: 지금 할 일 칸은 /me/actions, 숫자 뱃지는 처리할 일 읽기 결과(actions) 하나뿐 — 보낸 선물에는 숫자가 없다(시안 v34-part1)", () => {
    const items = allItems(FAN_APP_MENU);
    expect(items.filter((i) => i.badge).map((i) => [i.label, i.href, i.icon, i.badge])).toEqual([["지금 할 일", "/me/actions", "clipboard-list", "actions"]]);
    expect(currentMenuItem(FAN_APP_MENU, "/me/actions")?.label).toBe("지금 할 일");
  });

  it("INV-J2: 뱃지 낭독은 수만 — 칸 이름과 이어 읽으면 「지금 할 일, 3건」(칸 이름을 두 번 읽지 않는다)", () => {
    expect(BADGE_SPEECH.actions(3)).toBe("3건");
    expect(BADGE_SPEECH.actions(3)).not.toContain("할 일");
  });
});

describe("내 팬꾹 칸 (옛 「내 페이지」, DECISIONS 2026-11-17 카드 d6 「메뉴에 한 칸」)", () => {
  it("공개 페이지 주소가 있으면 큰 메뉴 맨 위 칸 「내 팬꾹」(CA-3) — 그 주소로 간다. 맨 아래 설정 칸에는 들어가지 않는다(2026-12-03 카드 fankkuk-20261203-1-d1)", () => {
    const menu = creatorAppMenu("/haru");
    expect(menu.groups[0]!.big).toBe(true);
    expect(menu.groups[0]!.items[0]).toEqual({ href: "/haru", label: "내 팬꾹", icon: "circle-user-round" });
    expect(menu.groups[0]!.items.slice(1)).toEqual(CREATOR_APP_MENU.groups[0]!.items);
    expect(menu.groups.slice(1)).toEqual(CREATOR_APP_MENU.groups.slice(1));
    expect(menu.foot.map((i) => [i.label, i.href])).toEqual([
      ["내 팬꾹 설정", "/creator/profile"],
      ["계정 설정", "/creator/settings"],
      ["문의", "/support/inquiry"],
    ]);
    expect(currentMenuItem(creatorAppMenu("/haru"), "/haru")?.label).toBe("내 팬꾹");
  });

  it("(실패경로) 공개 페이지가 없으면(null) 칸이 없다 — 나머지 메뉴는 그대로", () => {
    expect(creatorAppMenu(null)).toEqual(CREATOR_APP_MENU);
    expect(allItems(creatorAppMenu(null)).some((i) => i.label === "내 팬꾹")).toBe(false);
  });
});

describe("크리에이터 찾기 칸 — 두 사이드바 모두 홈 바로 아래 (2026-12-12 사용자 「두 사이드바에 모두 크리에이터 찾기도 만들어줘. 홈 아래에」)", () => {
  for (const [who, menu] of [
    ["팬", FAN_APP_MENU],
    ["크리에이터", CREATOR_APP_MENU],
    ["크리에이터(내 팬꾹 있음)", creatorAppMenu("/haru")],
  ] as const) {
    it(`${who}: 큰 메뉴에서 「홈」 바로 다음 칸이 「크리에이터 찾기」(/creators, 돋보기 아이콘 — 팔로우 구역 0명 줄과 같은 이름·그림)`, () => {
      const first = menu.groups[0]!.items;
      const home = first.findIndex((i) => i.label === "홈");
      expect(home).toBeGreaterThanOrEqual(0);
      expect(first[home + 1]).toMatchObject({ href: "/creators", label: "크리에이터 찾기", icon: "search" });
      expect(allItems(menu).filter((i) => i.href === "/creators")).toHaveLength(1);
    });

    it(`${who}: /creators 와 그 아래 화면(크리에이터 상세 — 머리에 /creators 를 넘긴다)에서 이 칸이 켜진다`, () => {
      expect(currentMenuItem(menu, "/creators")?.label).toBe("크리에이터 찾기");
    });
  }

  it("(실패경로) 크리에이터의 「내 팬꾹」은 그대로 맨 위 — 크리에이터 찾기가 그 위로 가지 않는다", () => {
    expect(creatorAppMenu("/haru").groups[0]!.items.slice(0, 3).map((i) => i.label)).toEqual(["내 팬꾹", "홈", "크리에이터 찾기"]);
  });
});
