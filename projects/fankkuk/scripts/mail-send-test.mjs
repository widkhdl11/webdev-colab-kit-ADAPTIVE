// 운영 메일(Resend) 발송 시험 — 적은 주소로 실제 메일과 같은 제목·본문의 메일 한 통을 보낸다. DB 는 건드리지 않는다. 사람이 돌린다.
// 본문은 앱의 메일 틀 그대로다 — 가입 환영(기본, --creator 면 크리에이터용 설정 링크) 또는 이메일 변경 안내(--change).
// 앱과 같은 코드를 그대로 불러 쓴다 — 보내는 이름·주소·답장 주소(src/shared/api/mail/config.ts), 발송(send.ts).
// 앱 코드는 `@/…` 경로를 써서 node 만으로는 못 불러오므로 jiti 로 그 경로를 src 로 풀어 불러온다(email-confirm-reissue.mjs 와 같다).
// 출력에는 받는 주소·키를 찍지 않는다 — 결과(Resend 발송 id 또는 오류 코드)만.
//
// 실행(projects/fankkuk 에서):
//   node --env-file=<환경 파일> scripts/mail-send-test.mjs <받을 이메일> [닉네임] [--change | --creator]
//   닉네임을 빼면 「시험」으로 인사한다. --change 는 이메일 변경 안내, --creator 는 크리에이터 가입 환영.
//   환경 파일에 RESEND_API_KEY 가 있어야 한다(APP_ORIGIN 이 없으면 https://fankkuk.com 으로 본다 — 본문 링크의 사이트 주소).

import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const args = process.argv.slice(2);
const change = args.includes("--change");
const creator = args.includes("--creator");
const [to = "", nickname = "시험"] = args.filter((a) => !a.startsWith("--"));
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
  console.error("받을 이메일 주소 하나를 넘긴다: node --env-file=<파일> scripts/mail-send-test.mjs you@example.com");
  process.exit(2);
}
if (!process.env.RESEND_API_KEY) {
  console.error("읽지 못한 이름: RESEND_API_KEY — node 뒤, 스크립트 앞에 --env-file=<파일> 을 넘겼는지 본다");
  process.exit(2);
}

const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { readMailConfig } = await jiti.import("../src/shared/api/mail/config.ts");
const { createMailSender, MailError } = await jiti.import("../src/shared/api/mail/send.ts");
const { buildSignupMail } = await jiti.import("../src/features/signup/lib/signup-mail.ts");
const { buildEmailChangedMail } = await jiti.import("../src/features/account-edit/lib/email-changed-mail.ts");

const mail = readMailConfig({ ...process.env, NODE_ENV: "production", APP_ORIGIN: process.env.APP_ORIGIN ?? "https://fankkuk.com" });
console.log(`보내는 곳: ${mail.transport.kind === "resend" ? "Resend" : "로컬"} · 보내는 사람 ${mail.from} · 답장 ${mail.replyTo} · 메일 ${change ? "이메일 변경 안내" : "가입 환영"}`);

try {
  const receipt = await createMailSender(mail)(
    change ? buildEmailChangedMail({ to, nickname, appOrigin: mail.appOrigin }) : buildSignupMail({ to, nickname, role: creator ? "creator" : "fan", appOrigin: mail.appOrigin }),
  );
  console.log(`보냄 — Resend 발송 id: ${receipt?.id ?? "(없음)"}`);
} catch (e) {
  console.error(`보내지 못함: ${e instanceof MailError ? e.code : "알 수 없는 오류"}`);
  process.exitCode = 1;
}
