import { describe, expect, it } from "vitest";
import { PERSONAL_INTAKE_COST_MAX_KRW } from "./measurement";
import { MEASURE_COST_MESSAGE, scanInspect } from "./scan-inspect";

const DETAIL = {
  qr: "Q-000123",
  kind: "gift",
  order_no: "FC-261003-0041",
  sender_nickname: "별빛",
  receiver_name: "하루",
  tier: "small",
  state: "labeled",
  next_step: "inspect",
  envelope_no: "Q-000123",
  outbound_waybill_no: null,
  return_waybill_no: null,
};

type Reply = { data?: unknown; error: { code: string } | null };

function fakeClient(replies: Record<string, Reply>, who = { operator: true, owner: false }) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => {
      if (fn === "is_operator") return { data: who.operator, error: null };
      if (fn === "is_owner") return { data: who.owner, error: null };
      calls.push({ fn, args });
      const r = replies[fn] ?? { error: { code: "XX000" } };
      return { data: r.data ?? null, error: r.error };
    },
  } as never;
  return { calls, client };
}

const TRACKER = { bluetooth: "found", rf: "clear", metal: "clear", tracker_verdict: "tracker", outcome: "hold" };
const NOT_TRACKER = { bluetooth: "found", rf: "clear", metal: "clear", tracker_verdict: "not_tracker", outcome: "confirm" };

describe("검수 (office-workflow INV-W1·W4)", () => {
  it("INV-W1: QR 로 상자를 불러온다", async () => {
    const { calls, client } = fakeClient({ office_parcel_by_qr: { data: [DETAIL], error: null } });
    const reply = await scanInspect(client, { kind: "lookup", qr: "Q-000123" });
    expect(reply.status).toBe(200);
    expect(reply.body.parcel).toMatchObject({ qr: "Q-000123", state: "labeled", nextStep: "inspect" });
    expect(calls).toEqual([{ fn: "office_parcel_by_qr", args: { p_qr: "Q-000123" } }]);
  });

  it("INV-W1 (실패경로): 없는 QR 은 404, 상자 답의 꼴이 다르면 500", async () => {
    expect((await scanInspect(fakeClient({ office_parcel_by_qr: { error: { code: "P0002" } } }).client, { kind: "lookup", qr: "Q-000999" })).status).toBe(404);
    expect((await scanInspect(fakeClient({ office_parcel_by_qr: { data: [], error: null } }).client, { kind: "lookup", qr: "Q-000123" })).status).toBe(500);
  });

  it("INV-W4 S4c·S4g: 추적기 판정이 든 기록(추적기 반송 · 추적기 아님 크리에이터 확인)을 그대로 DB 에 넘긴다", async () => {
    for (const result of [TRACKER, NOT_TRACKER]) {
      const { calls, client } = fakeClient({ office_record_inspection: { error: null } });
      expect(await scanInspect(client, { kind: "record", qr: "Q-000123", result })).toEqual({ status: 200, body: { ok: true } });
      expect(calls).toEqual([{ fn: "office_record_inspection", args: { p_qr: "Q-000123", p_result: result } }]);
    }
  });

  it("INV-W4 (실패경로): 검사 결과와 맞지 않는 결론·모르는 칸은 DB 를 부르지 않고 400", async () => {
    const bad: unknown[] = [
      { kind: "record", qr: "Q-000123", result: { ...TRACKER, outcome: "pass" } },
      { kind: "record", qr: "Q-000123", result: { ...NOT_TRACKER, outcome: "pass" } }, // 추적기 아님은 바로 통과하지 않는다(D3 ②)
      { kind: "record", qr: "Q-000123", result: { bluetooth: "found", rf: "clear", metal: "clear", outcome: "pass" } }, // 판정 빠짐
      { kind: "record", qr: "Q-000123", result: { surface: "found", prohibited: "clear", outcome: "pass" } },
      { kind: "record", qr: "Q-000123", result: { ...TRACKER, inspector: "라임" } },
      { kind: "record", qr: "bad", result: TRACKER },
      { kind: "complete", qr: "Q-000123", state: "inspected" },
    ];
    for (const body of bad) {
      const { calls, client } = fakeClient({});
      expect((await scanInspect(client, body)).status).toBe(400);
      expect(calls).toEqual([]);
    }
  });

  it("INV-W4 S4b (실패경로): 같은 상자에 두 번째 기록은 DB 가 55000 으로 막고 409 — 기록은 고칠 수 없다고 알린다", async () => {
    const { calls, client } = fakeClient({ office_record_inspection: { error: { code: "55000" } } });
    expect(await scanInspect(client, { kind: "record", qr: "Q-000123", result: TRACKER })).toEqual({
      status: 409,
      body: { message: "이미 검수 기록이 있어요. 기록은 고칠 수 없어요.", reason: "wrong_step" },
    });
    expect(calls).toEqual([{ fn: "office_record_inspection", args: { p_qr: "Q-000123", p_result: TRACKER } }]);
  });

  it("INV-W1·W4: QR 다시 스캔 → DB 가 정한 다음 상태(검수 완료·반송 대기·크리에이터 확인 대기)를 돌려준다(2026-10-12 (2) D3 ②)", async () => {
    for (const state of ["inspected", "return_waiting", "held"]) {
      const { calls, client } = fakeClient({ office_scan_inspect: { data: state, error: null } });
      expect(await scanInspect(client, { kind: "complete", qr: "Q-000123" })).toEqual({ status: 200, body: { state } });
      expect(calls).toEqual([{ fn: "office_scan_inspect", args: { p_qr: "Q-000123" } }]);
    }
  });

  it("INV-W4 S4 (실패경로): 검수 기록 없이 스캔하면 409 + no_inspection", async () => {
    const { client } = fakeClient({ office_scan_inspect: { error: { code: "P0044" } } });
    expect(await scanInspect(client, { kind: "complete", qr: "Q-000123" })).toEqual({
      status: 409,
      body: { message: "검수 기록을 먼저 저장해 주세요.", reason: "no_inspection" },
    });
  });

  it("INV-W1 (실패경로): DB 가 모르는 상태를 돌려주면 500", async () => {
    for (const data of ["shipped", "returned"]) {
      const { client } = fakeClient({ office_scan_inspect: { data, error: null } });
      expect((await scanInspect(client, { kind: "complete", qr: "Q-000123" })).status).toBe(500);
    }
  });

  it("INV-W1 (실패경로): 운영자가 아니면 404 — 쓰기 함수를 부르지 않는다", async () => {
    const { calls, client } = fakeClient({}, { operator: false, owner: false });
    expect((await scanInspect(client, { kind: "record", qr: "Q-000123", result: TRACKER })).status).toBe(404);
    expect(calls).toEqual([]);
  });
});

