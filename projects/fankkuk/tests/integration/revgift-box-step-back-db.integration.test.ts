import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { holdRowLock, psql, signedInClient } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 선물 보내기 「이전 단계」 (revgift-box INV-GB8b · GB7 · GB8 · GB1 2026-12-08 개정, S7c·S7d·S7e·S8g~S8m) · 사본 지우는 때(INV-GB7 Q23 2026-12-09, S7f·S7g).
// 선물함 주인은 시드 크리에이터 하루, 다른 크리에이터는 모모. 신청 줄과 주소 사본은 DB 에 바로 넣는다(pii, manual/0031 이 만든 표).

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const MOMO_CREATOR = "00000000-0000-4000-b000-000000000002";

let haru: SupabaseClient;
let momo: SupabaseClient;
let byeolbit: SupabaseClient;
let staff: SupabaseClient;

function deleteBoxes(): void {
  psql(`delete from public.office_unmatched where waybill_no like '7710%'`);
  psql(`delete from public.revgift_boxes where creator_id in ('${HARU_CREATOR}', '${MOMO_CREATOR}')`);
}
let waybillSeq = 0;
function waybill(): string {
  waybillSeq += 1;
  return `7710${String(Date.now() % 1_000_000).padStart(6, "0")}${String(waybillSeq).padStart(2, "0")}`;
}
function makeBox(status = "open"): string {
  return psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status) values ('${PROFILE.haru}', '${HARU_CREATOR}', '시험 선물함', 10, true, '${status}') returning id`,
  ).split("\n")[0]!;
}
/** 신청 하나 + 주소 사본. seconds 로 신청 시각을 벌린다. */
function addApp(boxId: string, fanId: string, status = "applied", seconds = 0): string {
  const id = psql(
    `insert into public.revgift_box_applications (box_id, fan_id, status, applied_at) values ('${boxId}', '${fanId}', '${status}', now() + interval '${seconds} seconds') returning id`,
  ).split("\n")[0]!;
  psql(`insert into pii.revgift_box_addresses (application_id, envelope, surcharge_region) values ('${id}', '${JSON.stringify(sampleEnvelope())}'::jsonb, 'none')`);
  return id;
}
const boxStatus = (boxId: string) => psql(`select status from public.revgift_boxes where id = '${boxId}'`);
const appStatus = (appId: string) => psql(`select status from public.revgift_box_applications where id = '${appId}'`);
const hasCopy = (appId: string) => psql(`select count(*) from pii.revgift_box_addresses where application_id = '${appId}'`) === "1";
const copyEvents = (appId: string) => {
  const out = psql(`select event || coalesce(':' || reason, '') from public.revgift_box_address_events where application_id = '${appId}' order by at, id`);
  return out === "" ? [] : out.split("\n");
};
const codeAndAsked = (boxId: string) => psql(`select coalesce(inbound_code, '') || '|' || coalesce(box_requested_at::text, '') from public.revgift_boxes where id = '${boxId}'`);
const tierOf = (appId: string) => psql(`select coalesce(chosen_tier, '') from public.revgift_box_applications where id = '${appId}'`);

async function close(boxId: string, waitlisted: string[] = []) {
  return haru.rpc("revgift_box_close", { p_box_id: boxId, p_waitlisted: waitlisted });
}
async function repick(who: SupabaseClient, boxId: string, appId: string, to: string) {
  return who.rpc("revgift_box_repick", { p_box_id: boxId, p_application_id: appId, p_to: to });
}
async function submit(boxId: string, apps: string[], tier = "small") {
  return haru.rpc("revgift_box_submit_tiers", { p_box_id: boxId, p_tiers: Object.fromEntries(apps.map((a) => [a, tier])) });
}
async function back(who: SupabaseClient, boxId: string) {
  return who.rpc("revgift_box_back_to_tiers", { p_box_id: boxId });
}
async function receive(code: string) {
  return staff.rpc("office_gift_box_receive", { p_code: code, p_waybill_no: waybill(), p_cod_fee_krw: 0, p_shelf: "A-1" });
}
type OwnerApp = { id: string; status: string; copy_kept: boolean };
async function ownerApps(boxId: string): Promise<OwnerApp[]> {
  return ((await haru.rpc("my_revgift_box", { p_box_id: boxId })).data as { applications: OwnerApp[] }).applications;
}

beforeAll(async () => {
  [haru, momo, byeolbit, staff] = await Promise.all(["haru_creator", "momo_creator", "byeolbit_fan", "fankkuk_staff"].map((l) => signedInClient(l)));
  deleteBoxes();
});
beforeEach(() => deleteBoxes());
afterAll(() => deleteBoxes());

const unselectedHours = () => Number(psql(`select (public.revgift_box_rules() ->> 'unselected_copy_hours')::integer`));
/** 처음 상자 요청 시각을 지금 - (기한 - minutesLeft 분) 으로 옮긴다. minutesLeft 가 음수면 기한이 지난 것. */
function askedAgo(boxId: string, minutesLeft: number): void {
  psql(`update public.revgift_boxes set box_requested_at = now() - make_interval(hours => ${unselectedHours()}) + make_interval(mins => ${minutesLeft}) where id = '${boxId}'`);
}
const tick = () => psql(`select public.revgift_box_tick()`);

describe("INV-GB7 Q23 (2026-12-09 개정): 제외·고르지 않은 대기 사본은 첫 큰 상자 입고나 처음 상자 요청 + 1주 중 먼저 오는 때 지운다", () => {
  it("INV-GB7 S7c·S7d: 마감·「다음」 뒤에도 제외·대기 사본이 남고, 첫 큰 상자 입고 처리 안에서 지워진다(까닭 둘), 담긴 신청 사본은 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    const g = addApp(boxId, PROFILE.gureumppang, "waitlisted", 2);
    const s = addApp(boxId, PROFILE.somsatang, "waitlisted", 3);
    expect((await close(boxId, [g])).data).toBe(2);
    expect([appStatus(a), appStatus(d), appStatus(g), appStatus(s)]).toEqual(["selected", "excluded", "selected", "waitlisted"]);
    expect([hasCopy(d), hasCopy(s)]).toEqual([true, true]);
    expect((await submit(boxId, [a, g])).error).toBeNull();
    expect([hasCopy(d), hasCopy(s)]).toEqual([true, true]);
    expect(((await receive(codeAndAsked(boxId).split("|")[0]!)).data as { result: string }).result).toBe("received");
    expect([hasCopy(d), hasCopy(s)]).toEqual([false, false]);
    expect(copyEvents(d)).toEqual(["deleted:excluded_at_close"]);
    expect(copyEvents(s)).toEqual(["deleted:waitlist_at_close"]);
    expect([hasCopy(a), hasCopy(g)]).toEqual([true, true]);
  });

  it("INV-GB7 S7f: 처음 상자 요청 + 기한 1분 전에는 자동 처리가 사본을 두고, 지나면 제외·대기 사본만 지운다 — 선물함은 awaiting_box 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    const s = addApp(boxId, PROFILE.somsatang, "waitlisted", 2);
    {
      await close(boxId);
      await submit(boxId, [a]);
      askedAgo(boxId, 1);
      tick();
      expect([hasCopy(d), hasCopy(s)]).toEqual([true, true]);
      askedAgo(boxId, -1);
      // 돌려주는 「지운 사본 수」는 선물함 수가 아니라 지운 사본 건수다(이 선물함에서 2건)
      expect(Number((JSON.parse(tick()) as { copies_dropped: number }).copies_dropped)).toBeGreaterThanOrEqual(2);
      expect([hasCopy(d), hasCopy(s)]).toEqual([false, false]);
      expect(copyEvents(d)).toEqual(["deleted:excluded_at_close"]);
      expect(copyEvents(s)).toEqual(["deleted:waitlist_at_close"]);
      expect(hasCopy(a)).toBe(true);
      expect(boxStatus(boxId)).toBe("awaiting_box");
      expect([appStatus(a), appStatus(d), appStatus(s)]).toEqual(["selected", "excluded", "waitlisted"]);
    }
  });

  it("INV-GB7 S7f: 「이전 단계」로 돌아와 있어도 처음 상자 요청부터 센다 — 지나면 지워지고 선물함은 closed 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    await submit(boxId, [a]);
    await back(haru, boxId);
    askedAgo(boxId, 1);
    tick();
    expect(hasCopy(d)).toBe(true);
    askedAgo(boxId, -1);
    tick();
    expect(hasCopy(d)).toBe(false);
    expect(hasCopy(a)).toBe(true);
    expect(boxStatus(boxId)).toBe("closed");
  });

  it("INV-GB7 (실패경로): 상자를 아직 요청하지 않은 마감 선물함은 1주 기한 대상이 아니다, 「이전 단계」로 돌아와 보류된 큰 상자는 사본을 지우지 않는다", async () => {
    const boxId = makeBox();
    addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    psql(`update public.revgift_boxes set closed_at = now() - interval '1 minute' where id = '${boxId}'`);
    tick();
    expect(hasCopy(d)).toBe(true);
    const box2 = makeBox();
    const a2 = addApp(box2, PROFILE.byeolbit, "applied", 0);
    const d2 = addApp(box2, PROFILE.daltokki, "excluded", 1);
    await close(box2);
    await submit(box2, [a2]);
    const code = codeAndAsked(box2).split("|")[0]!;
    await back(haru, box2);
    expect(((await receive(code)).data as { result: string }).result).toBe("held");
    expect(hasCopy(d2)).toBe(true);
  });

  it("INV-GB7 S7e: 보낼 팬 0명 마감은 끝이라 제외·대기 사본을 마감 처리에서 바로 지운다", async () => {
    const boxId = makeBox();
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 0);
    const s = addApp(boxId, PROFILE.somsatang, "waitlisted", 1);
    expect((await close(boxId)).data).toBe(0);
    expect([hasCopy(d), hasCopy(s)]).toEqual([false, false]);
    expect(copyEvents(d)).toEqual(["deleted:excluded_at_close"]);
    expect(copyEvents(s)).toEqual(["deleted:waitlist_at_close"]);
  });
});

describe("INV-GB8b ①: 상자 고르기 → 보낼 팬 정하기 (마감한 채 다시 고르기)", () => {
  it("INV-GB8b S8g: 마감 뒤 별빛을 빼고 대기 구름빵을 넣으면 둘 다 바뀌고 사본은 첫 큰 상자 입고 전까지 남는다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "applied", 1);
    const g = addApp(boxId, PROFILE.gureumppang, "waitlisted", 2);
    await close(boxId);
    expect((await repick(haru, boxId, a, "excluded")).data).toBe("excluded");
    expect((await repick(haru, boxId, g, "selected")).data).toBe("selected");
    expect([appStatus(a), appStatus(d), appStatus(g), boxStatus(boxId)]).toEqual(["excluded", "selected", "selected", "closed"]);
    expect(hasCopy(a)).toBe(true);
    // 정원과 무관하게 다시 넣기·대기로 돌리기도 된다
    expect((await repick(haru, boxId, a, "selected")).data).toBe("selected");
    expect((await repick(haru, boxId, g, "waitlisted")).data).toBe("waitlisted");
    expect((await submit(boxId, [a, d])).error).toBeNull();
    expect([hasCopy(a), hasCopy(d), hasCopy(g)]).toEqual([true, true, true]);
    await receive(codeAndAsked(boxId).split("|")[0]!);
    expect([hasCopy(a), hasCopy(d), hasCopy(g)]).toEqual([true, true, false]);
  });

  it("INV-GB8b S8h (실패경로): 모모(다른 크리에이터)·별빛(팬)이 다시 고르기를 부르면 거부, 변화 없음", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    for (const who of [momo, byeolbit]) {
      expect((await repick(who, boxId, a, "excluded")).error).not.toBeNull();
    }
    expect(appStatus(a)).toBe("selected");
  });

  it("INV-GB8b S8i (실패경로): 0명 마감·open·awaiting_box 선물함에서는 다시 고르기를 거부한다, 틀린 상태 값도 거부", async () => {
    const zero = makeBox();
    const z = addApp(zero, PROFILE.byeolbit, "excluded");
    await close(zero);
    expect((await repick(haru, zero, z, "selected")).error?.code).toBe("P0022");
    const open = makeBox();
    const o = addApp(open, PROFILE.byeolbit);
    expect((await repick(haru, open, o, "excluded")).error?.code).toBe("P0022");
    const sent = makeBox();
    const s = addApp(sent, PROFILE.byeolbit);
    await close(sent);
    await submit(sent, [s]);
    expect((await repick(haru, sent, s, "excluded")).error?.code).toBe("P0022");
    expect([appStatus(z), appStatus(o), appStatus(s)]).toEqual(["excluded", "applied", "selected"]);
    const c = makeBox();
    const x = addApp(c, PROFILE.byeolbit);
    await close(c);
    expect((await repick(haru, c, x, "applied")).error?.code).toBe("22023");
    // 다른 선물함의 신청은 찾을 수 없다
    expect((await repick(haru, c, s, "excluded")).error?.code).toBe("P0002");
  });

  it("INV-GB1 · INV-GB8b (실패경로): 마지막 보낼 팬은 제외로도 대기로도 옮기지 못한다 — 두 명이면 한 명은 뺄 수 있다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "applied", 1);
    await close(boxId);
    expect((await repick(haru, boxId, a, "excluded")).error).toBeNull();
    for (const to of ["excluded", "waitlisted"]) expect((await repick(haru, boxId, d, to)).error?.code).toBe("P0030");
    expect([appStatus(a), appStatus(d)]).toEqual(["excluded", "selected"]);
    // 보낼 팬으로 그대로 두는 것은 막지 않는다
    expect((await repick(haru, boxId, d, "selected")).error).toBeNull();
  });

  it("INV-GB8b (동시): 보낼 팬 두 명을 동시에 빼도 선물함 줄 잠금 뒤에 세므로 한 명은 남는다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "applied", 1);
    await close(boxId);
    const hold = await holdRowLock(`select 1 from public.revgift_boxes where id = '${boxId}' for update`, 1);
    const both = [repick(haru, boxId, a, "excluded"), repick(haru, boxId, d, "excluded")];
    await hold.released;
    const codes = (await Promise.all(both)).map((r) => r.error?.code ?? "ok").sort();
    expect(codes).toEqual(["P0030", "ok"]);
    expect(Number(psql(`select count(*) from public.revgift_box_applications where box_id = '${boxId}' and status = 'selected'`))).toBe(1);
  });
});

describe("INV-GB8b ②: 큰 상자 보내기 → 상자 고르기", () => {
  it("INV-GB8b S8j: 입고 전 「이전 단계」 → closed, 6자리·요청 시각·구간 그대로, 다시 「다음」도 같은 6자리·같은 요청 시각", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a], "medium");
    const first = codeAndAsked(boxId);
    expect(first).toMatch(/^[0-9A-Z]{6}\|/);
    expect((await back(haru, boxId)).error).toBeNull();
    expect([boxStatus(boxId), codeAndAsked(boxId), tierOf(a)]).toEqual(["closed", first, "medium"]);
    // 돌아가 있는 동안 주인 화면에는 6자리를 보이지 않는다
    expect(((await haru.rpc("my_revgift_box", { p_box_id: boxId })).data as { inbound_code: string | null }).inbound_code).toBeNull();
    expect((await submit(boxId, [a], "large")).data).toBe(first.split("|")[0]);
    expect([boxStatus(boxId), codeAndAsked(boxId), tierOf(a)]).toEqual(["awaiting_box", first, "large"]);
  });

  it("INV-GB8b S8j: 보낸 상자 수를 바꾼 뒤 돌아갔다 다시 「다음」을 눌러도 보낸 상자 수는 그대로다(6자리 재사용 갈래)", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a]);
    expect((await haru.rpc("revgift_box_set_carton_count", { p_box_id: boxId, p_count: 3 })).error).toBeNull();
    await back(haru, boxId);
    await submit(boxId, [a]);
    expect(psql(`select carton_count from public.revgift_boxes where id = '${boxId}'`)).toBe("3");
  });

  it("INV-GB8b · INV-GB10 (실패경로): 6자리가 무효가 된 awaiting_box 는 돌아가지 못하고, 무효 6자리를 가진 closed 의 「다음」은 새 6자리를 발급한다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a]);
    const old = codeAndAsked(boxId).split("|")[0]!;
    psql(`update public.revgift_boxes set code_voided_at = now() where id = '${boxId}'`);
    expect((await back(haru, boxId)).error?.code).toBe("P0022");
    expect(boxStatus(boxId)).toBe("awaiting_box");
    // 무효 6자리를 가진 채 closed 인 선물함(정상 흐름에는 없지만 재사용 갈래의 조건을 붙든다)
    psql(`update public.revgift_boxes set status = 'closed' where id = '${boxId}'`);
    const fresh = (await submit(boxId, [a])).data as string;
    expect(fresh).toMatch(/^[0-9A-Z]{6}$/);
    expect(fresh).not.toBe(old);
    expect(psql(`select code_voided_at is null from public.revgift_boxes where id = '${boxId}'`)).toBe("t");
  });

  it("INV-GB8b S8k (실패경로): 큰 상자가 하나라도 들어온 뒤의 「이전 단계」, 다른 크리에이터의 「이전 단계」, closed 에서의 「이전 단계」는 거부", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a]);
    expect((await back(momo, boxId)).error).not.toBeNull();
    expect(boxStatus(boxId)).toBe("awaiting_box");
    expect(((await receive(codeAndAsked(boxId).split("|")[0]!)).data as { result: string }).result).toBe("received");
    expect((await back(haru, boxId)).error?.code).toBe("P0022");
    expect(boxStatus(boxId)).toBe("arrived");
    // 상태가 awaiting_box 로 남아 있어도 들어온 큰 상자가 있으면 거부 — 상태 검사와 따로 입고 검사를 본다
    psql(`update public.revgift_boxes set status = 'awaiting_box' where id = '${boxId}'`);
    expect((await back(haru, boxId)).error?.code).toBe("P0022");
    expect(boxStatus(boxId)).toBe("awaiting_box");
    const c = makeBox();
    addApp(c, PROFILE.byeolbit);
    await close(c);
    expect((await back(haru, c)).error?.code).toBe("P0022");
  });

  it("INV-GB8b S8l: 1주 기한 전에 돌아오면 뺀 팬을 다시 넣을 수 있다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    await submit(boxId, [a]);
    await back(haru, boxId);
    expect((await ownerApps(boxId)).find((x) => x.id === d)?.copy_kept).toBe(true);
    expect((await repick(haru, boxId, d, "selected")).error).toBeNull();
    expect(appStatus(d)).toBe("selected");
  });

  it("INV-GB8b S8l (실패경로): 1주 기한으로 사본이 지워진 신청은 돌아가서도 다시 넣지 못한다 — 주인 화면에 copy_kept 거짓", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    expect((await ownerApps(boxId)).find((x) => x.id === d)?.copy_kept).toBe(true);
    await submit(boxId, [a]);
    await back(haru, boxId);
    askedAgo(boxId, -1);
    tick();
    expect((await ownerApps(boxId)).map((x) => [x.id, x.copy_kept])).toEqual([
      [a, true],
      [d, false],
    ]);
    expect((await repick(haru, boxId, d, "selected")).error?.code).toBe("P0029");
    expect(appStatus(d)).toBe("excluded");
    // 사본이 남은 대기를 넣은 뒤에는 처음 보낼 팬을 뺐다 다시 넣을 수 있다
    const g = addApp(boxId, PROFILE.gureumppang, "waitlisted", 2);
    expect((await repick(haru, boxId, g, "selected")).error).toBeNull();
    expect((await repick(haru, boxId, a, "excluded")).error).toBeNull();
    expect((await repick(haru, boxId, a, "selected")).error).toBeNull();
  });

  it("INV-GB8b S8m: 돌아가 있는 동안 그 6자리로 온 큰 상자는 입고되지 않고 보류, 선물함은 closed 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a]);
    const code = codeAndAsked(boxId).split("|")[0]!;
    await back(haru, boxId);
    expect(((await receive(code)).data as { result: string }).result).toBe("held");
    expect(boxStatus(boxId)).toBe("closed");
    expect(psql(`select count(*) from public.revgift_box_cartons where box_id = '${boxId}'`)).toBe("0");
  });

  it("INV-GB8b (동시): 입고가 선물함 줄을 먼저 잡으면 「이전 단계」는 바뀐 상태(arrived)로 다시 판정돼 거부된다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit);
    await close(boxId);
    await submit(boxId, [a]);
    const code = codeAndAsked(boxId).split("|")[0]!;
    const hold = await holdRowLock(`select 1 from public.revgift_boxes where id = '${boxId}' for update`, 1);
    const arriving = receive(code);
    await new Promise((r) => setTimeout(r, 300));
    const going = back(haru, boxId);
    await hold.released;
    expect(((await arriving).data as { result: string }).result).toBe("received");
    expect((await going).error?.code).toBe("P0022");
    expect(boxStatus(boxId)).toBe("arrived");
  });
});

describe("INV-GB8b: 탈퇴한 팬은 돌아가 있는 선물함에 다시 담기지 않는다", () => {
  it("INV-GB8b: 끝나지 않은 closed 선물함의 제외·대기 신청은 탈퇴 처리에서 신청 취소로 닫히고 사본이 지워진다, 담긴 신청은 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    const box2 = makeBox();
    addApp(box2, PROFILE.byeolbit, "applied", 0);
    const g = addApp(box2, PROFILE.daltokki, "waitlisted", 1);
    await close(box2);
    expect(psql(`select public.revgift_box_close_excluded_for_withdrawal('${PROFILE.daltokki}')`)).toBe("2");
    expect([appStatus(a), appStatus(d), appStatus(g)]).toEqual(["selected", "withdrawn", "withdrawn"]);
    expect([hasCopy(d), hasCopy(g)]).toEqual([false, false]);
    expect(copyEvents(d)).toEqual(["deleted:withdrawn"]);
    expect((await repick(haru, boxId, d, "selected")).error?.code).toBe("P0002");
    expect((await repick(haru, box2, g, "selected")).error?.code).toBe("P0002");
    expect(psql(`select public.revgift_box_close_excluded_for_withdrawal('${PROFILE.byeolbit}')`)).toBe("0");
  });
});

describe("INV-GB7 Q23: 사본이 남은 동안 고르지 않은 팬은 스스로 신청을 취소하고, 탈퇴도 큰 상자 입고 전까지 닫는다", () => {
  it("INV-GB7 S7g: 「다음」 뒤 뺀 팬은 신청을 취소할 수 있다 — 신청 취소·사본 삭제, 담긴 팬과 선물함은 그대로", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.daltokki, "applied", 0);
    const d = addApp(boxId, PROFILE.byeolbit, "excluded", 1);
    await close(boxId);
    await submit(boxId, [a]);
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: boxId })).error).toBeNull();
    expect(appStatus(d)).toBe("withdrawn");
    expect(hasCopy(d)).toBe(false);
    expect(copyEvents(d)).toEqual(["deleted:withdrawn"]);
    expect([appStatus(a), hasCopy(a), boxStatus(boxId)]).toEqual(["selected", true, "awaiting_box"]);
  });

  it("INV-GB7 S7g: 「이전 단계」로 돌아와 closed 인 선물함의 대기 팬도 신청을 취소할 수 있다. 1주 기한으로 사본이 이미 지워진 뒤의 취소는 상태만 바뀌고 지운 기록은 늘지 않는다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.daltokki, "applied", 0);
    const w = addApp(boxId, PROFILE.byeolbit, "waitlisted", 1);
    await close(boxId);
    await submit(boxId, [a]);
    await back(haru, boxId);
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: boxId })).error).toBeNull();
    expect([appStatus(w), hasCopy(w), boxStatus(boxId)]).toEqual(["withdrawn", false, "closed"]);
    expect(copyEvents(w)).toEqual(["deleted:withdrawn"]);
    const box2 = makeBox();
    const a2 = addApp(box2, PROFILE.daltokki, "applied", 0);
    const d2 = addApp(box2, PROFILE.byeolbit, "excluded", 1);
    await close(box2);
    await submit(box2, [a2]);
    askedAgo(box2, -1);
    tick();
    expect(copyEvents(d2)).toEqual(["deleted:excluded_at_close"]);
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: box2 })).error).toBeNull();
    expect(appStatus(d2)).toBe("withdrawn");
    expect(copyEvents(d2)).toEqual(["deleted:excluded_at_close"]);
  });

  it("INV-GB7 S7g (실패경로): 담긴 팬은 마감 뒤 취소하지 못하고, 첫 큰 상자가 들어온 뒤의 뺀 팬도 취소하지 못한다", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    await close(boxId);
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: boxId })).error?.code).toBe("P0022");
    expect([appStatus(a), hasCopy(a)]).toEqual(["selected", true]);
    const box2 = makeBox();
    const a2 = addApp(box2, PROFILE.daltokki, "applied", 0);
    const d2 = addApp(box2, PROFILE.byeolbit, "excluded", 1);
    await close(box2);
    await submit(box2, [a2]);
    await receive(codeAndAsked(box2).split("|")[0]!);
    expect((await byeolbit.rpc("revgift_box_withdraw", { p_box_id: box2 })).error?.code).toBe("P0022");
    expect(appStatus(d2)).toBe("excluded");
  });

  it("INV-GB7: awaiting_box 선물함의 제외·대기 신청도 탈퇴 처리에서 닫히고 사본이 지워진다, 입고 뒤(arrived)는 대상 아님", async () => {
    const boxId = makeBox();
    const a = addApp(boxId, PROFILE.byeolbit, "applied", 0);
    const d = addApp(boxId, PROFILE.daltokki, "excluded", 1);
    await close(boxId);
    await submit(boxId, [a]);
    const box2 = makeBox();
    const a2 = addApp(box2, PROFILE.byeolbit, "applied", 0);
    const g2 = addApp(box2, PROFILE.daltokki, "waitlisted", 1);
    await close(box2);
    await submit(box2, [a2]);
    psql(`update public.revgift_boxes set status = 'arrived' where id = '${box2}'`);
    expect(psql(`select public.revgift_box_close_excluded_for_withdrawal('${PROFILE.daltokki}')`)).toBe("1");
    expect([appStatus(d), hasCopy(d)]).toEqual(["withdrawn", false]);
    expect(appStatus(g2)).toBe("waitlisted");
  });
});
