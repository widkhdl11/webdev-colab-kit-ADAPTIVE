import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FAN_PROFILE_VISIBLE_FROM } from "@/entities/fan/model/fan-profile-visibility";
import { FOLLOW_TOP_COUNT, FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { CURRENT } from "@/widgets/legal/model/legal-versions";
import { anonClient, deleteTestOrders, psql, signedInClient, TEST_ITEM_KINDS, whileSuspended } from "./helpers";

// 크리에이터 사이드바 「나를 팔로우한 팬」 DB 함수(스펙 sidebar-follow-autocomplete INV-FF1 · FF2 · FF3 · FF4 · FF7).
// 로컬 DB(supabase_db_fankkuk)에만 붙는다. 시험이 바꾸는 것: 시험 팔로우·시험 주문·대량 시험 팬 한 명의 사진 경로(끝나면 모두 되돌림).
// 로그인 키로 부르는 시험은 시험 메일이 있는 크리에이터 모모·하루로, 사람·순서·시행일 시험은 팔로워가 없는 크리에이터(재현9532)에
// 안쪽 함수로 기준 시각을 넣어 본다 — 공개 함수는 인자를 받지 않는다.

const MOMO = "00000000-0000-4000-b000-000000000002";
const BARE = "8e24fd4b-11be-453d-a30e-1203bd0a6b46"; // 재현9532 — 팔로워 0명
const FAN = (n: number) => `00000000-0000-4000-a000-0000000c00${String(n).padStart(2, "0")}`; // bulk_fan001~
const WITHDRAWN_FAN = "ffffffff-0000-4000-8000-000000000001";
const MOMO_PROFILE = "00000000-0000-4000-a000-000000000012"; // 크리에이터 모모의 계정 — 크리에이터가 다른 크리에이터를 팔로우한 경우
const LONE_FAN = "00000000-0000-4000-a000-000000000003"; // 구름빵 — 시드 팔로우 없음(하루를 팔로우하지 않는다)
const DALTOKKI = "daltokki_fan";
const ITEM = TEST_ITEM_KINDS[1];
const PHOTO = `${FAN(1)}/photo-it.webp`;

const laid = new Set<string>();
let seq = 0;

function follow(fanId: string, creatorId: string): void {
  const out = psql(
    `begin; set local session_replication_role = replica;
     insert into public.follows (fan_id, creator_id) values ('${fanId}', '${creatorId}') on conflict do nothing returning 1; commit;`,
  );
  if (out.split("\n").includes("1")) laid.add(`${fanId}|${creatorId}`);
}
function gift(fanId: string, creatorId: string, status: string, ago: string): void {
  seq += 1;
  psql(
    `begin; set local session_replication_role = replica;
     insert into public.orders (order_no, fan_id, creator_id, item_kind, has_electronics_or_metal, status, registered_at)
     values ('FC-FF${Date.now().toString(36).slice(-5).toUpperCase()}${seq.toString(36).toUpperCase()}', '${fanId}', '${creatorId}', '${ITEM}', false, '${status}', now() - interval '${ago}'); commit;`,
  );
}
function clear(): void {
  deleteTestOrders();
  for (const pair of laid) {
    const [fanId, creatorId] = pair.split("|");
    psql(`delete from public.follows where fan_id = '${fanId}' and creator_id = '${creatorId}'`);
  }
  laid.clear();
  psql(`update public.profiles set fan_photo_path = null where id = '${FAN(1)}'`);
}
type Row = { id: string; nickname: string; photo_path: string | null };
/** 안쪽 함수에 기준 시각을 넣어 부른다(postgres 로만 — 로그인 키로는 못 부른다). 줄마다 id|닉네임|사진 */
function rowsAt(creatorId: string, at: string): Row[] {
  const out = psql(
    `select string_agg(r.id::text || '|' || r.nickname || '|' || coalesce(r.photo_path, ''), chr(10) order by r.ord)
     from public.follower_fans_rows('${creatorId}', '${at}'::timestamptz) with ordinality as r(id, nickname, photo_path, ord)`,
  );
  return out
    ? out.split("\n").map((l) => {
        const [id, nickname, photo] = l.split("|");
        return { id: id!, nickname: nickname!, photo_path: photo ? photo : null };
      })
    : [];
}

beforeAll(() => clear());
afterAll(() => clear());

describe("INV-FF2: 공개 시행일은 DB 와 앱이 같은 값", () => {
  it("INV-FF2 (실패경로): 앱 상수의 날짜 = 개인정보처리방침 현재 판 시행일(CURRENT.privacy.effectiveDate) — 방침 시행일이 밀리면 여기서 걸린다", () => {
    expect(CURRENT.privacy.effectiveDate).toBe(FAN_PROFILE_VISIBLE_FROM.slice(0, 10));
    expect(FAN_PROFILE_VISIBLE_FROM.slice(10)).toBe("T00:00:00+09:00");
  });

  it("INV-FF2: DB 시행일 함수 = 앱 상수 FAN_PROFILE_VISIBLE_FROM(그날 00:00 KST)", () => {
    const db = Number(psql("select extract(epoch from public.fan_profile_visible_from())::bigint"));
    expect(db * 1000).toBe(Date.parse(FAN_PROFILE_VISIBLE_FROM));
  });
});

describe("INV-FF1: 로그인한 크리에이터 본인의 팔로워만", () => {
  it("INV-FF1 (S19, 실패경로): 로그인 전에는 부를 수 없다", async () => {
    const { error } = await anonClient().rpc("my_follower_fans");
    expect(error?.code).toBe("42501"); // 실행 권한 없음 — 다른 오류(함수 없음 등)로 통과하지 않게
  });

  it("INV-FF1 (S19, 실패경로): 팬 계정이 부르면 빈 목록", async () => {
    const fan = await signedInClient(DALTOKKI);
    const { data, error } = await fan.rpc("my_follower_fans");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("INV-FF1 (S18, 실패경로): 모모로 부르면 모모의 팔로워만 — 하루만 팔로우하는 팬은 없다", async () => {
    follow(FAN(1), MOMO);
    follow(FAN(2), MOMO);
    const momo = await signedInClient("momo_creator");
    const { data, error } = await momo.rpc("my_follower_fans");
    expect(error).toBeNull();
    const ids = (data as Row[]).map((r) => r.id).sort();
    const own = psql(`select string_agg(fan_id::text, chr(10) order by fan_id) from public.follows where creator_id = '${MOMO}'`).split("\n");
    expect(own.length).toBeLessThanOrEqual(FOLLOW_ZONE_MAX);
    expect(ids).toEqual(own);
    expect(ids).toContain(FAN(1));
    const haruOnly = psql(
      `select count(*) from public.follows f where f.creator_id = '00000000-0000-4000-b000-000000000001'
       and not exists (select 1 from public.follows m where m.creator_id = '${MOMO}' and m.fan_id = f.fan_id)`,
    );
    expect(Number(haruOnly)).toBeGreaterThan(0); // 하루만 팔로우하는 팬이 실제로 있어서 섞이면 잡힌다
  });

  it("INV-FF1 (S18, 실패경로): 반대 방향 — 하루로 부르면 모모만 팔로우하는 팬은 없다", async () => {
    follow(LONE_FAN, MOMO);
    expect(psql(`select count(*) from public.follows where fan_id = '${LONE_FAN}' and creator_id <> '${MOMO}'`)).toBe("0");
    const haru = await signedInClient("haru_creator");
    const { data, error } = await haru.rpc("my_follower_fans");
    expect(error).toBeNull();
    const rows = data as Row[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(FOLLOW_ZONE_MAX);
    expect(rows.map((r) => r.id)).not.toContain(LONE_FAN);
  });

  it("INV-FF1 (실패경로): 기준 시각을 받는 안쪽 함수는 로그인 키로 부를 수 없다", async () => {
    const momo = await signedInClient("momo_creator");
    const { error } = await momo.rpc("follower_fans_rows", { p_creator: BARE, p_now: new Date().toISOString() });
    expect(error?.code).toBe("42501");
  });

  it("INV-FF1 (실패경로): 이용 정지된 크리에이터가 부르면 빈 목록 — 정지 줄을 지우면 다시 보인다", async () => {
    follow(FAN(1), MOMO);
    const momo = await signedInClient("momo_creator");
    await whileSuspended(MOMO_PROFILE, async () => {
      const { data, error } = await momo.rpc("my_follower_fans");
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });
    const { data } = await momo.rpc("my_follower_fans");
    expect((data as Row[]).map((r) => r.id)).toContain(FAN(1));
  });
});

describe("INV-FF2: 반환 칸 셋 · 시행 전에는 사진 경로 빈 값", () => {
  it("INV-FF2 (S20, 실패경로): 반환 행의 키는 정확히 id · nickname · photo_path", async () => {
    follow(FAN(1), MOMO);
    const momo = await signedInClient("momo_creator");
    const { data, error } = await momo.rpc("my_follower_fans");
    expect(error).toBeNull();
    const rows = data as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["id", "nickname", "photo_path"]);
  });

  // 이 시험은 지금 시각으로 부르는 공개 함수를 본다 — 시행일(FAN_PROFILE_VISIBLE_FROM) 뒤에는 「경로가 나온다」를 보는 시험이 된다.
  // 시행 전후 경계 자체는 바로 아래 기준 시각 주입 시험이 날짜와 상관없이 본다.
  it("INV-FF2 (S20b, 실패경로): 로그인한 크리에이터가 직접 불러도 지금이 시행 전이면 사진 경로는 빈 값", async () => {
    follow(FAN(1), MOMO);
    psql(`update public.profiles set fan_photo_path = '${PHOTO}' where id = '${FAN(1)}'`);
    const momo = await signedInClient("momo_creator");
    const { data } = await momo.rpc("my_follower_fans");
    const row = (data as Row[]).find((r) => r.id === FAN(1));
    expect(row).toBeDefined();
    expect(row!.photo_path).toBe(Date.now() >= Date.parse(FAN_PROFILE_VISIBLE_FROM) ? PHOTO : null);
  });

  it("INV-FF2 (S20b): 기준 시각이 시행 1초 전이면 빈 값, 시행 시각부터 그 팬의 사진 경로", () => {
    follow(FAN(1), BARE);
    psql(`update public.profiles set fan_photo_path = '${PHOTO}' where id = '${FAN(1)}'`);
    const before = new Date(Date.parse(FAN_PROFILE_VISIBLE_FROM) - 1000).toISOString();
    expect(rowsAt(BARE, before).find((r) => r.id === FAN(1))!.photo_path).toBeNull();
    expect(rowsAt(BARE, FAN_PROFILE_VISIBLE_FROM).find((r) => r.id === FAN(1))!.photo_path).toBe(PHOTO);
  });
});

describe("INV-FF3 · FF4: 사람과 순서, 상한", () => {
  it("INV-FF3 (S21, 실패경로): 탈퇴한 팬 · 이용 정지된 팬은 빠진다", async () => {
    follow(FAN(12), BARE);
    follow(FAN(13), BARE);
    follow(WITHDRAWN_FAN, BARE);
    await whileSuspended(FAN(13), async () => {
      const ids = rowsAt(BARE, FAN_PROFILE_VISIBLE_FROM).map((r) => r.id);
      expect(ids).toContain(FAN(12));
      expect(ids).not.toContain(FAN(13));
      expect(ids).not.toContain(WITHDRAWN_FAN);
    });
  });

  it("INV-FF3 · FF4 (S22 · S23, 실패경로): 팔로워 FOLLOW_ZONE_MAX + 1 명이면 FOLLOW_ZONE_MAX 행 — 위 FOLLOW_TOP_COUNT 명은 나에게 보낸 선물 많은 순으로 고정, 취소된 선물은 세지 않는다", () => {
    for (let n = 1; n <= FOLLOW_ZONE_MAX + 1; n += 1) follow(FAN(n), BARE);
    gift(FAN(1), BARE, "registered", "5 days");
    gift(FAN(1), BARE, "shipped", "4 days");
    gift(FAN(1), BARE, "received", "3 days");
    gift(FAN(2), BARE, "registered", "6 days");
    gift(FAN(2), BARE, "registered", "5 days");
    gift(FAN(3), BARE, "registered", "1 day"); // 1번 — 더 최근
    gift(FAN(5), BARE, "registered", "9 days"); // 1번 — 더 오래됨
    for (let i = 0; i < 5; i += 1) gift(FAN(4), BARE, "canceled", "2 days");
    // FAN(6)은 BARE 를 팔로우하고, 다른 크리에이터(모모)에게 세는 선물 5번 — BARE 의 위 3명에 들면 안 된다
    for (let i = 0; i < 5; i += 1) gift(FAN(6), MOMO, "registered", "1 day");
    expect(FOLLOW_TOP_COUNT).toBe(3);
    for (let round = 0; round < 4; round += 1) {
      const rows = rowsAt(BARE, FAN_PROFILE_VISIBLE_FROM);
      expect(rows).toHaveLength(FOLLOW_ZONE_MAX);
      expect(rows.slice(0, FOLLOW_TOP_COUNT).map((r) => r.id)).toEqual([FAN(1), FAN(2), FAN(3)]);
      expect(new Set(rows.map((r) => r.id)).size).toBe(FOLLOW_ZONE_MAX);
    }
  });

  it("INV-FF3 (실패경로): 선물 1번 이상인 팬만 위 고정 — 선물한 팬이 한 명이면 그 아래는 부를 때마다 섞인다", () => {
    clear(); // 앞 시험의 선물(위 3명)을 지운다 — 선물한 팬이 FAN(1) 하나뿐이어야 한다
    for (let n = 1; n <= FOLLOW_ZONE_MAX + 1; n += 1) follow(FAN(n), BARE);
    gift(FAN(1), BARE, "registered", "2 days");
    const seconds = new Set<string>();
    for (let round = 0; round < 20; round += 1) {
      const rows = rowsAt(BARE, FAN_PROFILE_VISIBLE_FROM);
      expect(rows[0]!.id).toBe(FAN(1));
      seconds.add(`${rows[1]!.id}|${rows[2]!.id}`);
    }
    expect(seconds.size).toBeGreaterThan(1);
  });

  it("INV-FF1 (실패경로): 크리에이터 계정이 팔로우해도 구역에 없다 — 팬 계정만", () => {
    follow(FAN(1), BARE);
    follow(MOMO_PROFILE, BARE);
    const ids = rowsAt(BARE, FAN_PROFILE_VISIBLE_FROM).map((r) => r.id);
    expect(ids).toContain(FAN(1));
    expect(ids).not.toContain(MOMO_PROFILE);
  });
});

describe("INV-FF7: 마이그레이션은 더하기만 한다", () => {
  const migration = (): string =>
    readFileSync(new URL("../../supabase/migrations/20261212000300_creator_follower_zone.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");

  it("INV-FF7: drop · alter table · delete · truncate 가 없고 follows(creator_id) 색인을 더한다", () => {
    const sql = migration();
    expect(sql).not.toMatch(/\b(drop|truncate)\b/i);
    expect(sql).not.toMatch(/\balter\s+table\b/i);
    expect(sql).not.toMatch(/\bdelete\s+from\b/i);
    expect(sql).toMatch(/create\s+index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.follows\s*\(\s*creator_id\s*\)/i);
  });

  it("INV-FF7 (실패경로): 정의하는 함수는 새 함수 셋뿐 — 역조공 팔로워 목록 함수를 다시 정의하지 않는다", () => {
    const defined = [...migration().matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)/gi)].map((m) => m[1]!.toLowerCase()).sort();
    expect(defined).toEqual(["fan_profile_visible_from", "follower_fans_rows", "my_follower_fans"]);
  });
});
