import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminClient, psql, signedInClient } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 운영자 선물함 결제 요청 현황 (revgift-box INV-GB28, S28~S28c).
// 읽기 함수 office_gift_box_invoices() 가 명세서마다 저장된 금액·줄·큰 상자를 그대로 돌려주는지, 상태 칸을 결제 줄과 선물함 상태로 정하는지,
// 운영자가 아니면 거부하는지 본다. 결제 기한 시간은 revgift_box_rules() 에서 읽는다(시험에 숫자로 쓰지 않는다).

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const BOX_NAME = "현황 시험 선물함";
type Rules = { pay_due_hours: number };
type Line = { line_no: number; nickname: string; tier: string; shipping_fee_krw: number; surcharge_region: string; surcharge_krw: number; service_fee_krw: number; early_rate: boolean; amount_krw: number };
type Carton = { received_at: string; waybill_no: string | null; cod_fee_krw: number };
type Invoice = {
  id: string; box_id: string; box_name: string; creator_name: string; created_at: string; due_at: string; status: string; fan_count: number;
  amount_krw: number; shipping_fee_krw: number; service_fee_krw: number; carton_cod_krw: number; lines: Line[]; cartons: Carton[];
};

let rules: Rules;
let operator: SupabaseClient;
let staff: SupabaseClient;
let haru: SupabaseClient;
let fan: SupabaseClient;
const admin = adminClient();

function deleteBoxes(): void {
  psql(`delete from public.revgift_boxes where creator_id = '${HARU_CREATOR}' and name = '${BOX_NAME}'`);
}

