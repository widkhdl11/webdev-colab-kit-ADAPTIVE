import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FOLLOWER_PAGE_SIZE } from "@/entities/fan/model/creator-fan-profile";
import { anonClient, deleteTestOrders, psql, signedInClient, TEST_ITEM_KINDS, whileSuspended } from "./helpers";

// 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 DB 함수(스펙 creator-fan-profile INV-CP1 ~ CP4, 시나리오 S1 ~ S6).
// 로컬 DB(supabase_db_fankkuk)에만 붙는다. 시험이 바꾸는 것: 시험 팔로우(시험이 넣은 것만 지운다)·시험 팬 한 명의 닉네임·소개·사진 경로(끝나면 되돌림).
// A = 크리에이터 모모(시드 팔로워는 별빛 한 명), B = 크리에이터 하루. 구름빵은 시드 팔로우가 없어서 모모만 팔로우하게 만들 수 있다.
// 대량 시험 팬(bulk_fan001~130)은 모두 하루를 팔로우하고 모모는 팔로우하지 않는다.

const MOMO = "00000000-0000-4000-b000-000000000002";
const HARU = "00000000-0000-4000-b000-000000000001";
const LONE_FAN = "00000000-0000-4000-a000-000000000003"; // 구름빵
const BYEOLBIT = "00000000-0000-4000-a000-000000000001"; // 별빛 — 모모·하루 둘 다 시드로 팔로우
const WITHDRAWN_FAN = "ffffffff-0000-4000-8000-000000000001";
const FAN = (n: number) => `00000000-0000-4000-a000-0000000c${String(n).padStart(4, "0")}`; // bulk_fan001~
const NOBODY = "6f1c2b9e-3d4a-4e5f-8a7b-0c1d2e3f4a5b";

const PROFILE_COLUMNS = ["bg_path", "id", "intro", "joined_on", "nickname", "photo_path"];
const ROW_COLUMNS = ["id", "nickname", "photo_path"];
// 기대값을 직접 셀 때 쓰는 조건 — 지금 활동 중인 팬 계정
const ACTIVE = "p.role = 'fan' and p.withdrawn_at is null and not public.account_suspended(p.id)";

const laid = new Set<string>();
let loneBackup = "";

function follow(fanId: string, creatorId: string): void {
  const out = psql(
    `begin; set local session_replication_role = replica;
     insert into public.follows (fan_id, creator_id) values ('${fanId}', '${creatorId}') on conflict do nothing returning 1; commit;`,
  );
  if (out.split("\n").includes("1")) laid.add(`${fanId}|${creatorId}`);
}
function unfollow(fanId: string, creatorId: string): void {
  psql(`delete from public.follows where fan_id = '${fanId}' and creator_id = '${creatorId}'`);
  laid.delete(`${fanId}|${creatorId}`);
}
let seq = 0;
/** 시험 주문 한 건 — 시험 선물 이름이라 deleteTestOrders 가 지운다. */
function gift(fanId: string, creatorId: string): void {
  seq += 1;
  psql(
    `begin; set local session_replication_role = replica;
     insert into public.orders (order_no, fan_id, creator_id, item_kind, has_electronics_or_metal, status, registered_at)
     values ('FC-CP${Date.now().toString(36).slice(-5).toUpperCase()}${seq.toString(36).toUpperCase()}', '${fanId}', '${creatorId}', '${TEST_ITEM_KINDS[1]}', false, 'registered', now() - interval '1 day'); commit;`,
  );
}
function clearFollows(): void {
  deleteTestOrders();
  for (const pair of laid) {
    const [fanId, creatorId] = pair.split("|");
    psql(`delete from public.follows where fan_id = '${fanId}' and creator_id = '${creatorId}'`);
  }
  laid.clear();
}

const MOMO_ACCOUNT = "00000000-0000-4000-a000-000000000012"; // 모모 크리에이터의 계정(profiles) id

/** 모모 계정을 잠시 탈퇴 상태로 — 세션은 미리 받아 둔 채(탈퇴 직전에 로그인한 사람이 부르는 경우). 끝나면 되돌린다. */
async function whileMomoWithdrawn(run: () => Promise<void>): Promise<void> {
  psql(`update public.profiles set withdrawn_at = now() where id = '${MOMO_ACCOUNT}'`);
  try {
    await run();
  } finally {
    psql(`update public.profiles set withdrawn_at = null where id = '${MOMO_ACCOUNT}'`);
  }
}

