import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX, BOX_NAME_MAX, BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { adminClient, anonClient, deleteTestFollows, followForTest, holdRowLock, psql, signedInClient } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 선물함(팬에게 보내기) 2부 — 만들기 · 초대 링크 · 신청 · 신청 관리 · 마감 · 선물함 취소 (revgift-box INV-GB1~GB9, S1c·S2b·S3~S9c).
// 선물함 주인은 시드 크리에이터 하루, 다른 크리에이터는 모모. 팬: 별빛(시드에서 하루를 팔로우), 달토끼(팔로우 안 함), 구름빵·솜사탕(시험이 팔로우를 붙인다).
// 신청의 주소 사본은 pii 에 있어 supabase/manual/0031_revgift_box_address.sql 이 적용돼야 신청·신청 취소·마감·선물함 취소가 성공한다 —
// 그 시험은 이름에 「(manual/0031 뒤)」를 달았다. 그 전에 거부되는 경로(역할·팔로우·인원·상태·꼴)는 0031 없이 돈다.
// 봉인 없이 신청하면 등록 주소를 복사하던 옛 0031 판(99eb38ee)은 0032 가 새 본문(봉인 없으면 22023)으로 바꾼다 — 그 시험은 「(manual/0032 뒤)」.
// 받을 인원·이름 길이 경계는 규칙 함수(revgift_box_rules)에서 읽는다.

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const MOMO_CREATOR = "00000000-0000-4000-b000-000000000002";

type Rules = { capacity_max: number; name_max: number; description_max: number; pay_due_hours: number; unpaid_return_hours: number };
let rules: Rules;
let haru: SupabaseClient;
let momo: SupabaseClient;
let byeolbit: SupabaseClient;
let daltokki: SupabaseClient;
let gureum: SupabaseClient;
let somsa: SupabaseClient;

function deleteBoxes(): void {
  psql(`delete from public.revgift_boxes where creator_id in ('${HARU_CREATOR}', '${MOMO_CREATOR}')`);
}

