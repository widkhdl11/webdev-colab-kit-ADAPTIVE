import { afterEach, describe, expect, it } from "vitest";
import { deleteTestOrders, psql, psqlError, signedInClient } from "./helpers";
import { approve, codeOf, deleteTestUnmatched, FAN_PASS, fanSetsWaybill, finishPrint, inspect, paidGift, parcelState, receiveAndLabel, scanInbound, waybill, withOpened } from "./office-helpers";
import { deleteTestRevgifts } from "./revgift-helpers";
import { PHONE_IN_TEXT } from "./pii-shape";

// 작업대 단계별 목록 · 대표의 스캔 없이 넘기기 · 단계 변경 이력 (office-workflow INV-W17·W18, S17~S18f).
// fankkuk_admin = 대표(시드 owner_setting), fankkuk_staff = 직원.

afterEach(() => {
  deleteTestOrders();
  deleteTestRevgifts();
  deleteTestUnmatched();
});

type Change = { from: string; to: string; who: string; method: string };

/** 그 상자의 이력 줄(오래된 것부터). who 는 로그인 아이디, 로그인 없는 처리면 빈 문자열. */
function changes(qr: string): Change[] {
  const out = psql(
    `select coalesce(c.from_state::text, '-') || '|' || c.to_state || '|' || coalesce(p.login_id, '') || '|' || c.method
     from public.office_state_changes c join public.office_parcels x on x.id = c.parcel_id left join public.profiles p on p.id = c.actor
     where x.qr_code = '${qr}' order by c.at, c.id`,
  );
  return out === "" ? [] : out.split("\n").map((l) => { const [from, to, who, method] = l.split("|"); return { from, to, who, method }; });
}

function recordInspection(qr: string, given: Record<string, string> = FAN_PASS) {
  return async (client: Awaited<ReturnType<typeof signedInClient>>) => {
    const r = await client.rpc("office_record_inspection", { p_qr: qr, p_result: withOpened(qr, given) });
    if (r.error) throw new Error(r.error.message);
    const declared = psql(`select b.declared_tier from public.office_parcels p join public.boxes b on b.id = p.box_id where p.qr_code = '${qr}' and b.measured_tier is null`);
    if (declared !== "") {
      const m = await client.rpc("office_record_measurement", { p_qr: qr, p_tier: declared });
      if (m.error) throw new Error(m.error.message);
    }
  };
}

async function labeledBox() {
  const g = await paidGift();
  const no = waybill();
  await fanSetsWaybill(g.boxIds[0], no);
  const staff = await signedInClient("fankkuk_staff");
  const qr = await receiveAndLabel(staff, no);
  return { g, qr, staff };
}

describe("단계 변경 이력 (INV-W17)", () => {
  it("S17: 직원이 번호로 입고·부착 확인 → 이력 둘, 누가 = 직원, 방법 = 번호 입력", async () => {
    const { qr } = await labeledBox();
    expect(changes(qr)).toEqual([
      { from: "awaiting", to: "received", who: "fankkuk_staff", method: "input" },
      { from: "received", to: "labeled", who: "fankkuk_staff", method: "input" },
    ]);
  });

  it("S17b: 대표가 스캔 없이 검수 완료 → 방법 = 스캔 없이, 번호 입력 줄과 다르다", async () => {
    const { qr } = await labeledBox();
    const owner = await signedInClient("fankkuk_admin");
    await recordInspection(qr)(owner);
    const r = await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "inspect" });
    expect(r.error).toBeNull();
    expect(r.data).toBe("inspected");
    const all = changes(qr);
    expect(all.at(-1)).toEqual({ from: "labeled", to: "inspected", who: "fankkuk_admin", method: "manual" });
    expect(all.filter((c) => c.method === "input")).toHaveLength(2);
  });

  it("S17c (실패경로): 이력 줄은 고치거나 지울 수 없고, 운영자 세션은 표에 손댈 수 없다", async () => {
    const { qr } = await labeledBox();
    const id = psql(`select c.id from public.office_state_changes c join public.office_parcels x on x.id = c.parcel_id where x.qr_code = '${qr}' limit 1`);
    expect(psqlError(`update public.office_state_changes set method = 'manual' where id = ${id}`)).toMatch(/고치거나 지울 수 없다/);
    expect(psqlError(`delete from public.office_state_changes where id = ${id}`)).toMatch(/고치거나 지울 수 없다/);
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.from("office_state_changes").select("id").limit(1)).error).not.toBeNull();
    expect((await owner.from("office_state_changes").insert({ parcel_id: id, to_state: "shipped", method: "manual" })).error).not.toBeNull();
    expect(changes(qr)).toHaveLength(2);
  });

  it("S17d: 로그인 없는 처리(관리자 연결)는 자동·누가 비어 있음, 검수 기록만 남기면 줄이 없다", async () => {
    const { g, qr, staff } = await labeledBox();
    await recordInspection(qr)(staff);
    expect(changes(qr)).toHaveLength(2); // 상태 그대로 — 줄 없음
    expect(await (async () => (await staff.rpc("office_scan_inspect", { p_qr: qr })).data)()).toBe("inspected");
    await approve(g);
    expect(finishPrint(qr, waybill())).toBeNull();
    expect(changes(qr).at(-1)).toEqual({ from: "inspected", to: "label_printed", who: "", method: "auto" });
  });
});