type Profile = Record<string, unknown>;
type Page = { total: number; fans: Array<Record<string, unknown>> };

async function readProfile(loginId: string, fanId: string): Promise<{ data: Profile[] | null; error: { code?: string } | null }> {
  const client = await signedInClient(loginId);
  const { data, error } = await client.rpc("creator_fan_profile", { p_fan: fanId });
  return { data: data as Profile[] | null, error };
}
async function readPage(loginId: string, args: { q?: string | null; sort?: string; page?: number }): Promise<Page> {
  const client = await signedInClient(loginId);
  const { data, error } = await client.rpc("my_follower_fans_page", {
    p_q: args.q ?? null,
    p_sort: args.sort ?? "gifts",
    p_page: args.page ?? 1,
  });
  expect(error).toBeNull();
  return data as Page;
}
async function allPages(loginId: string, args: { q?: string | null; sort?: string } = {}): Promise<Page["fans"]> {
  const out: Page["fans"] = [];
  for (let page = 1; page < 50; page += 1) {
    const got = await readPage(loginId, { ...args, page });
    if (got.fans.length === 0) break;
    out.push(...got.fans);
  }
  return out;
}

beforeAll(() => {
  clearFollows();
  loneBackup = psql(
    `select coalesce(nickname, '') || '|' || coalesce(fan_intro, '') || '|' || coalesce(fan_photo_path, '') || '|' || coalesce(fan_bg_path, '') from public.profiles where id = '${LONE_FAN}'`,
  );
  psql(
    `update public.profiles set fan_intro = '시험 소개', fan_photo_path = '${LONE_FAN}/photo-it.webp', fan_bg_path = '${LONE_FAN}/bg-it.webp' where id = '${LONE_FAN}'`,
  );
});
afterAll(() => {
  clearFollows();
  const [nickname, intro, photo, bg] = loneBackup.split("|");
  const lit = (v: string | undefined) => (v ? `'${v.replace(/'/g, "''")}'` : "null");
  psql(
    `update public.profiles set nickname = ${lit(nickname)}, fan_intro = '${(intro ?? "").replace(/'/g, "''")}', fan_photo_path = ${lit(photo)}, fan_bg_path = ${lit(bg)} where id = '${LONE_FAN}'`,
  );
});

