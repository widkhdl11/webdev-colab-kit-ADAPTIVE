import { describe, expect, it } from "vitest";
import { CREATOR_ACCOUNT, FAN_ACCOUNT_SETTINGS } from "@/entities/session/model/home-path";
import { MAIL_INQUIRY_PATH, MAIL_NOTIFY_SETTINGS_PATH, mailFooterLines } from "@/shared/config/mail-footer";

// 메일 끝 안내의 주소가 화면 쪽 정본과 같은지 — shared 는 entities 를 불러올 수 없어 값을 다시 적었다.

describe("메일 끝 안내", () => {
  it("알림 설정 주소는 팬 계정 설정·크리에이터 알림 설정과 같다", () => {
    expect(MAIL_NOTIFY_SETTINGS_PATH.fan).toBe(FAN_ACCOUNT_SETTINGS);
    expect(MAIL_NOTIFY_SETTINGS_PATH.creator).toBe(CREATOR_ACCOUNT);
    expect(MAIL_INQUIRY_PATH).toBe("/support#inquiry-title");
  });

  it("설정 줄 뒤에 1:1 문의가 마지막에 온다 — 설정 줄을 빼면 문의만", () => {
    const o = "https://fankkuk.com";
    expect(mailFooterLines(o, "creator")).toEqual([
      "이메일 알림은 계정 설정 페이지에서 설정해 주세요.",
      "https://fankkuk.com/creator/account",
      "",
      "궁금한 점은 1:1 문의로 남겨 주세요.",
      "https://fankkuk.com/support#inquiry-title",
    ]);
    expect(mailFooterLines(o, "fan", { settings: false })).toEqual(["궁금한 점은 1:1 문의로 남겨 주세요.", "https://fankkuk.com/support#inquiry-title"]);
  });
});
