import { describe, expect, it } from "vitest";
import { SITE_INFO } from "@/shared/config/site-info";
import { MAIL_FROM_ADDRESS, MAIL_REPLY_TO, MAIL_SENDER_NAME, readMailConfig } from "./config";

const PROD = { NODE_ENV: "production", RESEND_API_KEY: "re_test", APP_ORIGIN: "https://fankkuk.example.com" };

describe("메일 설정 읽기", () => {
  it("개발에서는 값이 없으면 로컬 메일 확인 화면으로 보낸다 — Resend 키가 있어도 쓰지 않는다", () => {
    const dev = readMailConfig({ NODE_ENV: "development", RESEND_API_KEY: "re_real" });
    expect(dev).toEqual({
      transport: { kind: "local", host: "127.0.0.1", port: 55325 },
      from: `${MAIL_SENDER_NAME} <no-reply@fankkuk.test>`,
      replyTo: MAIL_REPLY_TO,
      appOrigin: "http://127.0.0.1:3311",
    });
  });

  it("운영은 Resend 로, 보내는 이름·주소·답장 주소는 설정 파일의 값으로 보낸다", () => {
    expect(readMailConfig(PROD)).toEqual({
      transport: { kind: "resend", apiKey: "re_test" },
      from: `${MAIL_SENDER_NAME} <${MAIL_FROM_ADDRESS}>`,
      replyTo: MAIL_REPLY_TO,
      appOrigin: "https://fankkuk.example.com",
    });
  });

  it("답장 주소는 고객센터 이메일(site-info 정본)과 같다", () => {
    expect(MAIL_REPLY_TO).toBe(SITE_INFO.supportEmail);
    expect(MAIL_REPLY_TO).toBe("support@fankkuk.com");
  });

  it("운영에서는 기본값을 쓰지 않는다 — 키나 사이트 주소가 빠지면 시작하지 않는다", () => {
    for (const name of ["RESEND_API_KEY", "APP_ORIGIN"] as const) {
      expect(() => readMailConfig({ ...PROD, [name]: undefined })).toThrow(name);
    }
    expect(() => readMailConfig({ ...PROD, RESEND_API_KEY: "   " })).toThrow("RESEND_API_KEY");
  });

  it("키 값은 오류 메시지에 넣지 않는다", () => {
    try {
      readMailConfig({ ...PROD, APP_ORIGIN: "fankkuk" });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain("re_test");
    }
  });

  it("링크 주소는 경로 없는 사이트 주소만, 운영에서는 https 만 받는다", () => {
    expect(readMailConfig({ APP_ORIGIN: "http://127.0.0.1:3311/" }).appOrigin).toBe("http://127.0.0.1:3311");
    expect(() => readMailConfig({ APP_ORIGIN: "http://127.0.0.1:3311/me" })).toThrow(/경로/);
    expect(() => readMailConfig({ APP_ORIGIN: "fankkuk" })).toThrow(/주소가 아니다/);
    expect(() => readMailConfig({ ...PROD, APP_ORIGIN: "http://fankkuk.example.com" })).toThrow(/https/);
  });

  it("운영 판정은 앱 전체와 같다 — VERCEL_ENV 만 운영이어도 기본값을 쓰지 않는다", () => {
    expect(() => readMailConfig({ VERCEL_ENV: "production" })).toThrow(/이 없다/);
  });

  it("포트가 숫자가 아니면 시작하지 않는다", () => {
    expect(() => readMailConfig({ SMTP_PORT: "abc" })).toThrow(/SMTP_PORT/);
  });
});
