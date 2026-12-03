import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { anonClient, psql, SEED, signedInClient } from "./helpers";

// 크리에이터 멈춤 기록 (creator-verification INV-V23) — 실제 로컬 DB 로.
// 쓰기는 로그인한 크리에이터 자신으로만, 한 시간 한도, 주소 원문 없이 코드만. 읽기는 운영자만.

const clear = () => psql(`delete from public.creator_signup_stops where account_id = '${SEED.creatorProfileId}'`);
const count = () => Number(psql(`select count(*) from public.creator_signup_stops where account_id = '${SEED.creatorProfileId}'`).trim());
const limit = () => Number(psql("select public.creator_signup_stop_hourly_limit()").trim());

describe("INV-V23: 크리에이터 멈춤 기록", () => {
  beforeEach(clear);
  afterAll(clear);

  it("INV-V23 (S23): 크리에이터가 남기면 자기 계정으로 한 줄 — 나중에 하기는 코드 없이, 거절은 코드만", async () => {
    const haru = await signedInClient("haru_creator");
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "later_channel_made" })).error).toBeNull();
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "verify_refused", p_code: "FKV06" })).error).toBeNull();
    const rows = psql(`select event || ':' || coalesce(code, '-') from public.creator_signup_stops where account_id = '${SEED.creatorProfileId}' order by id`).trim().split("\n");
    expect(rows).toEqual(["later_channel_made:-", "verify_refused:fkv06"]);
  });

  it("INV-V23 (S23a, 실패경로): 팬·로그인하지 않음은 거부되고 줄이 없다", async () => {
    const fan = await signedInClient("byeolbit_fan");
    expect((await fan.rpc("record_creator_signup_stop", { p_event: "later_channel_new" })).error).not.toBeNull();
    expect((await anonClient().rpc("record_creator_signup_stop", { p_event: "later_channel_new" })).error).not.toBeNull();
    expect(Number(psql(`select count(*) from public.creator_signup_stops where account_id = '${SEED.fanId}'`).trim())).toBe(0);
  });

  it("INV-V23 (실패경로): 모르는 종류·꼴이 틀린 코드(주소 원문 등)는 거부한다", async () => {
    const haru = await signedInClient("haru_creator");
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "anything" })).error).not.toBeNull();
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "verify_refused", p_code: "https://www.youtube.com/@x" })).error).not.toBeNull();
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "verify_refused" })).error).not.toBeNull();
    expect(count()).toBe(0);
  });

  it("INV-V23 (S23a, 실패경로): 한 시간 한도를 넘긴 줄은 조용히 버린다", async () => {
    const haru = await signedInClient("haru_creator");
    const n = limit();
    psql(`insert into public.creator_signup_stops (account_id, event) select '${SEED.creatorProfileId}', 'later_channel_made' from generate_series(1, ${n - 1})`);
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "later_channel_made" })).error).toBeNull();
    expect(count()).toBe(n);
    expect((await haru.rpc("record_creator_signup_stop", { p_event: "later_channel_made" })).error).toBeNull();
    expect(count()).toBe(n);
  });

  it("INV-V23: 테이블은 직접 읽고 쓸 수 없고, 운영자 읽기 함수만 기록을 돌려준다", async () => {
    const haru = await signedInClient("haru_creator");
    await haru.rpc("record_creator_signup_stop", { p_event: "later_channel_new" });
    expect((await haru.from("creator_signup_stops").select("id")).data ?? []).toEqual([]);
    expect((await haru.from("creator_signup_stops").insert({ account_id: SEED.creatorProfileId, event: "later_channel_new" })).error).not.toBeNull();
    const notOperator = await haru.rpc("admin_creator_signup_stops", { p_account_id: SEED.creatorProfileId });
    expect(notOperator.data ?? []).toEqual([]);
    const operator = await signedInClient("fankkuk_admin");
    const seen = await operator.rpc("admin_creator_signup_stops", { p_account_id: SEED.creatorProfileId });
    expect((seen.data as { event: string }[]).map((r) => r.event)).toEqual(["later_channel_new"]);
  });
});
