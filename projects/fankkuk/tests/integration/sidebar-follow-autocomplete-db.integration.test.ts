import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { matchesCreatorQuery } from "@/entities/creator/model/creator-card";
import { CASE_CARD, CREATOR_QUERY_CASES } from "@/entities/creator/model/creator-query-cases";
import { SUGGEST_LIMIT, SUGGEST_QUERY_MAX } from "@/entities/creator/model/creator-suggest";
import { FOLLOW_TOP_COUNT, FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { anonClient, deleteTestOrders, psql, signedInClient, TEST_ITEM_KINDS } from "./helpers";

// 사이드바 팔로우 구역 · 상단 바 자동완성 DB 함수(스펙 sidebar-follow-autocomplete INV-CQ1~CQ5 · FZ1 · FZ2 · FZ3 · FZ8 · SM1).
// 로컬 DB(supabase_db_fankkuk)에만 붙는다. 시험이 바꾸는 것: 팬 달토끼의 팔로우·시험 주문(끝나면 지움), 시드 크리에이터 「나무」의 검색 칸(끝나면 되돌림).

const FAN_ID = "00000000-0000-4000-a000-000000000002"; // 달토끼 — 시드 팔로우 없음
const FAN_LOGIN = "daltokki_fan";
const C = (n: number) => `00000000-0000-4000-b000-00000000000${n}`;
const NAMU = C(9);
const ITEM = TEST_ITEM_KINDS[1];

let namuBackup = "";
let namuCustomTag = "";
let orderSeq = 0;

function order(creatorId: string, status: string, opts: { registeredAgo?: string | null; inspection?: string } = {}): void {
  const reg = opts.registeredAgo === null ? "null" : `now() - interval '${opts.registeredAgo ?? "1 day"}'`;
  const insp = opts.inspection ? `'${opts.inspection}'` : "null";
  const inspAt = opts.inspection ? "now() - interval '12 hours'" : "null";
  orderSeq += 1;
  psql(
    `begin; set local session_replication_role = replica;
     insert into public.orders (order_no, fan_id, creator_id, item_kind, has_electronics_or_metal, status, registered_at, inspection_result, inspected_at)
     values ('FC-ZF${Date.now().toString(36).slice(-5).toUpperCase()}${orderSeq.toString(36).toUpperCase()}', '${FAN_ID}', '${creatorId}', '${ITEM}', false, '${status}', ${reg}, ${insp}, ${inspAt}); commit;`,
  );
}
function follow(creatorId: string, ago: string): void {
  psql(`insert into public.follows (fan_id, creator_id, created_at) values ('${FAN_ID}', '${creatorId}', now() - interval '${ago}') on conflict do nothing`);
}
function clearFan(): void {
  deleteTestOrders();
  psql(`delete from public.follows where fan_id = '${FAN_ID}'`);
}

beforeAll(() => {
  clearFan();
  namuBackup = psql(`select row_to_json(c)::text from (select name, alias, channel, channel_title from public.creators where id = '${NAMU}') c`);
  namuCustomTag = psql(`select coalesce((select tag from public.creator_custom_tags where creator_id = '${NAMU}'), '')`);
});
afterAll(() => {
  clearFan();
  restoreNamu();
});

function restoreNamu(): void {
  if (!namuBackup) return;
  const b = JSON.parse(namuBackup) as { name: string; alias: string; channel: string; channel_title: string };
  const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
  psql(
    `begin; set local session_replication_role = replica;
     update public.creators set name = ${q(b.name)}, alias = ${q(b.alias)}, channel = ${q(b.channel)}, channel_title = ${q(b.channel_title)} where id = '${NAMU}';
     delete from public.creator_custom_tags where creator_id = '${NAMU}';
     ${namuCustomTag ? `insert into public.creator_custom_tags (creator_id, tag) values ('${NAMU}', ${q(namuCustomTag)});` : ""}
     commit;`,
  );
}

type FindRow = { id: string; name: string; alias: string; tags: string[]; channel: string };
async function findRows(): Promise<FindRow[]> {
  const { data, error } = await anonClient().rpc("find_creators");
  expect(error).toBeNull();
  return data as FindRow[];
}
async function suggestIds(q: string, limit = SUGGEST_LIMIT): Promise<string[]> {
  const { data, error } = await anonClient().rpc("suggest_creators", { p_q: q, p_limit: limit });
  expect(error).toBeNull();
  return (data as { id: string }[]).map((r) => r.id);
}

describe("INV-CQ1: 자동완성 = 찾기 목록을 그 순서 그대로 거른 앞 8명", () => {
  for (const q of ["하루", "유튜브", "a", "SOOP", "재현", "버추얼", "ㅈ"]) {
    it(`INV-CQ1 (S1): 「${q}」 — 찾기 목록(find_creators)을 브라우저 규칙으로 거른 앞 ${SUGGEST_LIMIT}명과 같은 사람·같은 순서`, async () => {
      const expected = (await findRows())
        .filter((r) => matchesCreatorQuery({ name: r.name, alias: r.alias, tags: r.tags, platform: r.channel }, q))
        .slice(0, SUGGEST_LIMIT)
        .map((r) => r.id);
      expect(await suggestIds(q)).toEqual(expected);
    });
  }

  it("INV-CQ1 (실패경로): 찾기 목록에서 빠진 크리에이터(탈퇴)는 이름이 맞아도 나오지 않는다 — 공개 조건을 따로 쓰지 않고 찾기 목록을 거른다", async () => {
    const name = psql(`select name from public.creators where id = '${C(7)}'`);
    expect(await suggestIds(name)).toContain(C(7));
    psql(`begin; set local session_replication_role = replica; update public.creators set withdrawn_at = now() where id = '${C(7)}'; commit;`);
    try {
      expect((await findRows()).map((r) => r.id)).not.toContain(C(7));
      expect(await suggestIds(name)).not.toContain(C(7));
    } finally {
      psql(`begin; set local session_replication_role = replica; update public.creators set withdrawn_at = null where id = '${C(7)}'; commit;`);
    }
  });
});

describe("INV-CQ2: 같은 사례 표를 DB 자동완성 함수에도 돌린다", () => {
  beforeAll(() => {
    psql(
      `begin; set local session_replication_role = replica;
       update public.creators set name = '${CASE_CARD.name}', alias = '${CASE_CARD.alias}', channel = '${CASE_CARD.platform}', channel_title = '${CASE_CARD.channelTitle}' where id = '${NAMU}';
       delete from public.creator_custom_tags where creator_id = '${NAMU}';
       insert into public.creator_custom_tags (creator_id, tag) values ('${NAMU}', '${CASE_CARD.tags[CASE_CARD.tags.length - 1]}');
       commit;`,
    );
  });
  afterAll(restoreNamu);

  it("INV-CQ2: 시험 크리에이터의 찾기 목록 칸이 사례 표의 card 와 같다(표가 DB 에 제대로 깔렸다)", async () => {
    const row = (await findRows()).find((r) => r.id === NAMU)!;
    expect({ name: row.name, alias: row.alias, tags: row.tags, platform: row.channel }).toEqual({
      name: CASE_CARD.name,
      alias: CASE_CARD.alias,
      tags: [...CASE_CARD.tags],
      platform: CASE_CARD.platform,
    });
  });

  for (const c of CREATOR_QUERY_CASES) {
    it(`INV-CQ2 (S2${c.match ? "" : " 실패경로"}): ${c.label} — 「${c.query}」 → ${c.match ? "맞음" : "안 맞음"}(브라우저 규칙과 같다)`, async () => {
      // 상한 8명에 밀려 빠지지 않게 개수를 넉넉히 넘겨도 서버가 8로 자른다 — 그래서 맞는 사람이 많은 짧은 검색어는 표에 넣지 않았다
      expect((await suggestIds(c.query)).includes(NAMU)).toBe(c.match);
    });
  }
});

describe("INV-CQ3 · CQ4 · CQ5: 자르기 · 상한 · 반환 칸 · 권한", () => {
  it("INV-CQ3 (S3): 공백만이면 0명, 50자 뒤의 글자는 보지 않는다", async () => {
    expect(await suggestIds(" 　\t")).toEqual([]);
    // 「하루」 앞에 49자를 붙이면 잘린 50자 안에 「하」 하나만 남는다 → 「하」만으로 찾은 결과와 같다
    const padded = `${"하".repeat(SUGGEST_QUERY_MAX)}루`;
    expect(await suggestIds(padded)).toEqual(await suggestIds("하".repeat(SUGGEST_QUERY_MAX)));
  });

  it("INV-CQ4 (S4, 실패경로): 개수 인자를 100으로 넘겨도 8명, 0이나 음수면 1명", async () => {
    expect(await suggestIds("a", 100)).toHaveLength(SUGGEST_LIMIT);
    expect(await suggestIds("a", 0)).toHaveLength(1);
    expect(await suggestIds("a", -5)).toHaveLength(1);
  });

  it("INV-CQ5 (S5): 반환 칸은 공개 칸 아홉뿐이고 로그인 전에도 부를 수 있다", async () => {
    const { data, error } = await anonClient().rpc("suggest_creators", { p_q: "하루" });
    expect(error).toBeNull();
    expect(Object.keys((data as object[])[0]!).sort()).toEqual(
      ["alias", "face_tone", "handle", "id", "name", "photo_path", "platform", "tags", "verified"].sort(),
    );
  });
});

describe("INV-FZ1: 구역 읽기는 로그인한 본인 것만", () => {
  it("INV-FZ1 (실패경로): 로그인 전에는 구역·팔로우 목록 함수를 부를 수 없다", async () => {
    for (const fn of ["my_follow_zone", "my_following_creators"]) {
      const { error } = await anonClient().rpc(fn);
      expect(error, fn).not.toBeNull();
    }
  });

  it("INV-FZ1: 인자가 없고, 다른 팬(별빛)으로 로그인하면 별빛의 팔로우만 나온다", async () => {
    const byeolbit = await signedInClient("byeolbit_fan");
    const { data } = await byeolbit.rpc("my_follow_zone");
    const own = psql(`select string_agg(creator_id::text, ',' order by creator_id) from public.follows where fan_id = '00000000-0000-4000-a000-000000000001'`).split(",");
    const zoneIds = (data as { id: string }[]).map((r) => r.id).sort();
    expect(zoneIds.every((id) => own.includes(id))).toBe(true);
    expect(zoneIds.length).toBeGreaterThan(0);
  });
});

describe("INV-FZ8 · FZ2: 세는 선물과 순서, 팔로우 목록 화면과 같은 사람", () => {
  beforeAll(() => {
    clearFan();
    // 팔로우: 1 하루 · 2 모모 · 3 새벽달 · 4 별이 · 5 솜사탕(가장 최근 팔로우)
    follow(C(1), "50 days");
    follow(C(2), "40 days");
    follow(C(3), "30 days");
    follow(C(4), "20 days");
    follow(C(5), "10 days");
    // 하루 2번(배송 출발·검수 끝)
    order(C(1), "shipped", { registeredAgo: "9 days" });
    order(C(1), "inspected", { registeredAgo: "8 days" });
    // 모모 1번(등록) — 나머지는 세지 않는다: 결제 전 · 취소 · 반려 · 기한 지남 · 검수 반송(물건값 환불)
    order(C(2), "registered", { registeredAgo: "2 days" });
    order(C(2), "pending_payment", { registeredAgo: null });
    order(C(2), "canceled", { registeredAgo: "1 day" });
    order(C(2), "rejected", { registeredAgo: "1 day" });
    order(C(2), "expired", { registeredAgo: "1 day" });
    order(C(2), "inspected", { registeredAgo: "1 day", inspection: "returned" });
    // 새벽달 1번(입고) — 모모보다 오래전
    order(C(3), "received", { registeredAgo: "5 days" });
    // 솜사탕: 취소만 → 0번
    order(C(5), "canceled", { registeredAgo: "3 days" });
  });

  it("INV-FZ8 ③ (S11b): 선물 보낸 횟수는 결제가 끝나 등록된 주문 중 취소·환불된 것을 뺀 수 — 하루 2 · 모모 1 · 새벽달 1 · 별이 0 · 솜사탕 0", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    const { data, error } = await fan.rpc("my_follow_zone");
    expect(error).toBeNull();
    const counts = Object.fromEntries((data as { id: string; gift_count: number }[]).map((r) => [r.id, r.gift_count]));
    expect(counts).toEqual({ [C(1)]: 2, [C(2)]: 1, [C(3)]: 1, [C(4)]: 0, [C(5)]: 0 });
  });

  it("INV-FZ8 (S11c): 순서는 횟수 많은 순 → 같으면 최근에 보낸 순 → 0번은 최근 팔로우한 순", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    const { data } = await fan.rpc("my_follow_zone");
    expect((data as { id: string }[]).map((r) => r.id)).toEqual([C(1), C(2), C(3), C(5), C(4)]);
  });

  it("INV-FZ8 ① · FZ2 (S11e): 팔로우 목록 화면 함수는 같은 사람을 같은 순서로(섞지 않음) — 위 3명이 구역의 위 3명과 같다", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    const zone = ((await fan.rpc("my_follow_zone")).data as { id: string; gift_count: number }[]);
    const list = ((await fan.rpc("my_following_creators")).data as { id: string }[]).map((r) => r.id);
    expect(list).toEqual(zone.map((r) => r.id));
    const top = zone.filter((r) => r.gift_count > 0).slice(0, FOLLOW_TOP_COUNT).map((r) => r.id);
    expect(list.slice(0, top.length)).toEqual(top);
  });

  it("INV-FZ2 (실패경로): 팔로우를 끊으면 두 함수 모두에서 빠진다", async () => {
    psql(`delete from public.follows where fan_id = '${FAN_ID}' and creator_id = '${C(4)}'`);
    const fan = await signedInClient(FAN_LOGIN);
    for (const fn of ["my_follow_zone", "my_following_creators"]) {
      const ids = ((await fan.rpc(fn)).data as { id: string }[]).map((r) => r.id);
      expect(ids, fn).not.toContain(C(4));
    }
  });
});

