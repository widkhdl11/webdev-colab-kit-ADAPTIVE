// 메일 보내기 설정 읽기의 정본. 보내는 이름·주소·답장 주소는 이 파일에서만 정한다.
// 운영은 Resend 로 보낸다(2026-12-03 결정) — 비밀값은 RESEND_API_KEY 하나뿐이고, 주소들은 비밀이 아니라 코드에 둔다.
// 개발은 Resend 를 쓰지 않는다 — 로컬 Supabase 의 메일 확인 화면(Mailpit, config.toml [local_smtp])으로 보낸다.
// 로컬 서버가 실제 회원 주소로 메일을 내보내는 길을 만들지 않기 위해서다.
// 운영에서는 기본값을 쓰지 않는다 — 빠진 값이 있으면 시작하지 않는다. 값은 오류 메시지에 넣지 않는다. 이름만.
// 운영 판정은 앱 전체와 같다(Vercel 의 Preview 배포도 NODE_ENV=production 이라 운영이다 — 키를 Production 에만 넣으면 Preview 는 메일을 보내지 않는다).

import { SITE_INFO } from "@/shared/config/site-info";
import { isProduction } from "@/shared/lib/env/is-production";

type EnvLike = Record<string, string | undefined>;

/** 메일에 보이는 보내는 이름 */
export const MAIL_SENDER_NAME = "팬꾹";
/** 운영에서 보내는 주소 — Resend 에서 인증한 도메인의 주소여야 한다. 바꾸면 Resend 도메인 인증도 그 도메인으로 다시 한다. */
export const MAIL_FROM_ADDRESS = "no-reply@mail.fankkuk.com";
/** 회원이 「답장」을 누르면 가는 주소 — 고객센터 이메일(site-info 가 정본) */
export const MAIL_REPLY_TO = SITE_INFO.supportEmail;
/** 개발(Mailpit)에서 보내는 주소 — 메일이 밖으로 나가지 않는 예약 도메인 */
const DEV_FROM_ADDRESS = "no-reply@fankkuk.test";

export type MailTransport = { kind: "resend"; apiKey: string } | { kind: "local"; host: string; port: number };

export type MailConfig = {
  transport: MailTransport;
  /** 보내는 사람 — `이름 <주소>` 꼴. */
  from: string;
  replyTo: string;
  /** 메일 속 링크가 가리키는 사이트 주소(끝 / 없이). 요청 헤더에서 만들지 않는다 — Host 를 바꾼 요청이 남의 사이트 링크를 메일에 넣게 된다. */
  appOrigin: string;
};

const DEV_DEFAULTS = {
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "55325",
  APP_ORIGIN: "http://127.0.0.1:3311",
} as const;

function readAppOrigin(env: EnvLike, production: boolean): string {
  const appOrigin = env.APP_ORIGIN ?? (production ? undefined : DEV_DEFAULTS.APP_ORIGIN);
  if (!appOrigin) throw new Error("APP_ORIGIN 이 없다");
  let parsed: URL;
  try {
    parsed = new URL(appOrigin);
  } catch {
    throw new Error("APP_ORIGIN 이 주소가 아니다");
  }
  if (parsed.origin !== appOrigin.replace(/\/$/, "")) throw new Error("APP_ORIGIN 은 경로 없는 사이트 주소여야 한다");
  if (production && parsed.protocol !== "https:") throw new Error("APP_ORIGIN 은 운영에서 https 여야 한다");
  return parsed.origin;
}

export function readMailConfig(env: EnvLike): MailConfig {
  const production = isProduction(env);
  const appOrigin = readAppOrigin(env, production);
  if (production) {
    const apiKey = env.RESEND_API_KEY?.trim();
    if (!apiKey) throw new Error("RESEND_API_KEY 이 없다");
    return { transport: { kind: "resend", apiKey }, from: `${MAIL_SENDER_NAME} <${MAIL_FROM_ADDRESS}>`, replyTo: MAIL_REPLY_TO, appOrigin };
  }
  const port = Number(env.SMTP_PORT ?? DEV_DEFAULTS.SMTP_PORT);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error("SMTP_PORT 가 포트 번호가 아니다");
  return {
    transport: { kind: "local", host: env.SMTP_HOST ?? DEV_DEFAULTS.SMTP_HOST, port },
    from: `${MAIL_SENDER_NAME} <${DEV_FROM_ADDRESS}>`,
    replyTo: MAIL_REPLY_TO,
    appOrigin,
  };
}
