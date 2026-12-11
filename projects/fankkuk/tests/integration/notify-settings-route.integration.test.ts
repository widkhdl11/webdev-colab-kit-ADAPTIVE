import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toNotificationSettings } from "@/entities/notification/model/notification-settings";
import { anonClient, psql, SEED, signedInClient } from "./helpers";

// 알림 수신 설정 저장 라우트(/api/me/notifications — notification-preferences INV-NP1)를 실제로 부른다.
// 바꾸는 것은 요청 쿠키로 세션 클라이언트를 만드는 자리 하나(시험 계정으로 로그인한 클라이언트를 넣는다). 같은 사이트 검사·사람 확인·DB 함수는 실제 코드와 로컬 DB 가 한다.

const ctx = vi.hoisted(() => ({ client: null as SupabaseClient | null }));
vi.mock("@/shared/api/supabase/server", () => ({
  createRequestSupabase: async () => {
    if (!ctx.client) throw new Error("시험이 요청 클라이언트를 정하지 않았다");
    return ctx.client;
  },
}));

const { POST } = await import("@/app/api/me/notifications/route");

const SITE = "http://127.0.0.1:3311";
const CHANNEL_PREFS = "public.notification_channel_prefs";
const ITEM_PREFS = "public.notification_item_prefs";
const FAN = SEED.fanId;
const OTHER_FAN = SEED.otherFanId;
const HARU = SEED.creatorProfileId;
const ACCOUNTS = [FAN, OTHER_FAN, HARU].map((a) => `'${a}'`).join(",");

function clearPrefs(): void {
  ctx.client = null;
  psql(`delete from ${CHANNEL_PREFS} where account_id in (${ACCOUNTS})`);
  psql(`delete from ${ITEM_PREFS} where account_id in (${ACCOUNTS})`);
}
// 앞뒤 모두 비운다 — 화면 확인 등으로 시험 계정에 설정 줄이 남아 있어도 같은 결과가 나오게
beforeEach(clearPrefs);
afterEach(clearPrefs);

async function call(body: unknown, origin = SITE) {
  const res = await POST(
    new NextRequest(`${SITE}/api/me/notifications`, { method: "POST", headers: { origin, host: "127.0.0.1:3311", "content-type": "application/json" }, body: JSON.stringify(body) }),
  );
  return { status: res.status, cache: res.headers.get("cache-control"), body: (await res.json()) as Record<string, unknown> };
}
const rowsOf = (account: string) =>
  psql(
    `select coalesce((select string_agg(category || '=' || channel, ',' order by category) from ${CHANNEL_PREFS} where account_id = '${account}'), '') || '|' ||
            coalesce((select string_agg(item_key || '=' || enabled, ',' order by item_key) from ${ITEM_PREFS} where account_id = '${account}'), '')`,
  );

describe("알림 설정 저장 라우트 (INV-NP1)", () => {
  it("INV-NP1: 로그인한 본인 값만 바뀐다 — 본문에 다른 계정 ID 를 넣어도 무시되고, 저장 뒤 설정을 돌려준다", async () => {
    ctx.client = await signedInClient("byeolbit_fan");
    const r = await call({ channels: { progress: "email" }, items: { shipped: false }, accountId: OTHER_FAN, p_account_id: OTHER_FAN });
    expect(r.status).toBe(200);
    expect(r.cache).toBe("no-store");
    expect(rowsOf(FAN)).toBe("progress=email|shipped=false");
    expect(rowsOf(OTHER_FAN)).toBe("|");
    // 응답은 브라우저가 읽는 꼴 그대로여야 한다 — 화면은 같은 함수로 읽어 새 기준으로 삼는다
    const settings = toNotificationSettings(r.body.settings);
    expect(settings).not.toBeNull();
    expect(settings!.channels.progress).toBe("email");
    expect(settings!.items.find((i) => i.key === "shipped")?.enabled).toBe(false);
  });

  it("INV-NP1 (실패경로): 끌 수 없는 알림을 끄는 요청은 거부되고 값은 그대로 — 같은 요청의 다른 값도 저장되지 않는다", async () => {
    ctx.client = await signedInClient("haru_creator");
    expect((await call({ channels: { request: "kakao" }, items: { hold: false } })).status).toBe(200);
    const before = rowsOf(HARU);
    const r = await call({ channels: { request: "none" }, items: { approval_request: false, hold: true } });
    expect(r.status).toBe(400);
    expect(r.body.message).toBe("저장하지 못했습니다. 다시 시도해 주세요.");
    expect(rowsOf(HARU)).toBe(before);
    expect(before).toBe("request=kakao|hold=false");
    ctx.client = await signedInClient("byeolbit_fan");
    expect((await call({ channels: {}, items: { difference_due: false } })).status).toBe(400);
    expect(rowsOf(FAN)).toBe("|");
  });

  it("INV-NP1 (실패경로): 로그인하지 않았으면 401, 다른 사이트에서 온 요청은 403 — 아무것도 저장되지 않는다", async () => {
    ctx.client = anonClient();
    expect((await call({ channels: { progress: "none" }, items: {} })).status).toBe(401);
    ctx.client = await signedInClient("byeolbit_fan");
    expect((await call({ channels: { progress: "none" }, items: {} }, "https://evil.example")).status).toBe(403);
    expect(rowsOf(FAN)).toBe("|");
  });
});
