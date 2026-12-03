import { describe, expect, it } from "vitest";
import type { OutgoingMail } from "@/shared/api/mail/send";
import { saveAccount } from "./save-account";

const FAN = { userId: "00000000-0000-4000-a000-000000000001", role: "fan" } as const;
const VALID = { nickname: "별빛", email: "b@example.com", notifyKakao: true, notifyEmail: false };

type Reply = { data: unknown; error: { code: string } | null };

function fakeRpc(replies: Record<string, Reply>) {
  const calls: { fn: string; args: unknown }[] = [];
  return {
    calls,
    client: {
      rpc: async (fn: string, args: unknown) => {
        calls.push({ fn, args });
        return replies[fn] ?? { data: null, error: { code: "XXXXX" } };
      },
    } as never,
  };
}

/** 저장 전에 읽는 예전 주소(my_account) — 기본은 old@example.com, 새 주소는 VALID 의 b@example.com */
const BEFORE: Reply = { data: [{ email: "old@example.com", nickname: "별빛", login_id: "byeolbit", pending_email: null }], error: null };

function setup(o: { update?: Reply; before?: Reply; instant?: Reply; mailFails?: boolean } = {}) {
  const session = fakeRpc({
    my_account: o.before ?? BEFORE,
    update_my_account: o.update ?? { data: true, error: null },
    set_notification_instant: o.instant ?? { data: true, error: null },
  });
  const sent: OutgoingMail[] = [];
  let mailerReads = 0;
  const deps = {
    client: session.client,
    viewer: FAN as { userId: string; role: "fan" | "creator" | "operator" },
    getMailer: () => {
      mailerReads += 1;
      return {
        appOrigin: "http://127.0.0.1:3311",
        send: async (m: OutgoingMail) => {
          if (o.mailFails) throw new Error("smtp down");
          sent.push(m);
        },
      };
    },
  };
  return { session, sent, deps, mailerReads: () => mailerReads };
}

const UPDATE_ARGS = { fn: "update_my_account", args: { p_nickname: "별빛", p_email: "b@example.com", p_notify_kakao: true, p_notify_email: false } };
const READ = { fn: "my_account", args: undefined };