describe("실측 기록 (payment INV-M11, admin-console INV-K1)", () => {
  it("INV-M11: 고른 구간만 DB 에 넘기고, DB 가 정한 차액 금액을 그대로 돌려준다", async () => {
    const { calls, client } = fakeClient({ office_record_measurement: { data: { result: "difference", amount_krw: 2000 }, error: null } });
    const reply = await scanInspect(client, { kind: "measure", qr: "Q-000123", tier: "medium" });
    expect(reply).toEqual({ status: 200, body: { measurement: { result: "difference", amountKrw: 2000 } } });
    expect(calls).toEqual([{ fn: "office_record_measurement", args: { p_qr: "Q-000123", p_tier: "medium" } }]);
  });

  it("INV-M11 (실패경로): 금액을 본문에 넣거나 모르는 구간이면 DB 를 부르지 않고 400", async () => {
    for (const body of [
      { kind: "measure", qr: "Q-000123", tier: "medium", amountKrw: 1 },
      { kind: "measure", qr: "Q-000123", tier: "huge" },
    ]) {
      const { calls, client } = fakeClient({});
      expect((await scanInspect(client, body)).status).toBe(400);
      expect(calls).toEqual([]);
    }
  });

  it("INV-M11 (실패경로): 두 번째 실측은 DB 가 막고 409, 답의 꼴이 다르면 500", async () => {
    const twice = await scanInspect(fakeClient({ office_record_measurement: { error: { code: "55000" } } }).client, { kind: "measure", qr: "Q-000123", tier: "small" });
    expect(twice.status).toBe(409);
    const odd = await scanInspect(fakeClient({ office_record_measurement: { data: { result: "difference" }, error: null } }).client, { kind: "measure", qr: "Q-000123", tier: "large" });
    expect(odd.status).toBe(500);
  });

  it("INV-M23: 대형 초과에 넣은 우체국 실비는 그대로 DB 에 넘기고, DB 가 정한 차액을 돌려준다", async () => {
    const { calls, client } = fakeClient({ office_record_measurement: { data: { result: "difference", amount_krw: 11500 }, error: null } });
    const reply = await scanInspect(client, { kind: "measure", qr: "Q-000123", tier: "oversize", costKrw: 13000 });
    expect(reply).toEqual({ status: 200, body: { measurement: { result: "difference", amountKrw: 11500 } } });
    expect(calls).toEqual([{ fn: "office_record_measurement", args: { p_qr: "Q-000123", p_tier: "oversize", p_cost_krw: 13000 } }]);
  });

  it("INV-M23 (실패경로): 실비가 정수가 아니거나 상한을 넘거나, 대형 초과가 아닌데 실비가 있으면 DB 를 부르지 않고 400·실비 안내", async () => {
    for (const body of [
      { kind: "measure", qr: "Q-000123", tier: "oversize", costKrw: 13000.5 },
      { kind: "measure", qr: "Q-000123", tier: "oversize", costKrw: PERSONAL_INTAKE_COST_MAX_KRW + 1 },
      { kind: "measure", qr: "Q-000123", tier: "oversize", costKrw: 0 },
      { kind: "measure", qr: "Q-000123", tier: "large", costKrw: 13000 },
    ]) {
      const { calls, client } = fakeClient({});
      const reply = await scanInspect(client, body);
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ message: MEASURE_COST_MESSAGE });
      expect(calls).toEqual([]);
    }
  });

  it("INV-M23 (실패경로): DB 가 실비를 거부하면(P0110 — 원가 미만·실비 없음) 400 과 실비 안내", async () => {
    const reply = await scanInspect(fakeClient({ office_record_measurement: { error: { code: "P0110" } } }).client, { kind: "measure", qr: "Q-000123", tier: "oversize", costKrw: 100 });
    expect(reply).toEqual({ status: 400, body: { message: MEASURE_COST_MESSAGE } });
  });

  it("INV-K1 (실패경로): 운영자가 아니면 404, DB 를 부르지 않는다", async () => {
    const { calls, client } = fakeClient({}, { operator: false, owner: false });
    expect((await scanInspect(client, { kind: "measure", qr: "Q-000123", tier: "medium" })).status).toBe(404);
    expect(calls).toEqual([]);
  });
});