describe("INV-CP1 · CP2: 팬 한 명의 프로필은 그 팬이 팔로우한 크리에이터에게만, 칸은 여섯", () => {
  it("INV-CP1 · CP2 (S1): 구름빵이 모모를 팔로우하면 모모가 읽을 때 한 행, 칸 이름은 정확히 여섯", async () => {
    follow(LONE_FAN, MOMO);
    const { data, error } = await readProfile("momo_creator", LONE_FAN);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const row = data![0]!;
    expect(Object.keys(row).sort()).toEqual(PROFILE_COLUMNS); // 이메일·휴대폰·아이디가 섞이면 여기서 걸린다
    expect(row.id).toBe(LONE_FAN);
    expect(row.intro).toBe("시험 소개");
    expect(row.photo_path).toBe(`${LONE_FAN}/photo-it.webp`);
    expect(row.bg_path).toBe(`${LONE_FAN}/bg-it.webp`);
  });

  it("INV-CP2 (S1): 가입일은 서울 날짜 — UTC 로 전날 15시 이후 가입이면 서울 날짜는 다음 날", async () => {
    follow(LONE_FAN, MOMO);
    const created = psql(`select created_at from public.profiles where id = '${LONE_FAN}'`);
    psql(`update public.profiles set created_at = '2026-03-01 16:30:00+00' where id = '${LONE_FAN}'`);
    try {
      const { data } = await readProfile("momo_creator", LONE_FAN);
      expect(data![0]!.joined_on).toBe("2026-03-02");
    } finally {
      psql(`update public.profiles set created_at = '${created}' where id = '${LONE_FAN}'`);
    }
  });

  it("INV-CP1 (S2, 실패경로): 로그인하지 않은 키는 실행 권한이 없다", async () => {
    const { error } = await anonClient().rpc("creator_fan_profile", { p_fan: LONE_FAN });
    expect(error?.code).toBe("42501");
  });

  it("INV-CP1 (S2, 실패경로): 다른 팬(달토끼) · 팔로우받지 않은 크리에이터(하루) · 직원 · 대표는 모두 빈 결과", async () => {
    follow(LONE_FAN, MOMO);
    expect(psql(`select count(*) from public.follows where fan_id = '${LONE_FAN}' and creator_id = '${HARU}'`)).toBe("0");
    for (const who of ["daltokki_fan", "haru_creator", "fankkuk_staff", "fankkuk_admin"]) {
      const { data, error } = await readProfile(who, LONE_FAN);
      expect(error, who).toBeNull();
      expect(data, who).toEqual([]);
    }
  });

  it("INV-CP1 (S3, 실패경로): 팔로우를 끊은 뒤 · 이용 정지 · 탈퇴 · 없는 id 는 모두 같은 빈 결과", async () => {
    follow(LONE_FAN, MOMO);
    unfollow(LONE_FAN, MOMO);
    const results: unknown[] = [];
    results.push(await readProfile("momo_creator", LONE_FAN));

    follow(LONE_FAN, MOMO);
    await whileSuspended(LONE_FAN, async () => {
      results.push(await readProfile("momo_creator", LONE_FAN));
    });
    expect((await readProfile("momo_creator", LONE_FAN)).data).toHaveLength(1); // 정지를 풀면 다시 보인다 — 정지 조건 하나로 빈 결과였음

    follow(WITHDRAWN_FAN, MOMO);
    expect(psql(`select withdrawn_at is not null from public.profiles where id = '${WITHDRAWN_FAN}'`)).toBe("t");
    results.push(await readProfile("momo_creator", WITHDRAWN_FAN));
    results.push(await readProfile("momo_creator", NOBODY));

    for (const r of results) expect(r).toEqual({ data: [], error: null });
  });

  it("INV-CP1 (실패경로): 이용 정지된 크리에이터는 세션이 남아 있어도 빈 결과", async () => {
    follow(LONE_FAN, MOMO);
    await whileSuspended("00000000-0000-4000-a000-000000000012", async () => {
      expect((await readProfile("momo_creator", LONE_FAN)).data).toEqual([]);
    });
  });

  it("INV-CP1 (실패경로): 탈퇴한 크리에이터는 세션이 남아 있어도 빈 결과", async () => {
    follow(LONE_FAN, MOMO);
    const client = await signedInClient("momo_creator");
    expect((await client.rpc("creator_fan_profile", { p_fan: LONE_FAN })).data).toHaveLength(1); // 대조: 탈퇴 전에는 보인다
    await whileMomoWithdrawn(async () => {
      expect(await client.rpc("creator_fan_profile", { p_fan: LONE_FAN })).toMatchObject({ data: [], error: null });
    });
  });
});

