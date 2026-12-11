import { describe, expect, it } from "vitest";
import { readMyCreatorSettings } from "./my-creator-settings";

// 크리에이터 설정 읽기 — 알림 받는 방법은 여기서 읽지 않는다(2026-12-11, entities/notification 의 readMyNotificationSettings — notification-preferences INV-NP4).

const SETTINGS = { name: "하루", intro: "", searchable: true, tag_ids: [], custom_tag: null, fan_name: null, personal_color: null };
const ACCOUNT = { notify_kakao: true, notify_email: false, phone_masked: "010-****-1234" };

type Reply = { data: unknown; error: { code: string } | null };

function fake(account: Reply) {
  const calls: { fn: string; args: unknown }[] = [];
  const replies: Record<string, Reply> = { my_creator_settings: { data: [SETTINGS], error: null }, my_account: account };
  const client = {
    rpc: async (fn: string, args?: unknown) => {
      calls.push({ fn, args });
      return replies[fn] ?? { data: null, error: { code: "XXXXX" } };
    },
  } as never;
  return { calls, client };
}

describe("크리에이터 설정 읽기", () => {
  it("공개 정보와 가린 휴대폰 번호만 읽는다 — 옛 알림 칸·「바로 받기」는 읽지 않는다(notification-preferences INV-NP3)", async () => {
    const f = fake({ data: [ACCOUNT], error: null });
    const r = await readMyCreatorSettings(f.client);
    expect(r).toMatchObject({ publicName: "하루", phoneMasked: "010-****-1234" });
    expect(r).not.toHaveProperty("notify");
    expect(f.calls.map((c) => c.fn).sort()).toEqual(["my_account", "my_creator_settings"]);
  });

  it("(실패경로) 계정 정보를 못 읽으면 던진다", async () => {
    await expect(readMyCreatorSettings(fake({ data: null, error: { code: "42883" } }).client)).rejects.toThrow(/42883/);
  });
});
