import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, psql, signedInClient } from "./helpers";
import { PROFILE } from "./revgift-helpers";

// 운영자의 「상자를 기다리는 선물함」 목록(revgift-box INV-GB27, S27~S27d)과 선반을 비운 입고·보류(같은 날 사용자 「선반은 준비돼 있지 않으니 입력하지 않아도 되게」).
// 시험 데이터는 DB 에 바로 넣는다. 다른 시험·다른 세션의 선물함을 지우지 않도록 이 파일이 만든 선물함 id 와 송장 앞자리(7710)만 지운다.
// 마감 시각은 2000년대로 넣어 목록 맨 앞에 오게 한다 — 목록은 마감 오래된 순이다.

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const made: string[] = [];
let staff: SupabaseClient;
let admin: SupabaseClient;
let haru: SupabaseClient;
let byeolbit: SupabaseClient;

let waybillSeq = 0;
function waybill(): string {
  waybillSeq += 1;
  return `7710${String(Date.now() % 1_000_000).padStart(6, "0")}${String(waybillSeq).padStart(2, "0")}`;
}

type BoxOpts = { status: string; closedAt?: string | null; cartonCount?: number | null; code?: boolean; voided?: boolean; name?: string };
function makeBox(o: BoxOpts): string {
  const code = o.code ?? o.status !== "open";
  const id = psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, code_voided_at, closed_at, carton_count)
     values ('${PROFILE.haru}', '${HARU_CREATOR}', '${o.name ?? "기다림 시험"}', 10, true, '${o.status}',
             ${code ? "public.inbound_code_draw()" : "null"}, ${o.voided ? "now()" : "null"},
             ${o.closedAt === undefined ? "null" : o.closedAt === null ? "null" : `'${o.closedAt}'`},
             ${o.cartonCount == null ? "null" : o.cartonCount}) returning id`,
  ).split("\n")[0]!;
  made.push(id);
  return id;
}
function addApp(boxId: string, fanId: string, status: string): void {
  psql(`insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier) values ('${boxId}', '${fanId}', '${status}', 'small')`);
}
function addCarton(boxId: string): void {
  psql(`insert into public.revgift_box_cartons (box_id, cod_fee_krw, waybill_no) values ('${boxId}', 0, '${waybill()}')`);
}
const codeOf = (boxId: string) => psql(`select coalesce(inbound_code, '') from public.revgift_boxes where id = '${boxId}'`);
const heldShelf = (no: string) => psql(`select coalesce(shelf, '<null>') from public.office_unmatched where waybill_no = '${no}'`);

type Row = {
  id: string;
  creator_name: string;
  name: string;
  status: string;
  inbound_code: string | null;
  closed_at: string | null;
  fan_count: number;
  carton_count: number | null;
  cartons_received: number;
  measured_count: number;
};
async function waiting(client: SupabaseClient): Promise<Row[]> {
  const r = await client.rpc("office_gift_box_waiting");
  if (r.error) throw new Error(`office_gift_box_waiting: ${r.error.code} ${r.error.message}`);
  return r.data as Row[];
}
const mine = (rows: Row[]) => rows.filter((r) => made.includes(r.id));

function cleanup(): void {
  psql(`delete from public.office_unmatched where waybill_no like '7710%'`);
  if (made.length) psql(`delete from public.revgift_boxes where id in (${made.map((x) => `'${x}'`).join(",")})`);
}

beforeAll(async () => {
  [staff, admin, haru, byeolbit] = await Promise.all(["fankkuk_staff", "fankkuk_admin", "haru_creator", "byeolbit_fan"].map((l) => signedInClient(l)));
});
afterAll(() => cleanup());

describe("INV-GB27: 운영자는 마감했고 보낼 팬이 있으며 명세서 전인 선물함을 목록으로 본다", () => {
  let closedBox = "";
  let awaitingBox = "";
  let arrivedBox = "";
  let heldBox = "";
  const outside: string[] = [];

  beforeAll(() => {
    // 들어가는 넷 — 마감 오래된 순서로 closed → awaiting_box → arrived → held
    closedBox = makeBox({ status: "closed", code: false, closedAt: "2000-01-01T00:00:00Z" });
    addApp(closedBox, PROFILE.byeolbit, "selected");
    addApp(closedBox, PROFILE.daltokki, "excluded");
    awaitingBox = makeBox({ status: "awaiting_box", closedAt: "2000-01-02T00:00:00Z", cartonCount: 3 });
    addApp(awaitingBox, PROFILE.byeolbit, "selected");
    addApp(awaitingBox, PROFILE.gureumppang, "selected");
    arrivedBox = makeBox({ status: "arrived", closedAt: "2000-01-03T00:00:00Z", cartonCount: null });
    addApp(arrivedBox, PROFILE.byeolbit, "measured");
    addApp(arrivedBox, PROFILE.gureumppang, "selected");
    addApp(arrivedBox, PROFILE.somsatang, "selected");
    addCarton(arrivedBox);
    addCarton(arrivedBox);
    heldBox = makeBox({ status: "held", closedAt: "2000-01-04T00:00:00Z", cartonCount: 1 });
    addApp(heldBox, PROFILE.byeolbit, "measured");
    addCarton(heldBox);
    // 빠지는 것 — 신청 받는 중 · 0명 마감 · 명세서 뒤 · 취소 · 반송
    const open = makeBox({ status: "open", closedAt: null });
    addApp(open, PROFILE.byeolbit, "applied");
    const emptyClosed = makeBox({ status: "closed", code: false, closedAt: "2000-01-01T00:00:00Z" });
    addApp(emptyClosed, PROFILE.byeolbit, "excluded");
    addApp(emptyClosed, PROFILE.gureumppang, "withdrawn");
    const invoiced = makeBox({ status: "invoiced", voided: true, closedAt: "2000-01-01T00:00:00Z" });
    addApp(invoiced, PROFILE.byeolbit, "measured");
    const cancelled = makeBox({ status: "cancelled", voided: true, closedAt: "2000-01-01T00:00:00Z" });
    addApp(cancelled, PROFILE.byeolbit, "selected");
    const returning = makeBox({ status: "returning", voided: true, closedAt: "2000-01-01T00:00:00Z" });
    addApp(returning, PROFILE.byeolbit, "missing");
    outside.push(open, emptyClosed, invoiced, cancelled, returning);
  });

  it("INV-GB27 (S27): 직원·대표 모두 목록을 받고, 넷이 마감 오래된 순서로 나온다", async () => {
    for (const client of [staff, admin]) {
      const rows = mine(await waiting(client));
      expect(rows.map((r) => r.id)).toEqual([closedBox, awaitingBox, arrivedBox, heldBox]);
      expect(rows.map((r) => r.status)).toEqual(["closed", "awaiting_box", "arrived", "held"]);
    }
  });

  it("INV-GB27 (S27b, 실패경로): 신청 받는 중 · 0명 마감 · 명세서 뒤 · 취소 · 반송 선물함은 목록에 없다", async () => {
    const ids = (await waiting(staff)).map((r) => r.id);
    for (const id of outside) expect(ids).not.toContain(id);
  });

  it("INV-GB27 (S27): 줄의 숫자 — 보낼 팬 수 · 크리에이터가 적은 보낸 상자 수 · 도착한 상자 수 · 실측한 선물 수", async () => {
    const byId = new Map(mine(await waiting(staff)).map((r) => [r.id, r]));
    expect(byId.get(closedBox)).toMatchObject({ fan_count: 1, carton_count: null, cartons_received: 0, measured_count: 0 });
    expect(byId.get(awaitingBox)).toMatchObject({ fan_count: 2, carton_count: 3, cartons_received: 0, measured_count: 0 });
    expect(byId.get(arrivedBox)).toMatchObject({ fan_count: 3, carton_count: null, cartons_received: 2, measured_count: 1 });
    expect(byId.get(heldBox)).toMatchObject({ fan_count: 1, carton_count: 1, cartons_received: 1, measured_count: 1 });
    const creatorName = psql(`select name from public.creators where id = '${HARU_CREATOR}'`);
    expect(byId.get(awaitingBox)?.creator_name).toBe(creatorName);
  });

  it("INV-GB27 (S27c): 6자리는 전체가 보이고(마감 전 상자 고르는 중이면 없음), 팬 정보·초대 토큰 칸은 없다", async () => {
    const rows = mine(await waiting(staff));
    const awaiting = rows.find((r) => r.id === awaitingBox)!;
    expect(awaiting.inbound_code).toBe(codeOf(awaitingBox));
    expect(awaiting.inbound_code).toMatch(/^[0-9A-Z]{6}$/);
    expect(rows.find((r) => r.id === closedBox)!.inbound_code).toBeNull();
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual(
        ["carton_count", "cartons_received", "closed_at", "creator_name", "fan_count", "id", "inbound_code", "measured_count", "name", "status"].sort(),
      );
    }
    const text = JSON.stringify(rows);
    const fanNick = psql(`select nickname from public.profiles where id = '${PROFILE.byeolbit}'`);
    expect(text).not.toContain(fanNick);
    expect(text).not.toContain(PROFILE.byeolbit);
  });

  it("INV-GB27 (S27d, 실패경로): 크리에이터·팬은 42501, 로그인 안 한 사람은 실행 권한이 없다", async () => {
    for (const client of [haru, byeolbit]) {
      const r = await client.rpc("office_gift_box_waiting");
      expect(r.error?.code).toBe("42501");
      expect(r.data).toBeNull();
    }
    const anon = await anonClient().rpc("office_gift_box_waiting");
    expect(anon.error).not.toBeNull();
    expect(anon.data).toBeNull();
  });
});

describe("INV-GB13 · office-workflow INV-W5: 선반은 비워도 입고·보류된다(선택, 20자까지)", () => {
  it("INV-GB13: 선물함 큰 상자 입고 — 선반을 비워도(빈 글자·null) 입고된다", async () => {
    const box = makeBox({ status: "awaiting_box", closedAt: "2000-01-05T00:00:00Z" });
    addApp(box, PROFILE.byeolbit, "selected");
    for (const shelf of ["", null]) {
      const r = await staff.rpc("office_gift_box_receive", { p_code: codeOf(box), p_waybill_no: waybill(), p_cod_fee_krw: 0, p_shelf: shelf });
      expect(r.error).toBeNull();
      expect(r.data).toMatchObject({ result: "received", box_id: box });
    }
    expect(psql(`select count(*) from public.revgift_box_cartons where box_id = '${box}'`)).toBe("2");
  });

  it("INV-GB13 (실패경로): 선반이 20자를 넘으면 그대로 거부(22023), 20자는 받는다", async () => {
    const box = makeBox({ status: "awaiting_box", closedAt: "2000-01-05T00:00:00Z" });
    addApp(box, PROFILE.byeolbit, "selected");
    const long = await staff.rpc("office_gift_box_receive", { p_code: codeOf(box), p_waybill_no: waybill(), p_cod_fee_krw: 0, p_shelf: "가".repeat(21) });
    expect(long.error?.code).toBe("22023");
    const ok = await staff.rpc("office_gift_box_receive", { p_code: codeOf(box), p_waybill_no: waybill(), p_cod_fee_krw: 0, p_shelf: "가".repeat(20) });
    expect(ok.data).toMatchObject({ result: "received" });
  });

  it("INV-GB10 · INV-C6: 무효가 된 6자리 상자를 선반 없이 받으면 보류로 들어가고 선반 칸은 비어 있다", async () => {
    const box = makeBox({ status: "invoiced", voided: true, closedAt: "2000-01-05T00:00:00Z" });
    const no = waybill();
    const r = await staff.rpc("office_gift_box_receive", { p_code: codeOf(box), p_waybill_no: no, p_cod_fee_krw: 0, p_shelf: "" });
    expect(r.data).toMatchObject({ result: "held", box_id: box });
    expect(heldShelf(no)).toBe("<null>");
  });

  it("INV-W5 · INV-C5: 일반 입고 보류 — 택배사·보내는 분 이름만 있으면 선반 없이 기록된다. 이름이 없으면 여전히 다시 묻는다", async () => {
    const no = waybill();
    const r = await staff.rpc("office_scan_inbound", { p_barcode: no, p_code: null, p_carrier: "cj", p_sender_name: "별빛", p_shelf: null });
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ result: "hold", reason: "no_code" });
    expect(heldShelf(no)).toBe("<null>");

    const blank = waybill();
    const b = await staff.rpc("office_scan_inbound", { p_barcode: blank, p_code: null, p_carrier: "cj", p_sender_name: "별빛", p_shelf: "   " });
    expect(b.data).toMatchObject({ result: "hold" });
    expect(heldShelf(blank)).toBe("<null>");

    const kept = waybill();
    await staff.rpc("office_scan_inbound", { p_barcode: kept, p_code: null, p_carrier: "cj", p_sender_name: "별빛", p_shelf: "T-W1" });
    expect(heldShelf(kept)).toBe("T-W1");

    const noName = waybill();
    const asked = await staff.rpc("office_scan_inbound", { p_barcode: noName, p_code: null, p_carrier: "cj", p_sender_name: null, p_shelf: null });
    expect(asked.data).toMatchObject({ result: "need_details", reason: "no_code" });
    expect(psql(`select count(*) from public.office_unmatched where waybill_no = '${noName}'`)).toBe("0");
  });
});
