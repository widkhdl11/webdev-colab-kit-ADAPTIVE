// 이메일 확인 메일 다시 보내기 — 2단계. 사람이 돌린다.
// 1단계(supabase/manual/ops/email-confirm-reissue-1-check.sql 로 대상 확인 → -2-create.sql 실행)를 Supabase SQL 편집기에서 해 나온 account_id 를 넘긴다(24시간 안에).
//
// 앱과 같은 코드를 그대로 불러 쓴다 — 메일 본문(가입 확인 메일), 보내는 주소·답장 주소(config.ts), 발송(send.ts).
// 앱 코드는 `@/…` 경로를 써서 node 만으로는 못 불러오므로 jiti 로 그 경로를 src 로 풀어 불러온다.
// 출력에는 이메일 주소를 찍지 않는다 — 계정 ID 와 결과(보냄 / 오류 코드)만.
//
// 실행(projects/fankkuk 에서):
//   node --env-file=<환경 파일> scripts/email-confirm-reissue.mjs [--dry-run] [--local] <account_id> [<account_id> ...]
//   환경 파일에 SUPABASE_URL · SUPABASE_SECRET_KEY(관리자 키) · RESEND_API_KEY · APP_ORIGIN 이 있어야 한다.
//   --dry-run: 설정과 계정 ID 꼴만 확인하고 보내지 않는다(링크도 발급하지 않는다).
//   --local:   로컬 시험용 — Resend 대신 로컬 메일 확인 화면(Mailpit)으로 보낸다.

import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { createJiti } from "jiti";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const local = args.includes("--local");
const ids = args.filter((a) => !a.startsWith("--"));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const badIds = ids.filter((id) => !UUID.test(id));
if (ids.length === 0 || badIds.length > 0) {
  console.error(ids.length === 0 ? "계정 ID 를 하나 이상 넘긴다(email-confirm-reissue-2-create.sql 의 결과)" : `계정 ID 꼴이 아니다: ${badIds.join(", ")}`);
  process.exit(2);
}

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const missing = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", ...(local ? [] : ["RESEND_API_KEY", "APP_ORIGIN"])].filter((n) => !process.env[n]);
if (missing.length > 0) {
  // 이름만 알린다(값은 찍지 않는다)
  console.error(`읽지 못한 이름: ${missing.join(" · ")} — node 뒤, 스크립트 앞에 --env-file=<파일> 을 넘겼는지 본다`);
  process.exit(2);
}

const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { readMailConfig } = await jiti.import("../src/shared/api/mail/config.ts");
const { createMailSender, MailError } = await jiti.import("../src/shared/api/mail/send.ts");
const { buildSignupMail } = await jiti.import("../src/features/signup/lib/signup-mail.ts");

// 운영 판정을 켜 Resend 로 보내게 한다(--local 이면 로컬 메일 확인 화면)
let mail;
try {
  mail = readMailConfig(local ? { ...process.env, NODE_ENV: "development", VERCEL_ENV: undefined } : { ...process.env, NODE_ENV: "production" });
} catch (e) {
  console.error(`메일 설정 오류: ${e instanceof Error ? e.message : "알 수 없음"}`);
  process.exit(2);
}
console.log(`보내는 곳: ${mail.transport.kind === "resend" ? "Resend" : "로컬 메일 확인 화면"} · 보내는 사람 ${mail.from} · 링크 ${mail.appOrigin}`);
console.log(`대상 ${ids.length}명`);
if (dryRun) {
  console.log("--dry-run: 보내지 않았다");
  process.exit(0);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const send = createMailSender(mail);
let sent = 0;
let failed = 0;

for (const id of ids) {
  // 링크 발급 — 살아 있는 확인 기록의 토큰을 새로 만들고(옛 토큰은 무효) 받는 주소·닉네임을 돌려준다
  const issued = await admin.rpc("issue_email_verification", { p_account_id: id });
  if (issued.error) {
    failed += 1;
    const reason = issued.error.code === "P0002" ? "확인 대기 이메일이나 24시간 안의 확인 기록이 없다(email-confirm-reissue-2-create.sql 을 다시 실행)" : `DB 오류 ${issued.error.code ?? ""}`;
    console.log(`${id} 실패: ${reason}`);
    continue;
  }
  const row = Array.isArray(issued.data) ? issued.data[0] : null;
  if (!row || typeof row.token !== "string" || typeof row.email !== "string") {
    failed += 1;
    console.log(`${id} 실패: 발급 결과를 읽지 못했다`);
    continue;
  }
  try {
    // 중복 방지 이름을 붙이지 않는다 — 다시 돌리면 링크가 새로 발급돼 옛 링크가 무효가 되므로, 새 메일이 꼭 가야 한다
    await send(buildSignupMail({ to: row.email, nickname: typeof row.nickname === "string" ? row.nickname : null, token: row.token, appOrigin: mail.appOrigin }));
    sent += 1;
    console.log(`${id} 보냄`);
  } catch (e) {
    failed += 1;
    console.log(`${id} 실패: ${e instanceof MailError ? e.code : "알 수 없는 오류"}`);
  }
}

console.log(`끝 — 보냄 ${sent} · 실패 ${failed}`);
// process.exit() 를 부르지 않는다 — 메일 연결이 닫히는 중에 부르면 Windows 의 node 가 비정상 종료한다(UV_HANDLE_CLOSING)
process.exitCode = failed > 0 ? 1 : 0;