describe("대표의 스캔 없이 넘기기 (INV-W18)", () => {
  it("S18b (실패경로): 직원 세션으로 직접 부르면 42501, 상태·이력 그대로", async () => {
    const { qr, staff } = await labeledBox();
    await recordInspection(qr)(staff);
    const r = await staff.rpc("office_advance_without_scan", { p_qr: qr, p_step: "inspect" });
    expect(r.error?.code).toBe("42501");
    expect(parcelState(qr)).toBe("labeled");
    expect(changes(qr)).toHaveLength(2);
  });

  it("S18c (실패경로): 검수 기록 없이 스캔 없이 검수 완료 → P0044, 상태 그대로", async () => {
    const { qr } = await labeledBox();
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "inspect" })).error?.code).toBe("P0044");
    expect(parcelState(qr)).toBe("labeled");
  });

  it("S18d (실패경로): 다른 운송장 번호로 출고 확정 → 거부, 같은 번호 → 출고함(스캔 없이)", async () => {
    const { g, qr, staff } = await labeledBox();
    expect(await inspect(staff, qr, FAN_PASS)).toBe("inspected");
    await approve(g);
    const out = waybill();
    expect(finishPrint(qr, out)).toBeNull();
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "ship", p_waybill: waybill() })).error?.code).toBe("P0043");
    expect(parcelState(qr)).toBe("label_printed");
    const r = await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "ship", p_waybill: out });
    expect(r.error).toBeNull();
    expect(parcelState(qr)).toBe("shipped");
    expect(changes(qr).at(-1)).toEqual({ from: "label_printed", to: "shipped", who: "fankkuk_admin", method: "manual" });
  });

  it("S18e (실패경로): 입고 완료 상자를 스캔 없이 검수 완료·출고 확정 → 55000, 단계를 건너뛰지 않는다", async () => {
    const g = await paidGift();
    const no = waybill();
    await fanSetsWaybill(g.boxIds[0], no);
    const staff = await signedInClient("fankkuk_staff");
    const qr = ((await scanInbound(staff, no)).data as { qr: string }).qr;
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "inspect" })).error?.code).toBe("55000");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "ship", p_waybill: no })).error?.code).toBe("55000");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "jump" })).error?.code).toBe("22023");
    expect(parcelState(qr)).toBe("received");
  });

  it("S18f: 직원이 입고한 상자를 대표가 스캔 없이 부착 확인 → 부착 확인, 직원의 부착 대기가 풀린다", async () => {
    const g = await paidGift();
    const no = waybill();
    await fanSetsWaybill(g.boxIds[0], no);
    const staff = await signedInClient("fankkuk_staff");
    const qr = ((await scanInbound(staff, no)).data as { qr: string }).qr;
    const owner = await signedInClient("fankkuk_admin");
    const r = await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "label" });
    expect(r.error).toBeNull();
    expect(parcelState(qr)).toBe("labeled");
    expect(psql(`select count(*) from public.office_label_pending l join public.office_parcels p on p.id = l.parcel_id where p.qr_code = '${qr}'`)).toBe("0");
    expect(changes(qr).map((c) => c.method)).toEqual(["input", "manual"]);
    // 같은 상자를 한 번 더 — 이미 처리됨
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "label" })).error?.code).toBe("55000");
  });
});