/** 하루의 결제 요청 선물함 — 별빛 극소형 · 구름빵 소형, 큰 상자 둘(착불 3,000 · 0). 발행 시각을 minutesAgo 분 전으로 */
function invoicedBox(minutesAgo = 0): { boxId: string; invoiceId: string } {
  const boxId = psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, code_voided_at, carton_count, box_requested_at, first_received_at)
     values ('${PROFILE.haru}', '${HARU_CREATOR}', '${BOX_NAME}', 10, true, 'arrived', public.inbound_code_draw(), now(), 2, now(), now()) returning id`,
  ).split("\n")[0]!;
  const fans: [string, string][] = [[PROFILE.byeolbit, "xsmall"], [PROFILE.gureumppang, "small"]];
  const apps = fans.map(([f, tier]) => {
    const id = psql(
      `insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier, measured_tier, measured_size_cm, measured_weight_kg, measured_at)
       values ('${boxId}', '${f}', 'measured', '${tier}', '${tier}', 70, 1, now()) returning id`,
    ).split("\n")[0]!;
    psql(`insert into pii.revgift_box_addresses (application_id, envelope, surcharge_region) values ('${id}', '${JSON.stringify(sampleEnvelope())}'::jsonb, 'none')`);
    return { id, tier };
  });
  psql(`insert into public.revgift_box_cartons (box_id, cod_fee_krw, waybill_no, received_at) values ('${boxId}', 3000, '123456789012', now() - interval '2 minute'), ('${boxId}', 0, '223456789012', now() - interval '1 minute')`);
  const lines = JSON.stringify(apps.map((a) => ({ application_id: a.id, tier: a.tier, region: "none" })));
  const invoiceId = psql(`select public.revgift_box_write_invoice('${boxId}', '${lines}'::jsonb, now())`);
  const at = `now() - interval '1 minute' * ${minutesAgo}`;
  psql(`update public.revgift_boxes set status = 'invoiced', invoiced_at = ${at} where id = '${boxId}'`);
  psql(`update public.revgift_box_invoices set created_at = ${at} where id = '${invoiceId}'`);
  return { boxId, invoiceId };
}

async function invoicesOf(client: SupabaseClient): Promise<Invoice[]> {
  const { data, error } = await client.rpc("office_gift_box_invoices");
  if (error) throw new Error(`현황 읽기 실패: ${error.code}`);
  return data as Invoice[];
}
const mine = (rows: Invoice[], invoiceId: string) => rows.find((r) => r.id === invoiceId);
const stored = (invoiceId: string) =>
  JSON.parse(psql(`select row_to_json(i)::text from public.revgift_box_invoices i where i.id = '${invoiceId}'`)) as Record<string, number>;

beforeAll(async () => {
  rules = JSON.parse(psql("select public.revgift_box_rules()::text")) as Rules;
  [operator, staff, haru, fan] = await Promise.all(["fankkuk_admin", "fankkuk_staff", "haru_creator", "byeolbit_fan"].map((l) => signedInClient(l)));
  deleteBoxes();
});
beforeEach(() => deleteBoxes());
afterAll(() => deleteBoxes());

describe("INV-GB28: 운영자 선물함 결제 요청 현황 — 저장된 값 그대로, 운영자만", () => {
  it("INV-GB28 S28: 명세서 금액·기한·상태와 팬 줄·큰 상자·합계가 저장된 값과 같다 — 대표·직원 모두", async () => {
    const b = invoicedBox();
    const s = stored(b.invoiceId);
    for (const client of [operator, staff]) {
      const row = mine(await invoicesOf(client), b.invoiceId);
      expect(row).toBeDefined();
      expect(row).toMatchObject({
        box_id: b.boxId, box_name: BOX_NAME, status: "requested", fan_count: 2,
        amount_krw: s.amount_krw, shipping_fee_krw: s.shipping_fee_krw, service_fee_krw: s.service_fee_krw, carton_cod_krw: 3000,
      });
      const due = psql(`select to_char((invoiced_at + make_interval(hours => ${rules.pay_due_hours})) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') from public.revgift_boxes where id = '${b.boxId}'`);
      expect(new Date(row!.due_at).toISOString().slice(0, 19)).toBe(due);
      const lines = JSON.parse(psql(`select json_agg(l order by l.line_no)::text from public.revgift_box_invoice_lines l where l.invoice_id = '${b.invoiceId}'`)) as Line[];
      expect(row!.lines.map((l) => [l.line_no, l.tier, l.shipping_fee_krw, l.surcharge_krw, l.service_fee_krw, l.early_rate, l.amount_krw])).toEqual(
        lines.map((l) => [l.line_no, l.tier, l.shipping_fee_krw, l.surcharge_krw, l.service_fee_krw, l.early_rate, l.amount_krw]),
      );
      expect(row!.lines.map((l) => l.nickname).sort()).toEqual(["구름빵", "별빛"].sort());
      expect(row!.cartons.map((c) => [c.waybill_no, c.cod_fee_krw])).toEqual([["123456789012", 3000], ["223456789012", 0]]);
      // 합계 넷이 맞는다: 줄 합 + 착불 = 결제 금액
      expect(row!.lines.reduce((n, l) => n + l.amount_krw, 0) + row!.carton_cod_krw).toBe(row!.amount_krw);
    }
  });

  it("INV-GB28 S28b: 상태 칸 — 승인 중 · 결제 완료 · 기한 지남 · 취소, 요금표를 바꿔도 금액은 그대로", async () => {
    const confirming = invoicedBox();
    const started = await haru.rpc("revgift_box_start_payment", { p_box_id: confirming.boxId });
    expect(started.error).toBeNull();
    const order = (started.data as { toss_order_id: string }).toss_order_id;
    expect((await admin.rpc("claim_revgift_box_payment", { p_toss_order_id: order })).data).toBe(true);
    expect(mine(await invoicesOf(operator), confirming.invoiceId)?.status).toBe("confirming");

    deleteBoxes();
    const paid = invoicedBox();
    psql(`update public.revgift_boxes set status = 'paid' where id = '${paid.boxId}'`);
    expect(mine(await invoicesOf(operator), paid.invoiceId)?.status).toBe("paid");

    deleteBoxes();
    // 기한이 지났는데 자동 처리가 아직 상태를 안 바꾼 때도 「기한 지남」
    const late = invoicedBox(rules.pay_due_hours * 60 + 1);
    expect(mine(await invoicesOf(operator), late.invoiceId)?.status).toBe("overdue");
    const onTime = invoicedBox(rules.pay_due_hours * 60 - 1);
    expect(mine(await invoicesOf(operator), onTime.invoiceId)?.status).toBe("requested");
    psql(`update public.revgift_boxes set status = 'returning' where id = '${onTime.boxId}'`);
    expect(mine(await invoicesOf(operator), onTime.invoiceId)?.status).toBe("overdue");

    deleteBoxes();
    const cancelled = invoicedBox();
    psql(`update public.revgift_boxes set status = 'cancelled' where id = '${cancelled.boxId}'`);
    expect(mine(await invoicesOf(operator), cancelled.invoiceId)?.status).toBe("cancelled");

    // 요금표를 바꿔도 저장된 금액 그대로(INV-GB13)
    const before = mine(await invoicesOf(operator), cancelled.invoiceId)!.amount_krw;
    const fee = psql(`select fee_krw from public.fan_send_fees where tier = 'xsmall'`);
    try {
      psql(`update public.fan_send_fees set fee_krw = fee_krw + 1000 where tier = 'xsmall'`);
      expect(mine(await invoicesOf(operator), cancelled.invoiceId)!.amount_krw).toBe(before);
    } finally {
      psql(`update public.fan_send_fees set fee_krw = ${fee} where tier = 'xsmall'`);
    }
  });

  it("INV-GB28 S28c (실패경로): 크리에이터·팬은 거부(42501), 손님은 실행 권한 없음 · 줄에 주소·연락처·6자리 칸이 없다", async () => {
    const b = invoicedBox();
    for (const client of [haru, fan]) {
      const r = await client.rpc("office_gift_box_invoices");
      expect(r.error?.code).toBe("42501");
    }
    // 서버 키(서비스 역할)에도 실행 권한이 없다 — 화면은 로그인한 운영자 세션으로만 읽는다
    const guest = await admin.rpc("office_gift_box_invoices");
    expect(guest.error).not.toBeNull();
    for (const role of ["anon", "service_role"]) expect([role, psql(`select has_function_privilege('${role}', 'public.office_gift_box_invoices()', 'execute')`)]).toEqual([role, "f"]);
    const row = mine(await invoicesOf(operator), b.invoiceId)!;
    expect(Object.keys(row).sort()).toEqual(
      ["amount_krw", "box_id", "box_name", "cancel_reason", "cancelled_at", "carton_cod_krw", "cartons", "created_at", "creator_name", "current_cartons", "due_at", "fan_count", "id", "lines", "paused", "service_fee_krw", "shipping_fee_krw", "status"],
    );
    expect(Object.keys(row.lines[0]!).sort()).toEqual(["amount_krw", "early_rate", "line_no", "nickname", "service_fee_krw", "shipping_fee_krw", "surcharge_krw", "surcharge_region", "tier"]);
    expect(Object.keys(row.cartons[0]!).sort()).toEqual(["cod_fee_krw", "received_at", "waybill_no"]);
  });
});