describe("내 정보 저장", () => {
  it("INV-A3 S3b: 본문의 사람 ID·아이디·역할·번호는 DB 에 넘기지 않는다 — 네 칸만 넘긴다", async () => {
    const t = setup({ update: { data: false, error: null } });
    const r = await saveAccount(t.deps, {
      ...VALID,
      userId: "00000000-0000-4000-a000-000000000002",
      p_account_id: "x",
      loginId: "hacked",
      role: "creator",
      phone: "01099998888",
    });
    expect(r).toEqual({ ok: true });
    expect(t.session.calls).toEqual([READ, UPDATE_ARGS]);
  });

  it("INV-A3 S3c: 로그인하지 않았으면 401, DB 를 부르지 않는다", async () => {
    const t = setup();
    expect(await saveAccount({ ...t.deps, viewer: null }, VALID)).toMatchObject({ ok: false, status: 401 });
    expect(t.session.calls).toEqual([]);
  });

  it.each([
    ["닉네임 13자", { ...VALID, nickname: "가나다라마바사아자차카타파" }],
    ["공백뿐인 닉네임", { ...VALID, nickname: "   " }],
    ["이메일 abc", { ...VALID, email: "abc" }],
    ["255자 이메일", { ...VALID, email: `${"a".repeat(243)}@example.com` }],
    ["쉼표가 든 주소", { ...VALID, email: "a,b@example.com" }],
    ["꺾쇠가 든 주소", { ...VALID, email: "a<b>@example.com" }],
    ["알림이 글자", { ...VALID, notifyKakao: "true" }],
    ["칸 빠짐", { nickname: "별빛" }],
    ["본문 없음", null],
  ])("INV-A5 S5: %s 이면 400, DB 를 부르지 않는다", async (_label, body) => {
    const t = setup();
    expect(await saveAccount(t.deps, body)).toMatchObject({ ok: false, status: 400 });
    expect(t.session.calls).toEqual([]);
  });

  it("INV-A5: 12자 닉네임·이모지는 코드 포인트로 센다, 앞뒤 공백은 빼고 넘긴다", async () => {
    const t = setup({ update: { data: false, error: null } });
    await saveAccount(t.deps, { ...VALID, nickname: " 🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟 ", email: " b@example.com " });
    expect(t.session.calls.find((c) => c.fn === "update_my_account")!.args).toMatchObject({ p_nickname: "🌟".repeat(12), p_email: "b@example.com" });
  });

  it("INV-A5: DB 가 입력을 거부하면 400", async () => {
    const t = setup({ update: { data: null, error: { code: "22023" } } });
    expect(await saveAccount(t.deps, VALID)).toMatchObject({ ok: false, status: 400 });
  });

  it("INV-U13 (실패경로): DB 가 같은 닉네임이 있다고 하면(FKU04) 닉네임 칸 「이미 사용 중인 닉네임」 409", async () => {
    const t = setup({ update: { data: null, error: { code: "FKU04" } } });
    expect(await saveAccount(t.deps, VALID)).toEqual({ ok: false, status: 409, field: "nickname", message: "이미 사용 중인 닉네임입니다." });
    expect(t.sent).toEqual([]);
  });

  it("INV-U13 (실패경로): 닉네임 필터(FKU05~07)는 닉네임 칸 400, 보이지 않는 글자는 DB 를 부르기 전에 닉네임 칸 400", async () => {
    for (const code of ["FKU05", "FKU06", "FKU07"]) {
      const t = setup({ update: { data: null, error: { code } } });
      expect(await saveAccount(t.deps, VALID)).toMatchObject({ ok: false, status: 400, field: "nickname" });
    }
    const t = setup();
    expect(await saveAccount(t.deps, { ...VALID, nickname: "별\u200b빛" })).toMatchObject({ ok: false, status: 400, field: "nickname" });
    expect(t.session.calls).toEqual([]);
  });

  it("INV-A7 (2026-12-03): 이메일이 바뀌면 바로 저장되고, 예전 주소로 변경 안내 한 통 — 새 주소는 본문에 없고 새 주소로는 보내지 않는다", async () => {
    const t = setup();
    expect(await saveAccount(t.deps, VALID)).toEqual({ ok: true });
    expect(t.session.calls).toEqual([READ, UPDATE_ARGS]);
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]!.to).toBe("old@example.com");
    expect(t.sent[0]!.subject).toBe("[팬꾹] 이메일 주소가 변경되었습니다");
    expect(t.sent[0]!.text).not.toContain("b@example.com");
    expect(t.sent[0]!.text).not.toContain("/me/email/confirm");
  });

  it("INV-A7: 이메일이 그대로면(DB 가 false) 메일을 보내지 않고 메일 설정도 읽지 않는다", async () => {
    const t = setup({ update: { data: false, error: null } });
    await saveAccount(t.deps, VALID);
    expect(t.sent).toEqual([]);
    expect(t.mailerReads()).toBe(0);
  });

  it("INV-A7 (실패경로): 예전 주소가 없거나 못 읽으면 안내만 건너뛰고 저장은 된다", async () => {
    for (const before of [
      { data: [{ email: null, nickname: "별빛" }], error: null },
      { data: null, error: { code: "XX000" } },
      { data: [{ email: 1 }], error: null },
    ]) {
      const t = setup({ before });
      expect(await saveAccount(t.deps, VALID)).toEqual({ ok: true });
      expect(t.sent).toEqual([]);
    }
  });

  it("INV-A7 (실패경로): 변경 안내 메일이 실패해도 저장은 된 것으로 돌려준다", async () => {
    const t = setup({ mailFails: true });
    expect(await saveAccount(t.deps, VALID)).toEqual({ ok: true });
  });

  it("크리에이터 계정은 403, DB 를 부르지 않는다(크리에이터 설정은 따로)", async () => {
    const t = setup();
    expect(await saveAccount({ ...t.deps, viewer: { userId: FAN.userId, role: "creator" } }, VALID)).toMatchObject({ ok: false, status: 403 });
    expect(t.session.calls).toEqual([]);
  });

  it("INV-A8 S8: 저장 단계에서 한도에 걸리면 429, 메일을 보내지 않는다", async () => {
    const t = setup({ update: { data: null, error: { code: "FK429" } } });
    expect(await saveAccount(t.deps, VALID)).toMatchObject({ ok: false, status: 429 });
    expect(t.sent).toEqual([]);
  });

  it("INV-A11·INV-NB5: 「바로 받기」가 있으면 계정 저장 뒤 set_notification_instant 에 그 값 하나만 넘긴다", async () => {
    const t = setup({ update: { data: false, error: null } });
    expect(await saveAccount(t.deps, { ...VALID, notifyInstant: true, p_account_id: "x" })).toEqual({ ok: true });
    expect(t.session.calls).toEqual([READ, UPDATE_ARGS, { fn: "set_notification_instant", args: { p_instant: true } }]);
  });

  it("INV-NB5: 「바로 받기」 칸이 없으면 부르지 않는다, 참·거짓이 아니면 400 이고 DB 를 부르지 않는다", async () => {
    const t = setup({ update: { data: false, error: null } });
    await saveAccount(t.deps, VALID);
    expect(t.session.calls.map((c) => c.fn)).toEqual(["my_account", "update_my_account"]);
    const bad = setup();
    expect(await saveAccount(bad.deps, { ...VALID, notifyInstant: "on" })).toMatchObject({ ok: false, status: 400 });
    expect(bad.session.calls).toEqual([]);
  });

  it("INV-NB5 (실패경로): 계정 저장이 실패하면 「바로 받기」는 부르지 않는다", async () => {
    const t = setup({ update: { data: null, error: { code: "22023" } } });
    await saveAccount(t.deps, { ...VALID, notifyInstant: true });
    expect(t.session.calls.map((c) => c.fn)).toEqual(["my_account", "update_my_account"]);
  });

  it("INV-NB5 (실패경로): 「바로 받기」 저장이 로그인 없음이면 401, 알 수 없는 오류는 던진다", async () => {
    const t = setup({ update: { data: false, error: null }, instant: { data: null, error: { code: "42501" } } });
    expect(await saveAccount(t.deps, { ...VALID, notifyInstant: false })).toMatchObject({ ok: false, status: 401 });
    const u = setup({ update: { data: false, error: null }, instant: { data: null, error: { code: "XX001" } } });
    await expect(saveAccount(u.deps, { ...VALID, notifyInstant: false })).rejects.toThrow(/XX001/);
  });

  it("알 수 없는 DB 오류는 던진다", async () => {
    const t = setup({ update: { data: null, error: { code: "XX000" } } });
    await expect(saveAccount(t.deps, VALID)).rejects.toThrow(/XX000/);
  });
});