describe("INV-CP3: 팔로워 전체 목록은 로그인한 크리에이터 본인의 것만, 한 쪽 20명", () => {
  it("INV-CP3 (S4): 팔로워 45명이면 1쪽 20명 · 3쪽 5명 · 전체 45, 세 쪽을 합치면 45명이 한 번씩", async () => {
    const seeded = Number(
      psql(
        `select count(*) from public.follows f join public.profiles p on p.id = f.fan_id
         where f.creator_id = '${MOMO}' and p.role = 'fan' and p.withdrawn_at is null and not public.account_suspended(p.id)`,
      ),
    );
    for (let n = 1; n <= 45 - seeded; n += 1) follow(FAN(n), MOMO);
    expect(FOLLOWER_PAGE_SIZE).toBe(20);
    for (const sort of ["gifts", "name"]) {
      const p1 = await readPage("momo_creator", { sort, page: 1 });
      const p2 = await readPage("momo_creator", { sort, page: 2 });
      const p3 = await readPage("momo_creator", { sort, page: 3 });
      const p4 = await readPage("momo_creator", { sort, page: 4 });
      expect([p1.total, p2.total, p3.total]).toEqual([45, 45, 45]);
      expect([p1.fans.length, p2.fans.length, p3.fans.length, p4.fans.length]).toEqual([20, 20, 5, 0]);
      const ids = [...p1.fans, ...p2.fans, ...p3.fans].map((f) => f.id);
      expect(new Set(ids).size).toBe(45);
    }
  });

  it("INV-CP3 (S4): 선물 많은 순 — 나에게 보낸 세는 선물이 많은 팬이 앞, 같은 횟수끼리는 닉네임 → id 순, 횟수는 돌려주지 않는다", async () => {
    for (let n = 1; n <= 5; n += 1) follow(FAN(n), MOMO);
    gift(FAN(5), MOMO);
    gift(FAN(5), MOMO);
    gift(FAN(4), MOMO);
    gift(FAN(4), HARU); // 다른 크리에이터에게 보낸 선물은 세지 않는다
    gift(FAN(4), HARU);
    gift(FAN(3), MOMO);
    const fans = await allPages("momo_creator", { sort: "gifts" });
    expect(fans[0]!.id).toBe(FAN(5));
    const ones = fans.slice(1, 3).map((f) => f.id);
    const oneOrder = psql(
      `select string_agg(id::text, ',' order by nickname, id) from public.profiles where id in ('${FAN(4)}', '${FAN(3)}')`,
    );
    expect(ones.join(",")).toBe(oneOrder);
    const zero = fans.slice(3).map((f) => f.id);
    const byName = psql(
      `select string_agg(p.id::text, ',' order by p.nickname, p.id) from public.follows f join public.profiles p on p.id = f.fan_id
       where f.creator_id = '${MOMO}' and p.id not in ('${FAN(5)}', '${FAN(4)}', '${FAN(3)}') and ${ACTIVE}`,
    );
    expect(zero.join(",")).toBe(byName);
    for (const f of fans) expect(Object.keys(f).sort()).toEqual(ROW_COLUMNS);
    deleteTestOrders();
  });

  it("INV-CP3: 닉네임순은 DB 기본 정렬(닉네임 → id)", async () => {
    for (let n = 1; n <= 5; n += 1) follow(FAN(n), MOMO);
    const fans = await allPages("momo_creator", { sort: "name" });
    const byName = psql(
      `select string_agg(p.id::text, ',' order by p.nickname, p.id) from public.follows f join public.profiles p on p.id = f.fan_id
       where f.creator_id = '${MOMO}' and ${ACTIVE}`,
    );
    expect(fans.map((f) => f.id).join(",")).toBe(byName);
  });

  it("INV-CP3 (S5, 실패경로): 하루로 부르면 모모만 팔로우하는 구름빵은 없다 — 인자로 크리에이터를 고를 길도 없다", async () => {
    follow(LONE_FAN, MOMO);
    const page = await readPage("haru_creator", {});
    const expected = Number(
      psql(
        `select count(*) from public.follows f join public.profiles p on p.id = f.fan_id
         where f.creator_id = '${HARU}' and p.role = 'fan' and p.withdrawn_at is null and not public.account_suspended(p.id)`,
      ),
    );
    expect(page.total).toBe(expected);
    const ids = (await allPages("haru_creator")).map((f) => f.id);
    expect(ids).toHaveLength(expected);
    expect(ids).not.toContain(LONE_FAN);
    const args = psql(`select pg_get_function_identity_arguments('public.my_follower_fans_page'::regproc)`);
    expect(args).toBe("p_q text, p_sort text, p_page integer");
  });

  it("INV-CP3 (S5, 실패경로): 정지·탈퇴 팬은 목록과 전체 수에서 빠진다, 줄의 칸 이름은 정확히 셋", async () => {
    follow(LONE_FAN, MOMO);
    follow(WITHDRAWN_FAN, MOMO);
    const before = await readPage("momo_creator", { sort: "name" });
    const beforeIds = (await allPages("momo_creator", { sort: "name" })).map((f) => f.id);
    expect(beforeIds).toContain(LONE_FAN);
    expect(beforeIds).not.toContain(WITHDRAWN_FAN);
    for (const f of before.fans) expect(Object.keys(f).sort()).toEqual(ROW_COLUMNS);
    expect(Object.keys(before).sort()).toEqual(["fans", "total"]);
    await whileSuspended(LONE_FAN, async () => {
      const during = await readPage("momo_creator", { sort: "name" });
      expect(during.total).toBe(before.total - 1);
      expect((await allPages("momo_creator", { sort: "name" })).map((f) => f.id)).not.toContain(LONE_FAN);
    });
  });

  it("INV-CP3 (실패경로): 로그인 안 함은 권한 거부, 팬·운영자·정지된 크리에이터는 0명", async () => {
    const { error } = await anonClient().rpc("my_follower_fans_page", { p_q: null, p_sort: "gifts", p_page: 1 });
    expect(error?.code).toBe("42501");
    for (const who of ["byeolbit_fan", "fankkuk_staff"]) {
      expect(await readPage(who, {}), who).toEqual({ total: 0, fans: [] });
    }
    await whileSuspended("00000000-0000-4000-a000-000000000012", async () => {
      expect(await readPage("momo_creator", {})).toEqual({ total: 0, fans: [] });
    });
  });

  it("INV-CP3 (실패경로): 탈퇴한 크리에이터는 세션이 남아 있어도 0명", async () => {
    follow(LONE_FAN, MOMO);
    const client = await signedInClient("momo_creator");
    const args = { p_q: null, p_sort: "gifts", p_page: 1 };
    expect(((await client.rpc("my_follower_fans_page", args)).data as Page).total).toBeGreaterThan(0); // 대조: 탈퇴 전에는 팔로워가 있다
    await whileMomoWithdrawn(async () => {
      expect(await client.rpc("my_follower_fans_page", args)).toMatchObject({ data: { total: 0, fans: [] }, error: null });
    });
  });

  it("INV-CP3 (실패경로): 찾을 닉네임이 13자 이상이거나 순서·쪽 값이 틀리면 오류(22023)", async () => {
    const client = await signedInClient("momo_creator");
    for (const args of [
      { p_q: "가".repeat(13), p_sort: "gifts", p_page: 1 },
      { p_q: null, p_sort: "recent", p_page: 1 },
      { p_q: null, p_sort: "gifts", p_page: 0 },
    ]) {
      const { error } = await client.rpc("my_follower_fans_page", args);
      expect(error?.code, JSON.stringify(args)).toBe("22023");
    }
  });
});

