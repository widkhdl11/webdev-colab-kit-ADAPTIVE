import { describe, expect, it } from "vitest";
import { rawNotifySettings } from "../../../../tests/notify-settings-fixture";
import { toNotificationSettings } from "@/entities/notification/model/notification-settings";
import { saveNotifySettings } from "./save-notify-settings";

// 알림 수신 설정 저장 경로(notification-preferences INV-NP1) — 앱 서버는 사람과 꼴만 거르고 DB 저장 함수에 그대로 넘긴다.
// 끌 수 없는 알림 거부·키 목록은 DB 가 한다 — 실제 DB 로는 tests/integration/notify-settings-route.integration.test.ts.

type Reply = { data: unknown; error: { code: string } | null };
function fake(reply: Reply = { data: rawNotifySettings(), error: null }) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return reply;
    },
  } as never;
  return { calls, client };
}
const FAN = { userId: "00000000-0000-4000-a000-000000000001", role: "fan" } as const;
const BODY = { channels: { progress: "email" }, items: { shipped: false } };

describe("알림 설정 저장 (INV-NP1)", () => {
  it("INV-NP1: 받는 방법·스위치만 save_my_notification_settings 에 넘긴다 — 본문의 계정 ID 는 넘기지 않는다", async () => {
    const f = fake();
    const r = await saveNotifySettings({ client: f.client, viewer: FAN }, { ...BODY, accountId: "x", p_account_id: "y" });
    expect(r.ok).toBe(true);
    // 응답 본문(wire)은 DB 모양 그대로 — 브라우저가 같은 함수로 다시 읽을 수 있어야 한다
    expect(r.ok && toNotificationSettings(r.wire)).toEqual(r.ok && r.settings);
    expect(f.calls).toEqual([{ fn: "save_my_notification_settings", args: { p_channels: { progress: "email" }, p_items: { shipped: false } } }]);
  });

  it("INV-NP1 (실패경로): 로그인하지 않았으면 401, 운영자면 403 — DB 를 부르지 않는다", async () => {
    const f = fake();
    expect(await saveNotifySettings({ client: f.client, viewer: null }, BODY)).toMatchObject({ ok: false, status: 401 });
    expect(await saveNotifySettings({ client: f.client, viewer: { userId: "o", role: "operator" } }, BODY)).toMatchObject({ ok: false, status: 403 });
    expect(f.calls).toEqual([]);
  });

  it("INV-NP1 (실패경로): 받는 방법이 세 값 밖이거나 켬/끔이 아니면 400, DB 를 부르지 않는다", async () => {
    for (const body of [{ channels: { progress: "sms" }, items: {} }, { channels: {}, items: { shipped: "off" } }, { channels: { marketing: "email" }, items: {} }, null]) {
      const f = fake();
      expect(await saveNotifySettings({ client: f.client, viewer: FAN }, body)).toMatchObject({ ok: false, status: 400 });
      expect(f.calls).toEqual([]);
    }
  });

  it("INV-NP1 (실패경로): 스위치 키가 32개를 넘으면 400, DB 를 부르지 않는다 — 32개까지는 넘긴다", async () => {
    const keys = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, true]));
    const over = fake();
    expect(await saveNotifySettings({ client: over.client, viewer: FAN }, { channels: {}, items: keys(33) })).toMatchObject({ ok: false, status: 400 });
    expect(over.calls).toEqual([]);
    const at = fake();
    expect(await saveNotifySettings({ client: at.client, viewer: FAN }, { channels: {}, items: keys(32) })).toMatchObject({ ok: true });
    expect(at.calls).toHaveLength(1);
  });

  it("INV-NP1 (실패경로): DB 가 끌 수 없는 알림 끄기(42501)·모르는 키(22023)를 거부하면 400 「저장하지 못했습니다」, 알 수 없는 오류는 던진다", async () => {
    for (const code of ["42501", "22023"]) {
      expect(await saveNotifySettings({ client: fake({ data: null, error: { code } }).client, viewer: FAN }, BODY)).toEqual({
        ok: false,
        status: 400,
        message: "저장하지 못했습니다. 다시 시도해 주세요.",
      });
    }
    await expect(saveNotifySettings({ client: fake({ data: null, error: { code: "XX000" } }).client, viewer: FAN }, BODY)).rejects.toThrow(/XX000/);
  });
});
