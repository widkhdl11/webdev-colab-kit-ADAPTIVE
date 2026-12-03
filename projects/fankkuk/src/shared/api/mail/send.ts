import { createTransport } from "nodemailer";
import type { MailConfig } from "./config";

// 메일 한 통 보내기 — 메일 서비스를 아는 곳은 이 파일 하나다. 서비스를 바꾸면 이 파일(과 config 의 키 이름)만 고친다.
// 운영: Resend HTTP API(POST /emails). 개발: 로컬 메일 확인 화면(Mailpit)에 SMTP 로.
// 본문은 글자만 보낸다 — 무엇을 넣을지는 부르는 쪽이 정한다(INV-A8·INV-N1: 주소·송장번호·지역은 넣지 않는다).
// 실패는 MailError(code) 로만 던진다. code 는 발송 기록에 남을 수 있는 값이라 소문자·숫자·밑줄 40자까지이고,
// 서비스의 오류 문장은 넣지 않는다 — 받는 주소를 되풀이할 수 있다(INV-N10).

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  /** HTML판(있으면 함께 보낸다 — 메일 앱이 HTML 을 보여 주면 이쪽, 아니면 text). compose.ts 의 mailHtml 로 만든다 */
  html?: string;
  /** 같은 메일이 두 번 가지 않게 하는 이름 — 같은 이름으로 24시간 안에 다시 보내면 서비스가 한 번만 보낸다(Resend Idempotency-Key). */
  idempotencyKey?: string;
};
export type MailReceipt = { id: string | null };
export type SendMail = (mail: OutgoingMail) => Promise<MailReceipt | void>;

export class MailError extends Error {
  constructor(readonly code: string) {
    super(`메일 발송 실패: ${code}`);
    this.name = "MailError";
  }
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";
/** 한 통이 오래 붙잡지 않게 — 부르는 쪽(가입 응답·알림 일꾼 30초)의 시간 안에 끝나야 한다 */
const TIMEOUT_MS = 15_000;

/** 서비스가 돌려준 이름을 기록용 코드로 — 소문자·숫자·밑줄만, 40자까지 */
export function mailErrorCode(prefix: string, name: string): string {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return `${prefix}_${cleaned || "unknown"}`.slice(0, 40);
}

type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

function resendSender(apiKey: string, from: string, replyTo: string, fetchImpl: FetchLike): SendMail {
  return async (mail) => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      // Resend 는 User-Agent 없는 요청을 403 으로 거부한다
      "User-Agent": "fankkuk-mailer/1",
    };
    if (mail.idempotencyKey) headers["Idempotency-Key"] = mail.idempotencyKey.slice(0, 256);
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await fetchImpl(RESEND_ENDPOINT, {
        method: "POST",
        headers,
        // 받는 사람은 주소 하나로만 — 배열로 감싸 쉼표 목록으로 해석될 자리를 없앤다
        body: JSON.stringify({ from, to: [mail.to], reply_to: replyTo, subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new MailError("resend_network");
    }
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    const obj = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
    if (res.ok) return { id: typeof obj.id === "string" ? obj.id : null };
    const name = typeof obj.name === "string" ? obj.name : "";
    // 같은 이름으로 이미 접수된 메일 — 본문이 달라진 재시도(승인 대기 건수가 바뀜 등)도 여기로 온다. 이미 간 메일이라 보냄으로 친다(두 번 보내지 않는다).
    if (res.status === 409 && name === "invalid_idempotent_request") return { id: null };
    throw new MailError(name ? mailErrorCode("resend", name) : `resend_http_${res.status}`);
  };
}

function localSender(host: string, port: number, from: string, replyTo: string): SendMail {
  // 로컬 Mailpit 은 TLS·로그인 없이 받는다. 기본 시간 제한(연결 2분·응답 10분)은 너무 길다
  const transport = createTransport({ host, port, secure: false, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: TIMEOUT_MS });
  return async (mail) => {
    try {
      await transport.sendMail({ from, replyTo, to: { name: "", address: mail.to }, subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}) });
    } catch {
      throw new MailError("local_smtp_error");
    }
    return { id: null };
  };
}

export function createMailSender(config: Pick<MailConfig, "transport" | "from" | "replyTo">, deps: { fetch?: FetchLike } = {}): SendMail {
  const t = config.transport;
  if (t.kind === "resend") return resendSender(t.apiKey, config.from, config.replyTo, deps.fetch ?? fetch);
  return localSender(t.host, t.port, config.from, config.replyTo);
}
