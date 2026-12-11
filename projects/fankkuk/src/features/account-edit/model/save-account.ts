import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { nicknameRejection } from "@/entities/session/model/nickname-rule";
import type { Viewer } from "@/entities/session/model/viewer";
import { MailError, type SendMail } from "@/shared/api/mail/send";
import { buildEmailChangedMail } from "../lib/email-changed-mail";
import { accountInputSchema } from "./account-input";

// 내 정보 저장(이메일). 두 단계다.
// 0) 저장 전에 my_account 로 예전 주소와 옛 알림 두 칸을 읽는다. update_my_account 는 옛 두 칸(notify_kakao·notify_email)을 인자로 받으므로
//    읽은 값을 그대로 다시 넘긴다 — 2026-12-11 부터 이 화면은 옛 두 칸을 바꾸지 않는다(알림은 /api/me/notifications, notification-preferences INV-NP1·NP3).
//    옛 칸을 못 읽으면 저장하지 않는다(모르는 값으로 덮지 않는다).
// 1) 요청한 사람의 세션 클라이언트로 update_my_account — DB 가 로그인 토큰으로 사람을 정하고(INV-A3) 입력을 다시 검사한다(INV-A5).
//    이메일은 저장하면 바로 쓰인다(INV-A7, 2026-12-03 — 확인 절차를 없앴다). 주소가 바뀌면 DB 가 true 를 돌려준다.
// 2) 바뀌었으면 예전 주소로 「이메일 주소가 변경되었습니다」 안내를 한 통 보낸다 — 예전 주소는 저장 전에 my_account 로 읽어 둔다.
//    안내를 못 보내도(예전 주소 없음·메일 실패) 저장은 그대로다. 기록은 오류 코드만.
// 팬만 쓴다 — 크리에이터 설정은 따로다(my-account 비범위).
// 메일 설정은 메일이 필요할 때만 읽는다 — 설정이 빠져도 닉네임·이메일 저장은 된다.
// 닉네임이 남과 겹치거나(FKU04) 필터에 걸리면(FKU05~07) 닉네임 칸 오류로 돌려준다(signup INV-U13).

export type SaveAccountDeps = {
  client: Pick<SupabaseClient, "rpc">;
  viewer: Viewer | null;
  getMailer: () => { send: SendMail; appOrigin: string };
};

export type SaveAccountResult =
  | { ok: true }
  | { ok: false; status: 400 | 401 | 403 | 409 | 429 | 502; message: string; field?: "nickname" };

/** 저장 전에 읽는 예전 주소(my_account) — 꼴이 틀려도 저장은 막지 않는다(안내만 건너뛴다) */
const beforeSchema = z.array(z.object({ email: z.string().nullable(), nickname: z.string() }).passthrough()).min(1);
/** 옛 알림 두 칸(my_account) — 바꾸지 않고 그대로 다시 넘긴다 */
const legacyNotifySchema = z.array(z.object({ notify_kakao: z.boolean(), notify_email: z.boolean() }).passthrough()).min(1);

const TOO_MANY = "이메일 변경 횟수를 초과했습니다. 1시간 후 다시 시도해 주세요.";

export async function saveAccount(deps: SaveAccountDeps, body: unknown): Promise<SaveAccountResult> {
  if (!deps.viewer) return { ok: false, status: 401, message: "로그인이 필요합니다." };
  if (deps.viewer.role !== "fan") return { ok: false, status: 403, message: "팬 계정의 개인정보만 변경할 수 있습니다." };

  const parsed = accountInputSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message = issue?.message ?? "입력한 정보를 확인해 주세요.";
    return issue?.path[0] === "nickname" ? { ok: false, status: 400, field: "nickname", message } : { ok: false, status: 400, message };
  }
  const input = parsed.data;

  // 예전 주소 — 바뀌면 이 주소로 변경 안내를 보낸다. 못 읽으면 안내만 건너뛴다
  const read = await deps.client.rpc("my_account");
  if (read.error?.code === "42501") return { ok: false, status: 401, message: "로그인이 필요합니다." };
  const legacy = read.error ? null : legacyNotifySchema.safeParse(read.data);
  if (!legacy?.success) throw new Error(`저장 전 내 정보를 읽지 못했다: ${read.error?.code ?? "응답 꼴"}`);
  const parsedBefore = beforeSchema.safeParse(read.data);
  const before: { email: string | null; nickname: string } | null = parsedBefore.success ? parsedBefore.data[0]! : null;

  const updated = await deps.client.rpc("update_my_account", {
    p_nickname: input.nickname,
    p_email: input.email,
    p_notify_kakao: legacy.data[0]!.notify_kakao,
    p_notify_email: legacy.data[0]!.notify_email,
  });
  if (updated.error) {
    const nick = nicknameRejection(updated.error.code);
    if (nick) return { ok: false, status: nick.status, field: "nickname", message: nick.message };
    if (updated.error.code === "22023") return { ok: false, status: 400, message: "입력한 정보를 확인해 주세요." };
    if (updated.error.code === "FK429") return { ok: false, status: 429, message: TOO_MANY };
    if (updated.error.code === "42501") return { ok: false, status: 401, message: "로그인이 필요합니다." };
    throw new Error(`내 정보를 저장하지 못했다: ${updated.error.code}`);
  }
  if (updated.data !== true || !before?.email || before.email.toLowerCase() === input.email.trim().toLowerCase()) return { ok: true };

  try {
    // 설정 읽기도 try 안에서 — 메일 설정이 빠져도 저장은 그대로다
    const mailer = deps.getMailer();
    await mailer.send(buildEmailChangedMail({ to: before.email, nickname: input.nickname, appOrigin: mailer.appOrigin }));
  } catch (e) {
    // 기록은 오류 코드만 — 주소·본문은 남기지 않는다
    console.error(`이메일 변경 안내를 보내지 못했다: ${e instanceof MailError ? e.code : "config_or_unknown"}`);
  }
  return { ok: true };
}
