// 운영 메일(Resend) 발송 시험 — 적은 주소로 시험 메일 한 통만 보낸다. DB 는 건드리지 않는다. 사람이 돌린다.
// 앱과 같은 코드를 그대로 불러 쓴다 — 보내는 이름·주소·답장 주소(src/shared/api/mail/config.ts), 발송(send.ts).
// 앱 코드는 `@/…` 경로를 써서 node 만으로는 못 불러오므로 jiti 로 그 경로를 src 로 풀어 불러온다(email-confirm-reissue.mjs 와 같다).
// 출력에는 받는 주소·키를 찍지 않는다 — 결과(Resend 발송 id 또는 오류 코드)만.
//
// 실행(projects/fankkuk 에서):
//   node --env-file=<환경 파일> scripts/mail-send-test.mjs <받을 이메일>
//   환경 파일에 RESEND_API_KEY 가 있어야 한다(APP_ORIGIN 이 없으면 https://fankkuk.com 으로 본다 — 본문에 링크는 없다).

import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const to = process.argv[2] ?? "";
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

const mail = readMailConfig({ ...process.env, NODE_ENV: "production", APP_ORIGIN: process.env.APP_ORIGIN ?? "https://fankkuk.com" });
console.log(`보내는 곳: ${mail.transport.kind === "resend" ? "Resend" : "로컬"} · 보내는 사람 ${mail.from} · 답장 ${mail.replyTo}`);

try {
  const receipt = await createMailSender(mail)({
    to,
    subject: "[팬꾹] 메일 발송 시험",
    text: ["팬꾹 메일 발송 시험입니다.", "", "이 메일이 보이면 운영 메일 발송이 동작합니다.", "「답장」을 누르면 받는 사람이 고객센터 주소로 채워지는지도 확인해 주세요."].join("\n"),
  });
  console.log(`보냄 — Resend 발송 id: ${receipt?.id ?? "(없음)"}`);
} catch (e) {
  console.error(`보내지 못함: ${e instanceof MailError ? e.code : "알 수 없는 오류"}`);
  process.exitCode = 1;
}
