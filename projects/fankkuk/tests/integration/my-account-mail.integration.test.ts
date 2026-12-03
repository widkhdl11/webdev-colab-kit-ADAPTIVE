import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { saveAccount } from "@/features/account-edit/model/save-account";
import { createMailSender } from "@/shared/api/mail/send";
import { readMailConfig } from "@/shared/api/mail/config";
import { psql, SEED, signedInClient } from "./helpers";
import { PHONE_IN_TEXT } from "./pii-shape";

// 내 정보에서 이메일 바꾸기를 실제 DB·실제 메일 서버(로컬 Mailpit)로 한 바퀴 돈다(my-account INV-A7, 2026-12-03 — 확인 절차 없음).
// 이 시험은 개인정보 구역 수동 SQL manual/0044_email_no_confirm.sql 이 로컬 DB 에 적용돼 있어야 통과한다(사람이 적용한다).
// 메일 확인 화면 API: http://127.0.0.1:55324 (config.toml [local_smtp]). 보내는 포트 55325.

const MAILPIT = "http://127.0.0.1:55324";
const BYEOL_EMAIL = "byeolbit.fan@example.com";
const FAN = { userId: SEED.fanId, role: "fan" } as const;

type MailSummary = { ID: string; Subject: string };

async function mailsTo(address: string): Promise<MailSummary[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`);
  return ((await res.json()) as { messages: MailSummary[] }).messages;
}

async function mailText(id: string): Promise<string> {
  const res = await fetch(`${MAILPIT}/api/v1/message/${id}`);
  return ((await res.json()) as { Text: string }).Text;
}

function reset(): void {
  psql(`
    update public.profiles set nickname = '별빛' where id = '${SEED.fanId}';
    update pii.account_contacts set email = '${BYEOL_EMAIL}', pending_email = null, notify_kakao = true, notify_email = true where account_id = '${SEED.fanId}';
    delete from pii.email_verifications where account_id = '${SEED.fanId}';
  `);
}

beforeEach(reset);
afterAll(reset);

describe("INV-A7: 이메일을 바꾸면 바로 바뀌고, 예전 주소로 변경 안내가 한 통 간다", () => {
  it("INV-A7: 저장 → 확인된 이메일이 바로 새 주소 · 예전 주소 메일함에 변경 안내 한 통(새 주소는 적지 않음) · 새 주소로는 아무것도 가지 않는다", async () => {
    const to = `byeol.${Date.now()}@example.com`;
    const beforeMails = (await mailsTo(BYEOL_EMAIL)).length;
    const fan = await signedInClient("byeolbit_fan");
    const r = await saveAccount(
      {
        client: fan,
        viewer: FAN,
        getMailer: () => ({
          send: createMailSender(readMailConfig({ NODE_ENV: "test" })),
          appOrigin: "http://127.0.0.1:3311",
        }),
      },
      { nickname: "별빛", email: to, notifyKakao: true, notifyEmail: true },
    );
    expect(r).toEqual({ ok: true });

    const after = await fan.rpc("my_account");
    expect((after.data as { email: string; pending_email: string | null }[])[0]).toMatchObject({ email: to, pending_email: null });

    const oldMails = await mailsTo(BYEOL_EMAIL);
    expect(oldMails.length).toBe(beforeMails + 1);
    const text = await mailText(oldMails[0]!.ID);
    expect(text).toContain("이메일 주소가 변경되었습니다");
    expect(text).not.toContain(to);
    // INV-A8: 메일 본문에 번호·주소 꼴이 없다
    expect(text).not.toMatch(PHONE_IN_TEXT);
    expect(await mailsTo(to)).toHaveLength(0);
  });
});
