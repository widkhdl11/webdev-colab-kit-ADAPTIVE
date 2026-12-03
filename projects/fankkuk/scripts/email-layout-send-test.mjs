// 메일 공통 양식 시험 발송 — 대표 시안 셋(가입 환영 · 승인 요청 · 추가 결제 요청)을 적은 주소로 한 통씩 보낸다. DB 는 건드리지 않는다. 사람이 돌린다.
// 시안은 scripts/email-drafts.mjs, 모양은 src/shared/api/mail/layout.ts, 발송은 앱과 같은 send.ts·config.ts 다.
// 메일용 작은 그림(public/images/email/)은 아직 배포 전이라, 이미 운영에 있는 그림(로고 logo-mark.png · 고양이 mascot-basic.png)으로 바꿔 보낸다.
// 배포 뒤에는 --deployed 를 붙이면 메일용 그림 그대로 보낸다.
// 출력에는 받는 주소·키를 찍지 않는다 — 결과(Resend 발송 id 또는 오류 코드)만.
//
// 실행(projects/fankkuk 에서) — 환경 파일을 넘기는 방법은 mail-send-test.mjs 머리 주석과 같다:
//   node <환경 파일 옵션> scripts/email-layout-send-test.mjs <받을 이메일> [닉네임] [--only=welcome|approval|difference] [--deployed]

import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { drafts } from "./email-drafts.mjs";

const args = process.argv.slice(2);
const deployed = args.includes("--deployed");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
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
const { renderMailHtml, renderMailText } = await jiti.import("../src/shared/api/mail/layout.ts");

const mail = readMailConfig({ ...process.env, NODE_ENV: "production", APP_ORIGIN: process.env.APP_ORIGIN ?? "https://fankkuk.com" });
const send = createMailSender(mail);
console.log(`보내는 곳: ${mail.transport.kind === "resend" ? "Resend" : "로컬"} · 보내는 사람 ${mail.from} · 그림 ${deployed ? "메일용" : "운영에 있는 것"}`);

let failed = 0;
for (const [key, d] of Object.entries(drafts(nickname, mail.appOrigin))) {
  if (only && key !== only) continue;
  const content =
    deployed || !d.content.illustration ? d.content : { ...d.content, illustration: { ...d.content.illustration, path: "/images/mascot-basic.png" } };
  const html = renderMailHtml(content, { assetOrigin: mail.appOrigin, ...(deployed ? {} : { logoPath: "/images/logo-mark.png" }) });
  try {
    const receipt = await send({ to, subject: d.subject, text: renderMailText(content), html });
    console.log(`${key}: 보냄 — Resend 발송 id ${receipt?.id ?? "(없음)"}`);
  } catch (e) {
    console.error(`${key}: 보내지 못함 — ${e instanceof MailError ? e.code : "알 수 없는 오류"}`);
    failed++;
  }
}
process.exitCode = failed ? 1 : 0;