describe("검수 — 대표의 스캔 없이 넘기기 (office-workflow INV-W18)", () => {
  it("INV-W18 (S18c): complete_without_scan 은 스캔 없이 넘기기 함수에 inspect 단계로 보내고, 결과 상태를 그대로 돌려준다", async () => {
    const { calls, client } = fakeClient({ office_advance_without_scan: { data: "inspected", error: null } }, { operator: true, owner: true });
    expect(await scanInspect(client, { kind: "complete_without_scan", qr: "Q-000123" })).toEqual({ status: 200, body: { state: "inspected" } });
    expect(calls).toEqual([{ fn: "office_advance_without_scan", args: { p_qr: "Q-000123", p_step: "inspect" } }]);
  });
  it("INV-W18 (S18b): 직원이면 DB 가 42501 → 403 「대표만」 문구", async () => {
    const { client } = fakeClient({ office_advance_without_scan: { error: { code: "42501" } } });
    const reply = await scanInspect(client, { kind: "complete_without_scan", qr: "Q-000123" });
    expect(reply.status).toBe(403);
    expect(reply.body).toEqual({ message: "스캔 없이 넘기기는 대표만 할 수 있어요." });
  });
  it("INV-W18 (S18c): 검수 기록이 없으면 스캔 때와 같은 거부(P0044 → 409 no_inspection)", async () => {
    const { client } = fakeClient({ office_advance_without_scan: { error: { code: "P0044" } } }, { operator: true, owner: true });
    expect(await scanInspect(client, { kind: "complete_without_scan", qr: "Q-000123" })).toMatchObject({ status: 409, body: { reason: "no_inspection" } });
  });
  it("INV-W18 (S18f): label_without_scan 은 label 단계로 보내고 labeled 를 돌려준다. 이미 넘어간 상자(55000)는 409", async () => {
    const ok = fakeClient({ office_advance_without_scan: { data: "labeled", error: null } }, { operator: true, owner: true });
    expect(await scanInspect(ok.client, { kind: "label_without_scan", qr: "Q-000123" })).toEqual({ status: 200, body: { state: "labeled" } });
    expect(ok.calls).toEqual([{ fn: "office_advance_without_scan", args: { p_qr: "Q-000123", p_step: "label" } }]);
    const late = fakeClient({ office_advance_without_scan: { error: { code: "55000" } } }, { operator: true, owner: true });
    expect(await scanInspect(late.client, { kind: "label_without_scan", qr: "Q-000123" })).toMatchObject({ status: 409, body: { reason: "wrong_step" } });
    const staff = fakeClient({ office_advance_without_scan: { error: { code: "42501" } } });
    expect((await scanInspect(staff.client, { kind: "label_without_scan", qr: "Q-000123" })).status).toBe(403);
  });
  it("INV-W18: 화면이 단계나 「대표다」 표시를 보내면 strict 라 400 — DB 함수를 부르지 않는다", async () => {
    const { calls, client } = fakeClient({}, { operator: true, owner: true });
    expect((await scanInspect(client, { kind: "complete_without_scan", qr: "Q-000123", owner: true })).status).toBe(400);
    expect((await scanInspect(client, { kind: "label_without_scan", qr: "Q-000123", step: "ship" })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("INV-W18: brief 는 확인창 요약을 돌려주고, 없는 상자면 404", async () => {
    const row = { qr: "Q-000123", kind: "gift", order_no: "FC-1", receiver_name: "하루", item: "앨범", state: "labeled" };
    const found = fakeClient({ admin_work_parcel_brief: { data: [row], error: null } });
    expect(await scanInspect(found.client, { kind: "brief", qr: "Q-000123" })).toEqual({
      status: 200,
      body: { brief: { qr: "Q-000123", kind: "gift", orderNo: "FC-1", receiver: "하루", item: "앨범" } },
    });
    const none = fakeClient({ admin_work_parcel_brief: { data: [], error: null } });
    expect((await scanInspect(none.client, { kind: "brief", qr: "Q-000123" })).status).toBe(404);
  });
});
