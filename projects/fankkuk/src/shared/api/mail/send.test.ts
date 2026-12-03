import { describe, expect, it } from "vitest";
import { createMailSender, MailError, mailErrorCode } from "./send";

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: unknown, calls: Call[] = []) {
  return {
    calls,
    fetch: async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return { ok: status >= 200 && status < 300, status, json: async () => body };
    },
  };
}

const CONFIG = { transport: { kind: "resend" as const, apiKey: "re_x" }, from: "팬꾹 <notice@mail.fankkuk.com>", replyTo: "support@fankkuk.com" };
const MAIL = { to: "haru@example.com", subject: "제목", text: "본문" };

async function failure(status: number, body: unknown): Promise<MailError> {
  const f = fakeFetch(status, body);
  const err = await createMailSender(CONFIG, { fetch: f.fetch })(MAIL).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(MailError);
  return err as MailError;
}

describe("메일 보내기 — Resend", () => {
  it("HTML판이 있으면 html 로 함께 보내고, 없으면 html 칸을 넣지 않는다", async () => {
    const f = fakeFetch(200, { id: "msg-h" });
    await createMailSender(CONFIG, { fetch: f.fetch })({ ...MAIL, html: "<p>본문</p>" });
    expect(JSON.parse(String(f.calls[0]!.init.body)).html).toBe("<p>본문</p>");
    const g = fakeFetch(200, { id: "msg-t" });
    await createMailSender(CONFIG, { fetch: g.fetch })(MAIL);
    expect("html" in JSON.parse(String(g.calls[0]!.init.body))).toBe(false);
  });

  it("보내는 사람·답장 주소·받는 사람 하나·제목·본문을 보내고, 서비스가 준 id 를 돌려준다", async () => {
    const f = fakeFetch(200, { id: "msg-1" });
    const receipt = await createMailSender(CONFIG, { fetch: f.fetch })(MAIL);
    expect(receipt).toEqual({ id: "msg-1" });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe("https://api.resend.com/emails");
    expect(f.calls[0]!.init.method).toBe("POST");
    expect(JSON.parse(String(f.calls[0]!.init.body))).toEqual({
      from: "팬꾹 <notice@mail.fankkuk.com>",
      to: ["haru@example.com"],
      reply_to: "support@fankkuk.com",
      subject: "제목",
      text: "본문",
    });
    const headers = f.calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_x");
    // User-Agent 가 없으면 Resend 가 403 으로 거부한다
    expect(headers["User-Agent"]).toBeTruthy();
    expect(headers["Idempotency-Key"]).toBeUndefined();
  });

  it("같은 메일의 이름이 있으면 Idempotency-Key 로 넘긴다", async () => {
    const f = fakeFetch(200, { id: "msg-2" });
    await createMailSender(CONFIG, { fetch: f.fetch })({ ...MAIL, idempotencyKey: "notification-abc" });
    expect((f.calls[0]!.init.headers as Record<string, string>)["Idempotency-Key"]).toBe("notification-abc");
  });

  it("INV-N5: 같은 이름으로 이미 접수된 메일(본문이 달라진 재시도)은 실패가 아니라 보냄으로 친다 — 다시 보내지 않는다", async () => {
    const f = fakeFetch(409, { name: "invalid_idempotent_request", message: "..." });
    await expect(createMailSender(CONFIG, { fetch: f.fetch })(MAIL)).resolves.toEqual({ id: null });
  });

  it("아직 처리 중인 같은 이름(409 concurrent)은 실패 — 다음 차례에 다시 본다", async () => {
    expect((await failure(409, { name: "concurrent_idempotent_requests" })).code).toBe("resend_concurrent_idempotent_requests");
  });

  it("INV-N10: 실패는 서비스의 오류 이름만 코드로 — 오류 문장·받는 주소·키는 넘기지 않는다", async () => {
    const err = await failure(403, { name: "validation_error", message: "haru@example.com domain not verified" });
    expect(err.code).toBe("resend_validation_error");
    expect(err.message).not.toContain("haru@example.com");
    expect(err.message).not.toContain("re_x");
    expect((await failure(429, { name: "rate_limit_exceeded" })).code).toBe("resend_rate_limit_exceeded");
  });

  it("오류 이름이 없으면 상태 번호로, 연결이 끊기면 네트워크 코드로", async () => {
    expect((await failure(500, null)).code).toBe("resend_http_500");
    const err = await createMailSender(CONFIG, {
      fetch: async () => {
        throw new TypeError("fetch failed haru@example.com");
      },
    })(MAIL).catch((e: unknown) => e);
    expect((err as MailError).code).toBe("resend_network");
  });

  it("기록용 코드는 발송 기록의 DB 제약(소문자로 시작·소문자·숫자·밑줄 40자)을 지킨다", () => {
    for (const name of ["Weird-Name!", "a".repeat(80), "", "__x__"]) {
      expect(mailErrorCode("resend", name)).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
    }
  });
});
