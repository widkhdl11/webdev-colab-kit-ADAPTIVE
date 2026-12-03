import { describe, expect, it } from "vitest";
import { CREATOR_ACCOUNT, FAN_ACCOUNT_SETTINGS } from "@/entities/session/model/home-path";
import { mailHtml, mailText } from "@/shared/api/mail/compose";
import { MAIL_INQUIRY_PATH, MAIL_NOTIFY_SETTINGS_PATH, mailFooterLines } from "@/shared/config/mail-footer";

// 메일 끝 안내의 주소가 화면 쪽 정본과 같은지 — shared 는 entities 를 불러올 수 없어 값을 다시 적었다.

describe("메일 끝 안내", () => {
  it("알림 설정 주소는 팬 계정 설정·크리에이터 알림 설정과 같다", () => {
    expect(MAIL_NOTIFY_SETTINGS_PATH.fan).toBe(FAN_ACCOUNT_SETTINGS);
    expect(MAIL_NOTIFY_SETTINGS_PATH.creator).toBe(CREATOR_ACCOUNT);
    expect(MAIL_INQUIRY_PATH).toBe("/support#inquiry-title");
  });

  it("텍스트판: 설정 줄 뒤에 1:1 문의가 마지막 — 설정 줄을 빼면 문의만", () => {
    const o = "https://fankkuk.com";
    expect(mailText(mailFooterLines(o, "creator"))).toBe(
      [
        "이메일 알림은 계정 설정 페이지에서 설정해 주세요.",
        "https://fankkuk.com/creator/account",
        "",
        "궁금한 점은 1:1 문의로 남겨 주세요.",
        "https://fankkuk.com/support#inquiry-title",
      ].join("\n"),
    );
    expect(mailText(mailFooterLines(o, "fan", { settings: false }))).toBe(["궁금한 점은 1:1 문의로 남겨 주세요.", "https://fankkuk.com/support#inquiry-title"].join("\n"));
  });

  it("HTML판: 「계정 설정」「1:1 문의」가 눌리는 링크다", () => {
    const html = mailHtml(mailFooterLines("https://fankkuk.com", "fan"));
    expect(html).toMatch(/이메일 알림은 <a href="https:\/\/fankkuk\.com\/me"[^>]*>계정 설정<\/a> 페이지에서 설정해 주세요\./);
    expect(html).toMatch(/궁금한 점은 <a href="https:\/\/fankkuk\.com\/support#inquiry-title"[^>]*>1:1 문의<\/a>로 남겨 주세요\./);
  });
});
