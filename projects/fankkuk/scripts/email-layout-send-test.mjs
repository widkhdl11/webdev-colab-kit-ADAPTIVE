// 메일 시험 발송 — 지금 코드가 보내는 메일을 적은 주소로 한 통씩 보낸다. DB 는 건드리지 않는다. 사람이 돌린다.
// 메일은 tests/email-templates-doc.ts 의 emailSamples(문서 docs/copy/email-templates.md 와 같은 목록), 발송은 앱과 같은 send.ts·config.ts 다.
// 기본은 대표 셋(가입 환영 · 승인 요청 · 추가 결제 요청). --only=<이름,이름> 으로 고르고(이름은 미리보기 index.html 의 목록), --all 이면 전부.
// 메일용 그림(public/images/email/)은 운영에 올라가 있다 — 사이트 주소(APP_ORIGIN, 없으면 https://fankkuk.com)에서 불러온다.
// 출력에는 받는 주소·키를 찍지 않는다 — 결과(Resend 발송 id 또는 오류 코드)만.
//
// 실행(projects/fankkuk 에서) — 환경 파일은 운영 RESEND_API_KEY 가 든 것(12-03 시험 발송 때 쓴 .env.prod-once):
//   node --env-file=.env.prod-once scripts/email-layout-send-test.mjs <받을 이메일> [닉네임] [--only=welcome,approval_request] [--all]

import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const DEFAULT_KEYS = ["welcome", "approval_request", "difference_due"];
const args = process.argv.slice(2);
const all = args.includes("--all");
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const [to = "", nickname = "시험"] = args.filter((a) => !a.startsWith("--"));
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
  console.error("받을 이메일 주소 하나를 넘긴다 (실행 방법은 이 파일 머리 주석)");
  process.exit(2);
}
if (!process.env.RESEND_API_KEY) {
  console.error("읽지 못한 이름: RESEND_API_KEY — 환경 파일을 넘겼는지 본다");
  process.exit(2);
}

const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { readMailConfig } = await jiti.import("../src/shared/api/mail/config.ts");
const { createMailSender, MailError } = await jiti.import("../src/shared/api/mail/send.ts");
const { emailSamples } = await jiti.import("../tests/email-templates-doc.ts");

const mail = readMailConfig({ ...process.env, NODE_ENV: "production", APP_ORIGIN: process.env.APP_ORIGIN ?? "https://fankkuk.com" });
const send = createMailSender(mail);
const samples = emailSamples({ nickname, appOrigin: mail.appOrigin });
const keys = all ? samples.map((m) => m.key) : (only ?? DEFAULT_KEYS);
const unknown = keys.filter((k) => !samples.some((m) => m.key === k));
if (unknown.length) {
  console.error(`없는 메일 이름: ${unknown.join(", ")} — 있는 이름: ${samples.map((m) => m.key).join(", ")}`);
  process.exit(2);
}
console.log(`보내는 곳: ${mail.transport.kind === "resend" ? "Resend" : "로컬"} · 보내는 사람 ${mail.from} · ${keys.length}통`);

let failed = 0;
for (const m of samples.filter((s) => keys.includes(s.key))) {
  try {
    const receipt = await send({ to, subject: m.subject, text: m.text, html: m.html });
    console.log(`${m.key}: 보냄 — Resend 발송 id ${receipt?.id ?? "(없음)"}`);
  } catch (e) {
    console.error(`${m.key}: 보내지 못함 — ${e instanceof MailError ? e.code : "알 수 없는 오류"}`);
    failed++;
  }
}
process.exitCode = failed ? 1 : 0;