/** 하루의 선물함을 DB 에 바로 만든다(상태·인원을 시험이 정할 때). */
function makeBox(o: { capacity?: number; isPublic?: boolean; status?: string } = {}): string {
  const isPublic = o.isPublic ?? true;
  return psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, invite_token, status) values ('${PROFILE.haru}', '${HARU_CREATOR}', '시험 선물함', ${o.capacity ?? 10}, ${isPublic}, ${
      isPublic ? "null" : "public.revgift_box_new_token()"
    }, '${o.status ?? "open"}') returning id`,
  ).split("\n")[0];
}
/** 신청 줄을 DB 에 바로 넣는다(주소 사본 없이 — 인원·상태 시험용). */
function addApp(boxId: string, fanId: string, status = "applied"): string {
  return psql(`insert into public.revgift_box_applications (box_id, fan_id, status) values ('${boxId}', '${fanId}', '${status}') returning id`).split("\n")[0];
}
function boxStatus(boxId: string): string {
  return psql(`select status from public.revgift_boxes where id = '${boxId}'`);
}
function appStatus(appId: string): string {
  return psql(`select status from public.revgift_box_applications where id = '${appId}'`);
}
function tokenOf(boxId: string): string {
  return psql(`select invite_token from public.revgift_boxes where id = '${boxId}'`);
}
function appCount(boxId: string): number {
  return Number(psql(`select count(*) from public.revgift_box_applications where box_id = '${boxId}' and status <> 'withdrawn'`));
}
function copyOf(appId: string): string {
  return psql(`select coalesce((select envelope::text || '|' || surcharge_region from pii.revgift_box_addresses where application_id = '${appId}'), '')`);
}
function copyEvents(appId: string): string[] {
  const out = psql(`select event || coalesce(':' || reason, '') from public.revgift_box_address_events where application_id = '${appId}' order by at, id`);
  return out === "" ? [] : out.split("\n");
}
async function apply(fan: SupabaseClient, boxId: string, o: { token?: string | null; envelope?: unknown; region?: string | null } = {}) {
  return fan.rpc("revgift_box_apply", { p_box_id: boxId, p_token: o.token ?? null, p_envelope: o.envelope ?? null, p_region: o.region ?? null });
}

beforeAll(async () => {
  rules = JSON.parse(psql("select public.revgift_box_rules()::text")) as Rules;
  [haru, momo, byeolbit, daltokki, gureum, somsa] = await Promise.all(
    ["haru_creator", "momo_creator", "byeolbit_fan", "daltokki_fan", "gureumppang_fan", "somsatang_fan"].map((l) => signedInClient(l)),
  );
  deleteBoxes();
  followForTest(PROFILE.gureumppang, HARU_CREATOR);
  followForTest(PROFILE.somsatang, HARU_CREATOR);
});
beforeEach(() => deleteBoxes());
afterAll(() => {
  deleteBoxes();
  deleteTestFollows();
});

describe("INV-GB3: 선물함은 크리에이터만 자기 이름으로 — 이름·받을 인원·공개 여부 셋만", () => {
  it("INV-GB3 S3: 하루가 「겨울 선물」·30명·비공개 → open, 추측할 수 없는 초대 토큰. 공개면 토큰 없음", async () => {
    const priv = await haru.rpc("create_revgift_box", { p_name: "겨울 선물", p_capacity: 30, p_is_public: false });
    expect(priv.error).toBeNull();
    const { id, invite_token } = priv.data as { id: string; invite_token: string };
    expect(invite_token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(psql(`select status || '|' || capacity || '|' || is_public || '|' || owner_id || '|' || creator_id from public.revgift_boxes where id = '${id}'`)).toBe(
      `open|30|false|${PROFILE.haru}|${HARU_CREATOR}`,
    );
    const pub = await haru.rpc("create_revgift_box", { p_name: "봄 선물", p_capacity: 1, p_is_public: true });
    expect((pub.data as { invite_token: string | null }).invite_token).toBeNull();
    // 토큰은 만들 때마다 다르다
    const again = await haru.rpc("create_revgift_box", { p_name: "겨울 선물", p_capacity: 30, p_is_public: false });
    expect((again.data as { invite_token: string }).invite_token).not.toBe(invite_token);
  });

  it("INV-GB3 S3b: 받을 인원 0·최대+1·이름 빈칸·최대+1자 → 22023, 아무것도 생기지 않는다", async () => {
    for (const [name, capacity] of [
      ["겨울", 0],
      ["겨울", rules.capacity_max + 1],
      ["   ", 10],
      ["가".repeat(rules.name_max + 1), 10],
    ] as const) {
      expect((await haru.rpc("create_revgift_box", { p_name: name, p_capacity: capacity, p_is_public: true })).error?.code).toBe("22023");
    }
    expect((await haru.rpc("create_revgift_box", { p_name: "가".repeat(rules.name_max), p_capacity: rules.capacity_max, p_is_public: true })).error).toBeNull();
    expect(Number(psql(`select count(*) from public.revgift_boxes where creator_id = '${HARU_CREATOR}'`))).toBe(1);
    // 화면 입력 칸의 한도는 DB 규칙 함수와 같다
    expect([BOX_NAME_MAX, BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX]).toEqual([rules.name_max, rules.capacity_max, rules.description_max]);
  });

  it("INV-GB18·GB19: 소개 문구의 결제 기한(일)은 규칙 함수의 결제 기한·착불 반송 시각과 같다", () => {
    expect(BOX_PAY_DUE_DAYS * 24).toBe(rules.pay_due_hours);
    expect(BOX_PAY_DUE_DAYS * 24).toBe(rules.unpaid_return_hours);
  });

  it("간단한 설명(선택): 앞뒤 공백을 빼고 저장, 빈 값·안 보냄은 null. 한도+1·줄바꿈·보이지 않는 글자는 22023, 팬덤 이름과 같은 필터는 P0087~89", async () => {
    const make = (description?: string | null) =>
      haru.rpc("create_revgift_box", { p_name: "겨울 선물", p_capacity: 3, p_is_public: true, ...(description === undefined ? {} : { p_description: description }) });
    const saved = await make("  올해 마지막 선물함  ");
    expect(saved.error).toBeNull();
    const id = (saved.data as { id: string }).id;
    expect(psql(`select description from public.revgift_boxes where id = '${id}'`)).toBe("올해 마지막 선물함");
    for (const empty of ["", "   ", null, undefined]) {
      const r = await make(empty);
      expect(r.error).toBeNull();
      expect(psql(`select coalesce(description, '(없음)') from public.revgift_boxes where id = '${(r.data as { id: string }).id}'`)).toBe("(없음)");
    }
    expect((await make("가".repeat(rules.description_max))).error).toBeNull();
    const before = Number(psql(`select count(*) from public.revgift_boxes where creator_id = '${HARU_CREATOR}'`));
    for (const bad of ["가".repeat(rules.description_max + 1), "첫 줄\n둘째 줄", "보이지\u200b않음"]) {
      expect((await make(bad)).error?.code).toBe("22023");
    }
    const word = "렌틸콩시험";
    psql(`insert into public.creator_tag_banned_words (word) values ('${word}')`);
    try {
      expect((await make(`우리 ${word} 선물함`)).error?.code).toBe("P0087");
    } finally {
      psql(`delete from public.creator_tag_banned_words where word = '${word}'`);
    }
    expect((await make("문의 010-1234-5678")).error?.code).toBe("P0088");
    expect((await make("!!! ~~~")).error?.code).toBe("P0089");
    expect(Number(psql(`select count(*) from public.revgift_boxes where creator_id = '${HARU_CREATOR}'`))).toBe(before);
    // 금칙어가 없으면 같은 문장이 저장된다 — 위 P0087 이 필터 때문임을 확인
    expect((await make(`우리 ${word} 선물함`)).error).toBeNull();
    // DB 제약도 같은 규칙 — 함수를 거치지 않은 줄바꿈·공백만은 저장되지 않는다
    expect(() => psql(`update public.revgift_boxes set description = E'a\nb' where id = '${id}'`)).toThrow();
    expect(() => psql(`update public.revgift_boxes set description = '  ' where id = '${id}'`)).toThrow();
    // 한도는 새로 쓰는 값만 막는다(2026-11-11 이름·설명 한도를 낮춤) — 한도를 넘는 새 이름·설명은 직접 써도 거부,
    // 한도를 낮추기 전에 저장된 긴 이름·설명의 선물함은 다른 칸을 바꿀 수 있다
    expect(() => psql(`update public.revgift_boxes set name = repeat('가', ${rules.name_max + 1}) where id = '${id}'`)).toThrow();
    expect(() => psql(`update public.revgift_boxes set description = repeat('가', ${rules.description_max + 1}) where id = '${id}'`)).toThrow();
    psql(`update public.revgift_boxes set name = repeat('가', ${rules.name_max}), description = repeat('가', ${rules.description_max}) where id = '${id}'`);
    psql(
      `set session_replication_role = replica; update public.revgift_boxes set name = repeat('나', ${rules.name_max + 1}), description = repeat('나', ${rules.description_max + 1}) where id = '${id}'; set session_replication_role = origin`,
    );
    psql(`update public.revgift_boxes set capacity = capacity + 1, is_public = is_public where id = '${id}'`);
    expect(psql(`select char_length(name) || '|' || char_length(description) from public.revgift_boxes where id = '${id}'`)).toBe(`${rules.name_max + 1}|${rules.description_max + 1}`);
    psql(`update public.revgift_boxes set name = '겨울 선물', description = '올해 마지막 선물함' where id = '${id}'`);
    // 읽기 넷이 설명을 돌려준다 — 주인 목록·신청 관리 창·팬 화면·크리에이터 페이지 입구
    const mine = (await haru.rpc("my_revgift_boxes")).data as { id: string; description: string | null }[];
    expect(mine.find((b) => b.id === id)?.description).toBe("올해 마지막 선물함");
    expect(((await haru.rpc("my_revgift_box", { p_box_id: id })).data as { description: string }).description).toBe("올해 마지막 선물함");
    expect(((await byeolbit.rpc("revgift_box_for_fan", { p_box_id: id, p_token: null })).data as { description: string }).description).toBe("올해 마지막 선물함");
    const open = (await anonClient().rpc("creator_open_revgift_boxes", { p_creator_id: HARU_CREATOR })).data as { id: string; description: string | null }[];
    expect(open.find((b) => b.id === id)?.description).toBe("올해 마지막 선물함");
  });

  it("INV-GB3 S3b: 팬 별빛·로그인 안 함·앱 서버 키 → 만들 수 없다", async () => {
    expect((await byeolbit.rpc("create_revgift_box", { p_name: "가짜", p_capacity: 5, p_is_public: true })).error?.code).toBe("42501");
    expect((await anonClient().rpc("create_revgift_box", { p_name: "가짜", p_capacity: 5, p_is_public: true })).error).not.toBeNull();
    expect((await adminClient().rpc("create_revgift_box", { p_name: "가짜", p_capacity: 5, p_is_public: true })).error).not.toBeNull();
    expect(Number(psql(`select count(*) from public.revgift_boxes where name = '가짜'`))).toBe(0);
  });

  it("INV-GB3 Q3: 「링크 다시 만들기」— 주인만, 비공개·open 에서만. 옛 토큰은 그 순간 무효", async () => {
    const boxId = makeBox({ isPublic: false });
    const old = tokenOf(boxId);
    expect((await momo.rpc("revgift_box_renew_invite", { p_box_id: boxId })).error?.code).toBe("P0002");
    const renewed = await haru.rpc("revgift_box_renew_invite", { p_box_id: boxId });
    expect(renewed.data).not.toBe(old);
    expect(tokenOf(boxId)).toBe(renewed.data);
    expect((await byeolbit.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: old })).data).toBeNull();
    const pub = makeBox();
    expect((await haru.rpc("revgift_box_renew_invite", { p_box_id: pub })).error?.code).toBe("P0022");
  });
});

describe("INV-GB4: 신청은 신청하는 순간 팔로우한 팬만 — 비공개는 맞는 토큰으로만", () => {
  it("INV-GB4 S4b: 팔로우하지 않은 달토끼가 신청 API 를 직접 부름 → P0025, 신청 없음. 화면 읽기는 not_follower", async () => {
    const boxId = makeBox();
    expect((await apply(daltokki, boxId, { envelope: sampleEnvelope(), region: "none" })).error?.code).toBe("P0025");
    expect(appCount(boxId)).toBe(0);
    expect((await daltokki.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: null })).data).toMatchObject({ viewer: "not_follower", my_state: "none" });
  });

  it("INV-GB4 S4c: 비공개 선물함을 토큰 없이·틀린 토큰으로 → 읽기 null, 신청 P0002(없는 선물함과 같은 답). 맞는 토큰이면 보인다", async () => {
    const boxId = makeBox({ isPublic: false });
    for (const token of [null, "x".repeat(32), tokenOf(boxId).slice(0, -1)]) {
      expect((await byeolbit.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: token })).data).toBeNull();
      expect((await apply(byeolbit, boxId, { token })).error?.code).toBe("P0002");
    }
    expect((await apply(byeolbit, "00000000-0000-4000-9000-000000000000")).error?.code).toBe("P0002");
    expect((await byeolbit.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: tokenOf(boxId) })).data).toMatchObject({ viewer: "follower", open: true });
    expect(appCount(boxId)).toBe(0);
  });

  it("INV-GB4 S4d: 이미 신청한 별빛이 다시 → P0027. 주인 하루·크리에이터 모모 → 42501", async () => {
    const boxId = makeBox();
    addApp(boxId, PROFILE.byeolbit);
    expect((await apply(byeolbit, boxId)).error?.code).toBe("P0027");
    expect((await apply(haru, boxId)).error?.code).toBe("42501");
    expect((await apply(momo, boxId)).error?.code).toBe("42501");
    expect((await apply(anonClient(), boxId)).error).not.toBeNull();
    expect(appCount(boxId)).toBe(1);
  });

  it("INV-GB4 S4e: 달토끼의 팔로우 끊기가 진행 중일 때 신청 → 끊기가 끝날 때까지 기다렸다가 P0025", async () => {
    const boxId = makeBox();
    psql(`insert into public.follows (fan_id, creator_id) values ('${PROFILE.daltokki}', '${HARU_CREATOR}') on conflict do nothing`);
    const hold = await holdRowLock(`delete from public.follows where fan_id = '${PROFILE.daltokki}' and creator_id = '${HARU_CREATOR}'`, 1.5);
    const started = Date.now();
    const res = await apply(daltokki, boxId, { envelope: sampleEnvelope(), region: "none" });
    await hold.released;
    expect(Date.now() - started).toBeGreaterThan(1000);
    expect(res.error?.code).toBe("P0025");
    expect(appCount(boxId)).toBe(0);
  });
});

describe("INV-GB6: 신청 주소는 봉인된 값만 — 평문·우편번호가 들어올 자리가 없다", () => {
  it("INV-GB6 S6b: 평문 주소·빈 꼴 봉인·목록 밖 구분·구분 없는 봉인 → 22023, 신청 없음", async () => {
    const boxId = makeBox();
    for (const [envelope, region] of [
      [{ address: "서울시 강남구 역삼동 1", phone: "01012345678" }, "none"],
      [{ ...sampleEnvelope(), extra: "x" }, "none"],
      [sampleEnvelope(), "06236"],
      [sampleEnvelope(), null],
      [null, "jeju"],
    ] as const) {
      expect((await apply(byeolbit, boxId, { envelope, region })).error?.code).toBe("22023");
    }
    expect(appCount(boxId)).toBe(0);
  });

  it("INV-GB6 S6b: 크리에이터·관리자에게는 신청의 주소를 넣거나 바꾸는 함수가 없다", () => {
    const fns = psql(
      "select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like '%revgift_box%' and has_function_privilege('authenticated', p.oid, 'execute')",
    ).split(",");
    // 화면 키가 부를 수 있는 선물함 함수는 이것뿐이다 — 주소를 받는 것은 팬 본인의 신청 하나.
    // 3부(20261109000001)가 더한 일곱은 구간·상자 수·팬 고르기·카드 고르기·읽기뿐이고 주소 칸이 없다
    expect(fns).toEqual([
      "create_revgift_box",
      "creator_open_revgift_boxes",
      "my_revgift_box",
      "my_revgift_box_cards",
      "my_revgift_box_labels",
      "my_revgift_boxes",
      "revgift_box_apply",
      // 이전 단계(20261208000200, INV-GB8b): 받는 값은 선물함 id · 신청 id · 옮길 상태뿐이다
      "revgift_box_back_to_tiers",
      "revgift_box_cancel",
      "revgift_box_choose_cancelled_arrival",
      "revgift_box_close",
      // 배송 현황(20261109000004): 받는 팬의 받았어요 — 받는 값은 선물함 id 뿐이다(delivery-status INV-DS6)
      "revgift_box_fan_received",
      "revgift_box_for_fan",
      "revgift_box_price_table",
      "revgift_box_renew_invite",
      "revgift_box_repick",
      "revgift_box_resolve_hold",
      "revgift_box_set_carton_count",
      "revgift_box_set_excluded",
      // 4부(20261109000002): 명세서 결제 대기 만들기 — 받는 값은 선물함 id 뿐이다
      "revgift_box_start_payment",
      "revgift_box_submit_tiers",
      "revgift_box_withdraw",
    ]);
    expect(psql("select has_function_privilege('service_role', 'public.revgift_box_apply(uuid, text, jsonb, text)', 'execute')")).toBe("f");
  });

  it("INV-GB6 S6c: 마감된 선물함에는 신청(주소 넣기)이 없다 → P0022", async () => {
    const boxId = makeBox({ status: "closed" });
    expect((await apply(byeolbit, boxId, { envelope: sampleEnvelope(), region: "none" })).error?.code).toBe("P0022");
    expect(appCount(boxId)).toBe(0);
  });
});

describe("INV-GB5: 정원 안 신청 수는 받을 인원을 넘지 않는다 — 다 차면 대기(2026-11-09 개정)", () => {
  it("INV-GB5 S5b: 인원 2·신청 2 → 새 신청은 정원 밖(P0023 거부가 아니라 대기 — manual/0031 뒤). 하나 제외하면 자리가 난다, 다 차면 다시 넣기 P0023", async () => {
    const boxId = makeBox({ capacity: 2 });
    const a = addApp(boxId, PROFILE.byeolbit);
    addApp(boxId, PROFILE.gureumppang);
    const late = await apply(somsa, boxId, { envelope: sampleEnvelope(), region: "none" });
    expect(late.error).toBeNull();
    expect(appStatus(late.data as string)).toBe("waitlisted");
    psql(`delete from public.revgift_box_applications where id = '${late.data as string}'`);
    expect((await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: true })).data).toBe("excluded");
    // 제외된 별빛 자리에 다른 신청이 들어온 것처럼 채운다
    addApp(boxId, PROFILE.somsatang);
    const back = await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: false });
    expect(back.error?.code).toBe("P0023");
    expect(appStatus(a)).toBe("excluded");
  });

  it("INV-GB5 S5(다시 넣기 동시): 남은 자리 1, 제외된 줄 둘을 동시에 다시 넣기 → 하나만 들어간다", async () => {
    const boxId = makeBox({ capacity: 2 });
    addApp(boxId, PROFILE.byeolbit);
    const x = addApp(boxId, PROFILE.gureumppang, "excluded");
    const y = addApp(boxId, PROFILE.somsatang, "excluded");
    // 두 신청 줄을 잡아 두면 두 요청 모두 선물함 줄 잠금 뒤에서(또는 잠금이 없으면 개수를 세기 전에) 멈춘다 — 풀리는 순간 확실히 겹친다
    const hold = await holdRowLock(`select 1 from public.revgift_box_applications where id in ('${x}', '${y}') for update`, 1);
    const results = await Promise.all(
      [x, y].map((app) => haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: app, p_excluded: false })),
    );
    await hold.released;
    expect(results.map((r) => r.data ?? r.error?.code).sort()).toEqual(["P0023", "applied"]);
    expect(Number(psql(`select count(*) from public.revgift_box_applications where box_id = '${boxId}' and status = 'applied'`))).toBe(2);
  });
});

describe("INV-GB7: 신청 관리 — 주인 본인만, open 일 때만 제외·다시 넣기", () => {
  it("INV-GB7 S7: 하루가 별빛 신청을 제외 → 다시 누름 → 다시 들어감, 제외된 줄은 목록에 남는다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: true });
    const listed = (await haru.rpc("my_revgift_box", { p_box_id: boxId })).data as { applications: { id: string; status: string }[] };
    expect(listed.applications).toEqual([expect.objectContaining({ id: a, status: "excluded" })]);
    expect((await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: false })).data).toBe("applied");
    expect(appStatus(a)).toBe("applied");
  });

  it("INV-GB7 S7b: 모모가 하루 선물함의 제외·마감·취소·읽기를 부름 → P0002 / null, 변화 없음", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    expect((await momo.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: true })).error?.code).toBe("P0002");
    expect((await momo.rpc("revgift_box_close", { p_box_id: boxId })).error?.code).toBe("P0002");
    expect((await momo.rpc("revgift_box_cancel", { p_box_id: boxId })).error?.code).toBe("P0002");
    expect((await byeolbit.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: true })).error?.code).toBe("P0002");
    expect((await momo.rpc("my_revgift_box", { p_box_id: boxId })).data).toBeNull();
    expect(((await momo.rpc("my_revgift_boxes")).data as unknown[]).length).toBe(0);
    expect(appStatus(a)).toBe("applied");
    expect(boxStatus(boxId)).toBe("open");
    // 하루가 자기 선물함 번호에 모모 선물함의 신청 번호를 붙여 부름 → 그 신청은 하루 선물함에 없다
    const momoBox = psql(
      `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public) values ('${PROFILE.momo}', '${MOMO_CREATOR}', '모모 선물함', 5, true) returning id`,
    ).split(String.fromCharCode(10))[0];
    const m = addApp(momoBox, PROFILE.gureumppang);
    expect((await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: m, p_excluded: true })).error?.code).toBe("P0002");
    expect(appStatus(m)).toBe("applied");
  });

  it("INV-GB7 · INV-GB2 S2b: 마감된 선물함의 제외된 달토끼 다시 넣기 → P0022", async () => {
    const boxId = makeBox({ status: "closed" });
    const a = addApp(boxId, PROFILE.daltokki, "excluded");
    expect((await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: a, p_excluded: false })).error?.code).toBe("P0022");
    expect(appStatus(a)).toBe("excluded");
  });
});

describe("INV-GB9: 크리에이터에게 보이는 팬 정보는 닉네임·신청 시각·상태뿐, 팬에게는 다른 신청자가 보이지 않는다", () => {
  it("INV-GB9 S9·S9b: 신청 관리 창의 신청 줄 칸은 id·nickname·applied_at·status 넷, 신청을 거둔 팬은 없다", async () => {
    const boxId = makeBox();
    addApp(boxId, PROFILE.byeolbit);
    addApp(boxId, PROFILE.gureumppang, "excluded");
    addApp(boxId, PROFILE.somsatang, "withdrawn");
    const box = (await haru.rpc("my_revgift_box", { p_box_id: boxId })).data as Record<string, unknown> & { applications: Record<string, unknown>[] };
    // 3부(20261109000001)가 6자리·보낸/받은 상자 수·명세서와 신청마다 고른 구간을 더했다 — 사람 칸은 여전히 닉네임뿐
    expect(Object.keys(box).sort()).toEqual([
      "applications",
      "capacity",
      "carton_count",
      "cartons_received",
      "created_at",
      "description",
      "ended_at",
      "id",
      "inbound_code",
      "invite_token",
      "invoice",
      "is_public",
      "name",
      "status",
    ]);
    // 2026-11-09: 대기 순번(waitlist_no — 대기 신청이 아니면 null)이 더해졌다
    expect(box.applications.map((a) => Object.keys(a).sort())).toEqual([
      ["applied_at", "chosen_tier", "copy_kept", "id", "nickname", "status", "waitlist_no"],
      ["applied_at", "chosen_tier", "copy_kept", "id", "nickname", "status", "waitlist_no"],
    ]);
    expect(box.applications.map((a) => a.nickname)).toEqual(["별빛", "구름빵"]);
    const list = (await haru.rpc("my_revgift_boxes")).data as Record<string, unknown>[];
    expect(list).toEqual([expect.objectContaining({ id: boxId, active_count: 1 })]);
  });

  it("INV-GB9 S9c: 별빛이 보는 선물함에는 다른 신청자 수·닉네임·받을 인원이 없다. 제외돼도 「신청함」", async () => {
    const boxId = makeBox();
    addApp(boxId, PROFILE.byeolbit, "excluded");
    addApp(boxId, PROFILE.gureumppang);
    const seen = (await byeolbit.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: null })).data as Record<string, unknown>;
    // 2026-11-09: 자기 대기 순번(waitlist_no — 대기가 아니면 null)이 더해졌다
    // 2026-11-11: 간단한 설명(description — 크리에이터가 쓴 한 줄, 없으면 null)이 더해졌다
    // 2026-11-10: 다 찼는지(full) 참/거짓 하나 — 숫자(신청 수·받을 인원·대기 수)는 여전히 없다(정할 것 Q6)
    expect(Object.keys(seen).sort()).toEqual(["creator", "delivery", "description", "full", "id", "my_state", "name", "open", "viewer", "waitlist_no"]);
    expect(typeof seen.full).toBe("boolean");
    expect(seen.delivery).toBeNull(); // 송장 출력 전 — 배송 재료 없음(delivery-status INV-DS6)
    expect(seen.my_state).toBe("applied");
    expect(JSON.stringify(seen)).not.toContain("구름빵");
    // 크리에이터 상세의 입구 — 공개·open 선물함 이름뿐, 로그인 없이도
    const entry = (await anonClient().rpc("creator_open_revgift_boxes", { p_creator_id: HARU_CREATOR })).data as Record<string, unknown>[];
    expect(entry).toEqual([{ id: boxId, name: "시험 선물함", description: null }]);
    makeBox({ isPublic: false });
    makeBox({ status: "closed" });
    expect(((await anonClient().rpc("creator_open_revgift_boxes", { p_creator_id: HARU_CREATOR })).data as unknown[]).length).toBe(1);
  });
});

describe("INV-GB8 · INV-GB1: 마감·선물함 취소 — 전환표 밖은 거부", () => {
  // INV-GB8 S8b 「모두 제외된 선물함 마감 → 거부」는 2026-11-09 개정으로 「0명 마감」이 됐다 — revgift-box-waitlist-db 가 본다.

  it("INV-GB1: 마감된 선물함 다시 마감 → P0022. 큰 상자가 입고된 선물함·끝난 선물함 취소 → P0022", async () => {
    const closed = makeBox({ status: "closed" });
    expect((await haru.rpc("revgift_box_close", { p_box_id: closed })).error?.code).toBe("P0022");
    const waiting = makeBox({ status: "awaiting_box" });
    psql(`insert into public.revgift_box_cartons (box_id) values ('${waiting}')`);
    expect((await haru.rpc("revgift_box_cancel", { p_box_id: waiting })).error?.code).toBe("P0022");
    expect(boxStatus(waiting)).toBe("awaiting_box");
    for (const status of ["arrived", "invoiced", "cancelled"]) {
      const b = makeBox({ status });
      expect((await haru.rpc("revgift_box_cancel", { p_box_id: b })).error?.code).toBe("P0022");
      expect(boxStatus(b)).toBe(status);
    }
  });

  it("INV-GB1 S1b: 상태를 직접 고르는 길이 없다 — 화면 키로 선물함 표를 고치지 못한다", async () => {
    const boxId = makeBox();
    await haru.from("revgift_boxes").update({ status: "paid" }).eq("id", boxId);
    expect(boxStatus(boxId)).toBe("open");
  });
});

// ── 여기부터 manual/0031(신청 주소 사본) 이 적용돼야 성공한다 ──

describe("INV-GB6: 신청 = 주소 사본 저장까지 한 처리 (manual/0031 뒤)", () => {
  it("INV-GB6 S6 · INV-GB4 S4: 신청 때 입력한 봉인 주소와 구분 「제주」로 신청 → 사본은 그 값·기록 entered 한 줄, 내 신청 상태는 applied", async () => {
    const boxId = makeBox();
    const envelope = sampleEnvelope();
    const res = await apply(gureum, boxId, { envelope, region: "jeju" });
    expect(res.error).toBeNull();
    const [stored, region] = copyOf(res.data as string).split("|");
    expect(JSON.parse(stored)).toEqual(envelope);
    expect(region).toBe("jeju");
    expect(copyEvents(res.data as string)).toEqual(["entered"]);
    expect((await gureum.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: null })).data).toMatchObject({ my_state: "applied" });
  });
});

describe("INV-GB6: 봉인 없이 신청하는 길이 없다 — 등록 주소를 복사하지 않는다 (manual/0032 뒤)", () => {
  it("INV-GB6 · P17 (실패경로): 봉인·구분 없이 신청 → 22023, 신청 줄·사본·기록 모두 남지 않는다(한 처리)", async () => {
    const boxId = makeBox();
    for (const fan of [byeolbit, somsa]) {
      expect((await apply(fan, boxId)).error?.code).toBe("22023");
    }
    expect(appCount(boxId)).toBe(0);
    expect(psql(`select count(*) from public.revgift_box_address_events e join public.revgift_box_applications a on a.id = e.application_id where a.box_id = '${boxId}'`)).toBe("0");
    // 사본 저장 함수 본문에 등록 주소를 읽는 갈래가 없다(옛 0031 판을 0032 가 바꿨다)
    expect(psql("select prosrc not like '%fan_addresses%' from pg_proc where oid = 'pii.revgift_box_save_copy(uuid, uuid, jsonb, text)'::regprocedure")).toBe("t");
  });
});

describe("INV-GB5 · INV-GB8: 마지막 자리·마감과 신청이 겹쳐도 하나만 (manual/0031 뒤)", () => {
  it("INV-GB5 S5: 인원 2·신청 1, 구름빵·솜사탕이 동시에 신청 → 하나만 정원 안, 다른 하나는 대기 1번(2026-11-09 개정)", async () => {
    const boxId = makeBox({ capacity: 2 });
    addApp(boxId, PROFILE.byeolbit);
    // 두 팬의 팔로우 줄을 잡아 두면 두 신청 모두 선물함 줄 잠금 뒤에서(잠금이 없으면 개수를 세기 전에) 멈춘다
    const hold = await holdRowLock(
      `select 1 from public.follows where creator_id = '${HARU_CREATOR}' and fan_id in ('${PROFILE.gureumppang}', '${PROFILE.somsatang}') for update`,
      1,
    );
    const results = await Promise.all([gureum, somsa].map((f) => apply(f, boxId, { envelope: sampleEnvelope(), region: "none" })));
    await hold.released;
    expect(results.map((r) => r.error)).toEqual([null, null]);
    expect(results.map((r) => appStatus(r.data as string)).sort()).toEqual(["applied", "waitlisted"]);
    expect(Number(psql(`select count(*) from public.revgift_box_applications where box_id = '${boxId}' and status = 'applied'`))).toBe(2);
    const waiting = ((await haru.rpc("my_revgift_box", { p_box_id: boxId })).data as { applications: { status: string; waitlist_no: number | null }[] }).applications;
    expect(waiting.filter((a) => a.status === "waitlisted").map((a) => a.waitlist_no)).toEqual([1]);
  });

  it("INV-GB8 S8: 마감과 신청이 겹침 — 마감이 먼저면 신청은 P0022, 신청이 먼저면 담길 차례 목록에 있다", async () => {
    // 마감이 먼저: 잠금 뒤에 마감을 먼저 줄 세운다
    const first = makeBox();
    addApp(first, PROFILE.byeolbit);
    let hold = await holdRowLock(`select 1 from public.revgift_boxes where id = '${first}' for update`, 1);
    const closing = haru.rpc("revgift_box_close", { p_box_id: first });
    // 0.3초 기다리기만 하면 마감 요청이 늦게 닿을 때 신청이 먼저 줄을 선다 — 마감이 선물함 줄 잠금을 실제로 기다릴 때까지 본다
    for (let i = 0; i < 100; i++) {
      if (psql("select count(*) from pg_stat_activity where wait_event_type = 'Lock' and query like '%revgift_box_close%'") !== "0") break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const late = apply(gureum, first, { envelope: sampleEnvelope(), region: "none" });
    await hold.released;
    expect((await closing).error).toBeNull();
    expect((await late).error?.code).toBe("P0022");
    expect(psql(`select string_agg(status, ',') from public.revgift_box_applications where box_id = '${first}'`)).toBe("selected");

    // 신청이 먼저
    const second = makeBox();
    addApp(second, PROFILE.byeolbit);
    hold = await holdRowLock(`select 1 from public.revgift_boxes where id = '${second}' for update`, 1);
    const early = apply(gureum, second, { envelope: sampleEnvelope(), region: "none" });
    await new Promise((r) => setTimeout(r, 300));
    const closing2 = haru.rpc("revgift_box_close", { p_box_id: second });
    await hold.released;
    expect((await early).error).toBeNull();
    expect((await closing2).data).toBe(2);
    expect(psql(`select string_agg(status, ',') from public.revgift_box_applications where box_id = '${second}'`)).toBe("selected,selected");
  });
});

describe("INV-GB7 · INV-GB1 · Q5: 마감·취소·신청 취소가 주소 사본을 같은 처리에서 지운다 (manual/0031 뒤)", () => {
  it("INV-GB7 S7c (2026-12-09 개정 Q23): 제외된 달토끼가 있는 선물함 마감 → 「다음」 뒤에도 사본은 남고, 상자 요청 + 1주에 달토끼 사본 삭제·지운 기록 한 줄, 담긴 별빛 사본은 그대로", async () => {
    const boxId = makeBox();
    followForTest(PROFILE.daltokki, HARU_CREATOR);
    const a = (await apply(byeolbit, boxId, { envelope: sampleEnvelope(), region: "none" })).data as string;
    const d = (await apply(daltokki, boxId, { envelope: sampleEnvelope(), region: "island" })).data as string;
    await haru.rpc("revgift_box_set_excluded", { p_box_id: boxId, p_application_id: d, p_excluded: true });
    expect(copyOf(d)).not.toBe(""); // 제외만으로는 지우지 않는다(open 동안)
    expect((await haru.rpc("revgift_box_close", { p_box_id: boxId })).data).toBe(1);
    expect(boxStatus(boxId)).toBe("closed");
    expect([appStatus(a), appStatus(d)]).toEqual(["selected", "excluded"]);
    expect(copyOf(d)).not.toBe(""); // 「이전 단계」로 다시 넣을 수 있게 「다음」까지 남긴다(INV-GB8b)
    expect((await haru.rpc("revgift_box_submit_tiers", { p_box_id: boxId, p_tiers: { [a]: "small" } })).error).toBeNull();
    expect(copyOf(d)).not.toBe(""); // 첫 큰 상자 입고나 상자 요청 + 1주까지 남긴다(INV-GB7 Q23)
    psql(`update public.revgift_boxes set box_requested_at = now() - make_interval(hours => (public.revgift_box_rules() ->> 'unselected_copy_hours')::integer) - interval '1 minute' where id = '${boxId}'`);
    psql(`select public.revgift_box_tick()`);
    expect(copyOf(d)).toBe("");
    expect(copyEvents(d)).toEqual(["entered", "deleted:excluded_at_close"]);
    expect(copyOf(a)).not.toBe("");
    // 팬에게: 담긴 별빛은 준비 중, 제외된 달토끼는 마감(제외를 드러내지 않는다 — Q6)
    expect(((await byeolbit.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: null })).data as { my_state: string }).my_state).toBe("preparing");
    expect(((await daltokki.rpc("revgift_box_for_fan", { p_box_id: boxId, p_token: null })).data as { my_state: string }).my_state).toBe("closed");
  });

  it("INV-GB1 · INV-GB20: open 선물함 취소 → cancelled, 신청은 끝, 사본 모두 삭제", async () => {
    const boxId = makeBox();
    const a = (await apply(byeolbit, boxId, { envelope: sampleEnvelope(), region: "none" })).data as string;
    expect((await haru.rpc("revgift_box_cancel", { p_box_id: boxId })).error).toBeNull();
    expect(boxStatus(boxId)).toBe("cancelled");
    expect(appStatus(a)).toBe("ended");
    expect(copyOf(a)).toBe("");
    expect(copyEvents(a)).toEqual(["entered", "deleted:box_cancelled"]);
    expect((await apply(gureum, boxId, { envelope: sampleEnvelope(), region: "none" })).error?.code).toBe("P0022");
  });

  it("INV-GB7 Q5: 신청 받는 중 별빛이 신청 취소 → 사본 삭제, 다시 신청할 수 있다. 마감 뒤에는 취소 P0022", async () => {
    const boxId = makeBox();
    const a = (await apply(byeolbit, boxId, { envelope: sampleEnvelope(), region: "none" })).data as string;
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: boxId })).error).toBeNull();
    expect(appStatus(a)).toBe("withdrawn");
    expect(copyOf(a)).toBe("");
    expect((await daltokki.rpc("revgift_box_withdraw", { p_box_id: boxId })).error?.code).toBe("P0002");
    const again = await apply(byeolbit, boxId, { envelope: sampleEnvelope(), region: "none" });
    expect(again.data).toBe(a);
    expect(appStatus(a)).toBe("applied");
    await haru.rpc("revgift_box_close", { p_box_id: boxId });
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: boxId })).error?.code).toBe("P0022");
    expect(copyOf(a)).not.toBe("");
  });
});
