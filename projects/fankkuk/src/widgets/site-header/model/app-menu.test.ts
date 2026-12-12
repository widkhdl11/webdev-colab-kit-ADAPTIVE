import { CREATOR_TO_CREATOR_GIFT_OPEN } from "@/features/creator-follow/model/creator-gift-open";
import { describe, expect, it } from "vitest";
import { ACCOUNT_MENU, BADGE_SPEECH, CREATOR_APP_MENU, creatorAppMenu, CREATOR_SENT_HREFS, currentMenuItem, FAN_APP_MENU, FAN_PROFILE_EDIT_HREF, FOLLOWING_HREF, type AppMenu } from "./app-menu";

// 크리에이터 앱 메뉴 구성 (디자인 기준 11절, 시안 docs/design/mockups/site/v19-sidebar/creator-a.html).
// 2026-12-12 팬 메뉴는 묶음 이름 대신 구분선, 설정 칸은 맨 아래 고정, 「팔로우한 크리에이터」 줄은 메뉴 아래 구역 제목(시안 fan-sidebar-follow-20261212 A, 카드 fankkuk-20261212-3-d1).
// 크리에이터 메뉴는 묶음 넷 그대로 — 구성을 새로 짠 시안을 고른 뒤에 바꾼다(2026-12-12 사용자 범위 변경).

const groupLabels = (menu: AppMenu) => menu.groups.map((g) => g.items.map((i) => i.label));
const allItems = (menu: AppMenu) => [...menu.groups.flatMap((g) => g.items), ...menu.foot];
const findItem = (menu: AppMenu, label: string) => allItems(menu).find((i) => i.label === label)!;
const group = (label: string) => CREATOR_APP_MENU.groups.find((g) => g.label === label)!;
const labels = (label: string) => group(label).items.map((i) => i.label);

describe("크리에이터 메뉴 — 묶음", () => {
  it("기본·받기·보내기·설정 순서, 칸은 시안 그대로 — 기본은 홈 → 선물 현황 → 지금 할 일(「크리에이터 찾기」는 2026-12-09 상단 바 검색칸으로), 「승인 대기」 칸은 없다(design-rules 13절, action-center INV-J6)", () => {
    expect(CREATOR_APP_MENU.groups.map((g) => g.label)).toEqual(["기본", "받기", "보내기", "설정"]);
    expect(labels("기본")).toEqual(["홈", "선물 현황", "지금 할 일"]);
    // 홈은 팬·크리에이터 같은 `/`(DECISIONS 2026-12-09)
    expect(group("기본").items[0]!.href).toBe("/");
    expect(labels("받기")).toEqual(["승인 내역", "받은 선물", "열람 기록"]);
    // 「다른 크리에이터에게 선물」은 크리에이터끼리 선물이 열려 있을 때만(2026-11-11 사용자가 닫음 — creator-gift-open)
    expect(labels("보내기")).toEqual(
      CREATOR_TO_CREATOR_GIFT_OPEN
        ? ["팬에게 보내기", "다른 크리에이터에게 선물", "팔로우한 크리에이터", "보낸 내역"]
        : ["팬에게 보내기", "팔로우한 크리에이터", "보낸 내역"],
    );
    expect(labels("설정")).toEqual(["내 팬꾹 설정", "계정 설정"]);
    // 맨 아래 고정 칸은 팬만(크리에이터 구성은 시안 고른 뒤 — 2026-12-12)
    expect(CREATOR_APP_MENU.foot).toEqual([]);
  });

  it("설정 묶음 (design-rules 12절, 2026-12-03 「내 팬꾹」에서 이름 바꿈): 프로필 수정·계정 설정(옛 상세 설정, 2026-11-13 이름 바꿈) 둘 — 꾸미기는 2026-11-14 없앰. 주소 — 주소 관리 줄은 없고 받는 주소는 계정 설정 안", () => {
    expect(group("설정").items.map((i) => [i.label, i.href, i.icon])).toEqual([
      ["내 팬꾹 설정", "/creator/profile", "user-round"],
      ["계정 설정", "/creator/settings", "settings"],
    ]);
    const all = allItems(CREATOR_APP_MENU);
    expect(all.some((i) => i.label === "주소 관리" || i.href.includes("#address"))).toBe(false);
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
  it("묶음 이름 없이 홈 · 지금 할 일 · 선물 보내기 · 보낸 선물 · 받은 선물(12-10 칸 순서 그대로), 맨 아래 프로필 수정 · 계정 설정", () => {
    expect(groupLabels(FAN_APP_MENU)).toEqual([["홈", "지금 할 일", "선물 보내기", "보낸 선물", "받은 선물"]]);
    expect(FAN_APP_MENU.foot.map((i) => i.label)).toEqual(["프로필 수정", "계정 설정"]);
    expect(FAN_APP_MENU.groups[0]!.items[0]!.href).toBe("/");
    // 「크리에이터 찾기」·「문의」는 상단 바(검색칸·고객센터)로(2026-12-09), 「물품 보관소」는 그 화면을 만들 때 들어간다,
    // 「팔로우한 크리에이터」는 메뉴 아래 구역 제목(2026-12-12)
    const labels = allItems(FAN_APP_MENU).map((i) => i.label);
    for (const gone of ["크리에이터 찾기", "문의", "물품 보관소", "팔로우한 크리에이터"]) expect(labels).not.toContain(gone);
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
  it("공개 페이지 주소가 있으면 맨 위에 묶음 제목 없는 단독 칸 「내 팬꾹」 — 그 주소로 간다. 「설정」 묶음에는 들어가지 않는다(2026-12-03 카드 fankkuk-20261203-1-d1)", () => {
    const menu = creatorAppMenu("/haru");
    expect(menu.groups[0]).toEqual({ label: "", items: [{ href: "/haru", label: "내 팬꾹", icon: "circle-user-round" }] });
    expect(menu.groups.slice(1)).toEqual(CREATOR_APP_MENU.groups);
    expect(menu.groups.find((g) => g.label === "설정")!.items.map((i) => [i.label, i.href])).toEqual([
      ["내 팬꾹 설정", "/creator/profile"],
      ["계정 설정", "/creator/settings"],
    ]);
    expect(currentMenuItem(creatorAppMenu("/haru"), "/haru")?.label).toBe("내 팬꾹");
  });

  it("(실패경로) 공개 페이지가 없으면(null) 칸이 없다 — 나머지 메뉴는 그대로", () => {
    expect(creatorAppMenu(null)).toEqual(CREATOR_APP_MENU);
    expect(allItems(creatorAppMenu(null)).some((i) => i.label === "내 팬꾹")).toBe(false);
  });
});
