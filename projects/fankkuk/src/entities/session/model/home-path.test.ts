import { describe, expect, it } from "vitest";
import { SIGNED_IN_HOME, homePathOf } from "./home-path";
import { movedCreatorSectionHref, movedProfileTabSectionHref } from "./home-path";

describe("로그인한 사람의 첫 화면", () => {
  it("팬·크리에이터 모두 홈은 `/` 하나다(DECISIONS 2026-12-09 — 역할마다 있던 /home · /creator 는 없앴다)", () => {
    expect(SIGNED_IN_HOME).toBe("/");
    expect(homePathOf("fan")).toBe(SIGNED_IN_HOME);
    expect(homePathOf("creator")).toBe(SIGNED_IN_HOME);
  });

  it("크리에이터의 첫 화면은 승인 요청 목록이 아니다", () => {
    expect(homePathOf("creator")).not.toBe("/creator/requests");
  });

  it("운영자·손님은 첫 화면이 없다 — 손님 화면을 그대로 보여 준다", () => {
    expect(homePathOf("operator")).toBeNull();
    expect(homePathOf(null)).toBeNull();
    expect(homePathOf(undefined)).toBeNull();
  });
});

describe("프로필 수정 탭 주소 (2026-11-13 「계정」 탭 없앰 · 2026-12-03 꾸미기 탭 더함)", () => {
  it("탭은 프로필 · 꾸미기 · 채널 셋, 없거나 모르는 값(옛 ?tab=account 포함)은 프로필", async () => {
    const { CREATOR_PROFILE_TABS, parseCreatorProfileTab, creatorProfileTabHref } = await import("./home-path");
    expect([...CREATOR_PROFILE_TABS]).toEqual(["profile", "look", "channel"]);
    expect(parseCreatorProfileTab("channel")).toBe("channel");
    expect(parseCreatorProfileTab("look")).toBe("look");
    for (const raw of [undefined, "", "account", ["channel"], "CHANNEL"]) expect(parseCreatorProfileTab(raw)).toBe("profile");
    expect(creatorProfileTabHref("profile")).toBe("/creator/profile");
    expect(creatorProfileTabHref("channel")).toBe("/creator/profile?tab=channel");
    expect(creatorProfileTabHref("look")).toBe("/creator/profile?tab=look");
  });
});

describe("채널 탭에서 꾸미기 탭으로 옮긴 칸 (2026-12-03, 카드 fankkuk-20261203-1-d1)", () => {
  it("옛 채널 탭 주소의 #fandom 은 꾸미기 탭의 같은 칸으로, #preview-image 는 꾸미기 탭 맨 위로(2026-12-06 v3 — 구역을 없앴다)", () => {
    expect(movedProfileTabSectionHref("channel", "fandom")).toBe("/creator/profile?tab=look#fandom");
    expect(movedProfileTabSectionHref("channel", "preview-image")).toBe("/creator/profile?tab=look");
  });
  it("(실패경로) 채널 탭에 남은 칸·다른 탭·빈 값은 그대로(null)", () => {
    for (const id of ["link", "verify", "notice", "", "constructor"]) expect(movedProfileTabSectionHref("channel", id)).toBeNull();
    for (const tab of ["profile", "look"] as const) expect(movedProfileTabSectionHref(tab, "fandom")).toBeNull();
  });
});

describe("옮겨진 칸의 옛 주소 — 지금 자리로 (2026-11-13 재분류 · 11-14 생일과 기념일)", () => {
  it("계정 설정의 팬덤은 꾸미기 탭(2026-12-03), 선물 링크는 채널 탭, 생일과 기념일은 프로필 탭으로", () => {
    expect(movedCreatorSectionHref("/creator/settings", "fandom")).toBe("/creator/profile?tab=look#fandom");
    expect(movedCreatorSectionHref("/creator/settings", "link")).toBe("/creator/profile?tab=channel#link");
    expect(movedCreatorSectionHref("/creator/settings", "gift-link")).toBe("/creator/profile?tab=channel#link");
    expect(movedCreatorSectionHref("/creator/settings", "days")).toBe("/creator/profile#days");
  });
  it("알림 설정(옛 계정 설정)의 본인 채널 인증은 채널 탭으로", () => {
    expect(movedCreatorSectionHref("/creator/account", "verify")).toBe("/creator/profile?tab=channel#verify");
  });
  it("지금 그 화면에 있는 칸·없앤 칸·빈 값은 그대로(null) — 다른 화면의 같은 이름과 섞이지 않는다", () => {
    for (const id of ["constructor", "toString", "__proto__", "address", "blocked", "recv", "hard", "more", "security", "leave", "thanks", "reply", ""]) {
      expect(movedCreatorSectionHref("/creator/settings", id)).toBeNull();
    }
    expect(movedCreatorSectionHref("/creator/account", "fandom")).toBeNull();
    expect(movedCreatorSectionHref("/creator/settings", "verify")).toBeNull();
  });
});
