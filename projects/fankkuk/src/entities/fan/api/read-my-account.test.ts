import { describe, expect, it } from "vitest";
import { readMyAccount } from "./read-my-account";

// 내 정보 읽기 — my_account 한 줄(알림 받는 방법은 entities/notification 이 따로 읽는다).

const ROW = {
  login_id: "byeolbit_fan",
  nickname: "별빛",
  email: null,
  pending_email: null,
  phone_masked: null,
  notify_kakao: true,
  notify_email: true,
};

type Reply = { data: unknown; error: { code: string } | null };

function fake(replies: Record<string, Reply>) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args?: unknown) => {
      calls.push({ fn, args });
      return replies[fn] ?? { data: null, error: { code: "XXXXX" } };
    },
  } as never;
  return { calls, client };
}

describe("내 정보 읽기", () => {
  it("my_account 한 줄만 인자 없이 읽는다 — 옛 알림 칸·「바로 받기」는 읽지 않는다(notification-preferences INV-NP3)", async () => {
    const f = fake({ my_account: { data: [ROW], error: null } });
    expect(await readMyAccount(f.client)).toEqual({ loginId: "byeolbit_fan", nickname: "별빛", email: null, pendingEmail: null, phoneMasked: null });
    expect(f.calls).toEqual([{ fn: "my_account", args: undefined }]);
  });

  it("(실패경로) 못 읽으면 null", async () => {
    const f = fake({ my_account: { data: null, error: { code: "42501" } } });
    expect(await readMyAccount(f.client)).toBeNull();
  });
});