describe("단계별 목록 (INV-W18)", () => {
  type Row = { qr: string | null; order_no: string; item: string | null; state: string; next_step: string; entered_at: string | null; total_count: number };

  it("S18: 직원이 단계마다 읽는다 — 그 상자, 단계에 든 시각, 전체 건수, 사람 정보 꼴 값 없음", async () => {
    const { g, qr, staff } = await labeledBox();
    const other = await paidGift();
    const inspectRows = (await staff.rpc("admin_work_stage_list", { p_stage: "inspect", p_offset: 0 })).data as Row[];
    const mine = inspectRows.find((r) => r.qr === qr);
    expect(mine?.state).toBe("labeled");
    expect(mine?.entered_at).not.toBeNull();
    expect(mine?.item).not.toBeNull();
    expect(Number(mine?.total_count)).toBeGreaterThanOrEqual(1);
    const inbound = (await staff.rpc("admin_work_stage_list", { p_stage: "inbound", p_offset: 0 })).data as Row[];
    expect(inbound.some((r) => r.order_no === other.orderNo && r.entered_at !== null)).toBe(true);
    expect(JSON.stringify([...inspectRows, ...inbound])).not.toMatch(PHONE_IN_TEXT);

    // 승인 전 검수 완료 → 「지금 못 나가는 상자」, 승인 뒤 → 「나갈 수 있는 상자」
    await inspect(staff, qr, FAN_PASS);
    const waiting = (await staff.rpc("admin_work_stage_list", { p_stage: "outbound_waiting", p_offset: 0 })).data as Row[];
    expect(waiting.find((r) => r.qr === qr)?.next_step).toBe("wait_approval");
    await approve(g);
    const ready = (await staff.rpc("admin_work_stage_list", { p_stage: "outbound_ready", p_offset: 0 })).data as Row[];
    expect(ready.find((r) => r.qr === qr)?.next_step).toBe("print_label");
    expect(((await staff.rpc("admin_work_stage_list", { p_stage: "outbound_waiting", p_offset: 0 })).data as Row[]).some((r) => r.qr === qr)).toBe(false);
  });

  it("S18 (실패경로): 팬은 읽지 못하고, 모르는 단계 값은 거부", async () => {
    const fan = await signedInClient("byeolbit_fan");
    expect((await fan.rpc("admin_work_stage_list", { p_stage: "inspect", p_offset: 0 })).error?.code).toBe("42501");
    expect((await fan.rpc("admin_work_parcel_brief", { p_qr: "Q-000001" })).error?.code).toBe("42501");
    const staff = await signedInClient("fankkuk_staff");
    expect((await staff.rpc("admin_work_stage_list", { p_stage: "all", p_offset: 0 })).error?.code).toBe("22023");
  });

  it("확인창 요약: 상자 번호·크리에이터·물품", async () => {
    const { g, qr, staff } = await labeledBox();
    const r = (await staff.rpc("admin_work_parcel_brief", { p_qr: qr })).data as { order_no: string; receiver_name: string; item: string; state: string }[];
    expect(r[0].order_no).toBe(g.orderNo);
    expect(r[0].receiver_name).toBeTruthy();
    expect(r[0].item).toBeTruthy();
    expect(r[0].state).toBe("labeled");
  });
});