describe("INV-FZ3: 구역은 최대 FOLLOW_ZONE_MAX 명까지만 돌려준다 — 목록 화면은 전원", () => {
  const extra = FOLLOW_ZONE_MAX + 2;
  let ids: string[] = [];
  beforeAll(() => {
    clearFan();
    // 공개 조건을 통과하는 크리에이터 FOLLOW_ZONE_MAX + 2 명을 팔로우하고, 그중 넷에게 선물(4 · 3 · 2 · 1번)
    ids = psql(
      `select string_agg(id::text, chr(44) order by id) from (select c.id from public.creators c
        where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
        order by c.id limit ${extra}) x`,
    ).split(",");
    expect(ids).toHaveLength(extra);
    ids.forEach((id, i) => follow(id, `${i + 1} days`));
    [4, 3, 2, 1].forEach((n, k) => {
      for (let j = 0; j < n; j += 1) order(ids[k]!, "registered", { registeredAgo: `${k + 1} days` });
    });
  });
  afterAll(clearFan);

  it("INV-FZ3 (S9b, 실패경로): 팔로우 FOLLOW_ZONE_MAX + 2 명이면 구역 함수는 FOLLOW_ZONE_MAX 행 — 위 FOLLOW_TOP_COUNT 명은 선물 많이 보낸 순으로 늘 들어 있다", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    for (let round = 0; round < 3; round += 1) {
      const { data, error } = await fan.rpc("my_follow_zone");
      expect(error).toBeNull();
      const zone = (data as { id: string }[]).map((r) => r.id);
      expect(zone).toHaveLength(FOLLOW_ZONE_MAX);
      expect(new Set(zone).size).toBe(FOLLOW_ZONE_MAX);
      expect(zone.slice(0, FOLLOW_TOP_COUNT)).toEqual(ids.slice(0, FOLLOW_TOP_COUNT));
      expect(zone.every((id) => ids.includes(id))).toBe(true);
    }
  });

  it("INV-FZ3 · FZ2: 팔로우 목록 화면 함수는 상한 없이 전원 — 구역의 사람은 그 일부이고 위 FOLLOW_TOP_COUNT 명이 같다", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    const list = ((await fan.rpc("my_following_creators")).data as { id: string }[]).map((r) => r.id);
    const zone = ((await fan.rpc("my_follow_zone")).data as { id: string }[]).map((r) => r.id);
    expect(list).toHaveLength(extra);
    expect(zone.every((id) => list.includes(id))).toBe(true);
    expect(list.slice(0, FOLLOW_TOP_COUNT)).toEqual(zone.slice(0, FOLLOW_TOP_COUNT));
  });

  it("INV-FZ1 (실패경로): 정렬된 전원을 내는 내부 함수는 로그인 키로 부를 수 없다(남의 팬 id 를 넣는 길이 없다)", async () => {
    const fan = await signedInClient(FAN_LOGIN);
    const { error } = await fan.rpc("follow_zone_rows", { p_fan: "00000000-0000-4000-a000-000000000001" });
    expect(error).not.toBeNull();
  });
});

describe("INV-SM1: 마이그레이션은 더하기만 한다", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261212000200_sidebar_follow_autocomplete.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "");

  it("INV-SM1: drop · alter table · delete · truncate 가 없다", () => {
    expect(sql).not.toMatch(/\b(drop|truncate)\b/i);
    expect(sql).not.toMatch(/\balter\s+table\b/i);
    expect(sql).not.toMatch(/\bdelete\s+from\b/i);
  });

  it("INV-SM1 (실패경로): 다시 만드는 함수는 이 기능의 새 함수 다섯뿐 — 기존 함수(찾기 목록·팔로우 목록 등)를 다시 정의하지 않는다", () => {
    const defined = [...sql.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)/gi)].map((m) => m[1]!.toLowerCase()).sort();
    expect(defined).toEqual(["follow_gift_counted", "follow_zone_rows", "my_follow_zone", "my_following_creators", "suggest_creators"]);
  });
});