describe("INV-CP4: 찾기는 닉네임에 그 글자가 들어 있는지(대소문자 무시), % _ \\ 는 글자 그대로", () => {
  it("INV-CP4 (S6): 「별%」는 「별%」가 든 팬만, 「%」만 찾으면 「%」가 든 팬만, 앞뒤 공백은 뺀다", async () => {
    follow(LONE_FAN, MOMO);
    psql(`update public.profiles set nickname = '별%빵' where id = '${LONE_FAN}'`);
    const a = await readPage("momo_creator", { q: "별%" });
    expect(a.fans.map((f) => f.id)).toEqual([LONE_FAN]); // 별빛(「별」로 시작)은 나오지 않는다
    expect(a.total).toBe(1);
    const b = await readPage("momo_creator", { q: " % " });
    expect(b.fans.map((f) => f.id)).toEqual([LONE_FAN]);
    const c = await readPage("momo_creator", { q: "별" });
    const ids = c.fans.map((f) => f.id);
    expect(ids).toContain(BYEOLBIT);
    expect(ids).toContain(LONE_FAN);
    for (const f of c.fans) expect(String(f.nickname)).toContain("별");
  });

  it("INV-CP4 (S6): 「_」 와 「\\」 도 글자 그대로, 영문은 대소문자 무시, 빈 찾기는 전체", async () => {
    follow(LONE_FAN, MOMO);
    psql(`update public.profiles set nickname = 'Ab_\\c' where id = '${LONE_FAN}'`);
    expect((await readPage("momo_creator", { q: "_" })).fans.map((f) => f.id)).toEqual([LONE_FAN]);
    expect((await readPage("momo_creator", { q: "\\" })).fans.map((f) => f.id)).toEqual([LONE_FAN]);
    expect((await readPage("momo_creator", { q: "aB" })).fans.map((f) => f.id)).toEqual([LONE_FAN]);
    const all = await readPage("momo_creator", { q: "  " });
    expect(all.total).toBe((await readPage("momo_creator", { q: null })).total);
    expect(all.total).toBeGreaterThanOrEqual(2);
  });
});