describe("이력 — 시험 감사 보강 (INV-W17)", () => {
  it("S17 (실패경로): 상자 줄이 처음부터 입고 완료로 생기면(보류 상자를 나중에 맞춘 입고 길) 앞 상태 없는 이력 한 줄, 대기로 생기면 없음", async () => {
    const g = await paidGift(2);
    const [b1, b2] = g.boxIds;
    // 결제 때 대기로 생긴 줄 — 이력 없음
    const q2 = psql(`select qr_code from public.office_parcels where box_id = '${b2}'`);
    expect(psql(`select state from public.office_parcels where box_id = '${b2}'`)).toBe("awaiting");
    expect(changes(q2)).toEqual([]);
    // 처음부터 입고 완료로 생기는 줄 — 앞 상태 없는 한 줄
    psql(`delete from public.office_parcels where box_id = '${b1}'`);
    const q1 = psql(`insert into public.office_parcels (box_id, inbound_waybill_no, state, received_at) values ('${b1}', '${waybill()}', 'received', now()) returning qr_code`).split("\n")[0];
    expect(changes(q1)).toEqual([{ from: "-", to: "received", who: "", method: "auto" }]);
  });

  it("S17d: 운영자가 아닌 로그인 사람의 처리로 상태가 바뀌면 방법 = 자동, 누가 = 그 사람", async () => {
    const { qr } = await labeledBox();
    psql(
      `begin; select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) from public.profiles where login_id = 'haru_creator'; update public.office_parcels set state = 'held' where qr_code = '${qr}'; commit;`,
    );
    expect(changes(qr).at(-1)).toEqual({ from: "labeled", to: "held", who: "haru_creator", method: "auto" });
  });

  it("S17b: 스캔 없이 넘긴 표시는 그 처리 안에서만 — 같은 대표가 이어서 번호로 처리하면 번호 입력으로 남는다", async () => {
    const g = await paidGift();
    const no = waybill();
    await fanSetsWaybill(g.boxIds[0], no);
    const owner = await signedInClient("fankkuk_admin");
    const scanned = await scanInbound(owner, no, { code: codeOf({ boxId: g.boxIds[0] }) });
    expect(scanned.error).toBeNull();
    const qr = (scanned.data as { qr: string }).qr;
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "label" })).data).toBe("labeled");
    await inspect(owner, qr, FAN_PASS);
    expect(changes(qr).map((c) => c.method)).toEqual(["input", "manual", "input"]);
  });
});

describe("단계별 목록 — 시험 감사 보강 (INV-W18)", () => {
  type Row = { qr: string | null; order_no: string; total_count: number | string };
  const STAGES = ["inbound", "inspect", "outbound_ready", "outbound_waiting"] as const;

  async function where(client: Awaited<ReturnType<typeof signedInClient>>, orderNo: string): Promise<string[]> {
    const found: string[] = [];
    for (const stage of STAGES) {
      const rows = (await client.rpc("admin_work_stage_list", { p_stage: stage, p_offset: 0 })).data as Row[];
      if (rows.some((r) => r.order_no === orderNo)) found.push(stage);
    }
    return found;
  }

  it("S18: 상자는 단계마다 정확히 한 목록에만 있다 — 못 나가는 상자는 나갈 수 있는 목록에 없다, 출고되면 어느 목록에도 없다", async () => {
    const g = await paidGift();
    const staff = await signedInClient("fankkuk_staff");
    expect(await where(staff, g.orderNo)).toEqual(["inbound"]);
    const no = waybill();
    await fanSetsWaybill(g.boxIds[0], no);
    expect(await where(staff, g.orderNo)).toEqual(["inbound"]);
    const qr = await receiveAndLabel(staff, no);
    expect(await where(staff, g.orderNo)).toEqual(["inspect"]);
    await inspect(staff, qr, FAN_PASS);
    expect(await where(staff, g.orderNo)).toEqual(["outbound_waiting"]);
    await approve(g);
    expect(await where(staff, g.orderNo)).toEqual(["outbound_ready"]);
    const out = waybill();
    expect(finishPrint(qr, out)).toBeNull();
    expect(await where(staff, g.orderNo)).toEqual(["outbound_ready"]);
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.rpc("office_advance_without_scan", { p_qr: qr, p_step: "ship", p_waybill: out })).data).toBe("shipped");
    expect(await where(staff, g.orderNo)).toEqual([]);
  });

  it("S18: 그 단계에 먼저 든 상자가 위 — 전체 건수는 정확하고, 건너뛰어 읽으면 그만큼 뒤부터", async () => {
    const first = await labeledBox();
    const second = await labeledBox();
    const rows = (await first.staff.rpc("admin_work_stage_list", { p_stage: "inspect", p_offset: 0 })).data as Row[];
    const qrs = rows.map((r) => r.qr);
    expect(qrs.indexOf(first.qr)).toBeGreaterThanOrEqual(0);
    expect(qrs.indexOf(first.qr)).toBeLessThan(qrs.indexOf(second.qr));
    expect(rows.length).toBeLessThan(100);
    expect(rows.every((r) => Number(r.total_count) === rows.length)).toBe(true);
    const skipped = (await first.staff.rpc("admin_work_stage_list", { p_stage: "inspect", p_offset: 1 })).data as Row[];
    expect(skipped.map((r) => r.qr)).toEqual(qrs.slice(1));
  });
});
