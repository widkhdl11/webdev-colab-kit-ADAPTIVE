import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminClient, holdRowLock, psql, signedInClient } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 선물함 결제 요청 취소·다시 보내기 (revgift-box INV-GB29, S29~S29d).
// 대표가 명세서를 취소하면 명세서·줄·결제 대기·안 나간 알림이 지워지고 취소 기록이 남는지, 선물함이 실측 끝 단계로 돌아가 멈추는지,
// 멈춘 동안 어떤 경로로도 명세서가 안 나가는지, 다시 재기·착불 고치기 뒤 「다시 보내기」로 새 금액의 명세서가 나가는지,
// 결제가 시작된 명세서·대표가 아닌 사람은 거부되는지 본다.

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const BOX_NAME = "취소 시험 선물함";
const OWNER_ACCOUNT = "00000000-0000-4000-a000-000000000021"; // fankkuk_admin(대표)

let owner: SupabaseClient;
let staff: SupabaseClient;
let haru: SupabaseClient;
let fan: SupabaseClient;
const admin = adminClient();

function deleteBoxes(): void {
  psql(`delete from public.revgift_boxes where creator_id = '${HARU_CREATOR}' and name = '${BOX_NAME}'`);
}

type Box = { boxId: string; invoiceId: string; code: string; apps: { id: string; label: string; nickname: string }[]; cartons: string[] };

/** 하루의 선물함 — 별빛 극소형 · 구름빵 소형 실측 끝, 큰 상자 둘(착불 3,000 · 0). issue 면 명세서를 내고 결제 요청 상태로 */
function measuredBox(issue = true): Box {
  const row = psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, carton_count, box_requested_at, first_received_at)
     values ('${PROFILE.haru}', '${HARU_CREATOR}', '${BOX_NAME}', 10, true, 'arrived', public.inbound_code_draw(), 2, now(), now()) returning id || '|' || inbound_code`,
  ).split("\n")[0]!;
  const [boxId, code] = row.split("|") as [string, string];
  const fans: [string, string, string][] = [[PROFILE.byeolbit, "xsmall", "별빛"], [PROFILE.gureumppang, "small", "구름빵"]];
  const apps = fans.map(([f, tier, nickname]) => {
    const [id, label] = psql(
      `insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier, measured_tier, measured_size_cm, measured_weight_kg, measured_at)
       values ('${boxId}', '${f}', 'measured', '${tier}', '${tier}', 70, 1, now()) returning id || '|' || public.revgift_box_label_text(label_no)`,
    ).split("\n")[0]!.split("|") as [string, string];
    psql(`insert into pii.revgift_box_addresses (application_id, envelope, surcharge_region) values ('${id}', '${JSON.stringify(sampleEnvelope())}'::jsonb, 'none')`);
    return { id, label, nickname };
  });
  const cartons = psql(
    `insert into public.revgift_box_cartons (box_id, cod_fee_krw, waybill_no, received_at) values ('${boxId}', 3000, '123456789012', now() - interval '2 minute'), ('${boxId}', 0, '223456789012', now() - interval '1 minute') returning id`,
  ).split("\n");
  if (!issue) return { boxId, invoiceId: "", code, apps, cartons };
  const invoiceId = psql(`select public.revgift_box_try_invoice('${boxId}')`);
  return { boxId, invoiceId, code, apps, cartons };
}

const boxRow = (boxId: string) =>
  JSON.parse(psql(`select json_build_object('status', status, 'invoiced_at', invoiced_at, 'code_voided_at', code_voided_at, 'paused', invoice_paused_at is not null)::text from public.revgift_boxes where id = '${boxId}'`)) as
    { status: string; invoiced_at: string | null; code_voided_at: string | null; paused: boolean };
const count = (sql: string) => Number(psql(sql));
const invoiceOf = (boxId: string) => psql(`select coalesce((select id::text from public.revgift_box_invoices where box_id = '${boxId}'), '')`);

async function cancel(client: SupabaseClient, invoiceId: string, reason = "착불 금액을 잘못 넣음") {
  return client.rpc("office_gift_box_cancel_invoice", { p_invoice_id: invoiceId, p_reason: reason });
}

beforeAll(async () => {
  [owner, staff, haru, fan] = await Promise.all(["fankkuk_admin", "fankkuk_staff", "haru_creator", "byeolbit_fan"].map((l) => signedInClient(l)));
  deleteBoxes();
});
beforeEach(() => deleteBoxes());
afterAll(() => deleteBoxes());

describe("INV-GB29: 선물함 결제 요청 취소·다시 보내기", () => {
  it("INV-GB29 S29: 취소하면 명세서·줄·결제 대기·안 나간 알림이 지워지고 기록이 남고, 선물함은 실측 끝·6자리 살아남·멈춤", async () => {
    const b = measuredBox();
    expect(b.invoiceId).toMatch(/^[0-9a-f-]{36}$/);
    const amount = Number(psql(`select amount_krw from public.revgift_box_invoices where id = '${b.invoiceId}'`));
    expect(count(`select count(*) from public.notification_outbox where revgift_invoice_id = '${b.invoiceId}'`)).toBeGreaterThan(0);
    const started = await haru.rpc("revgift_box_start_payment", { p_box_id: b.boxId });
    expect(started.error).toBeNull();
    const order = (started.data as { toss_order_id: string }).toss_order_id;
    expect(((await haru.rpc("my_revgift_box_cards")).data as { box_id?: string; kind?: string }[]).filter((c) => c.box_id === b.boxId && c.kind === "invoice")).toHaveLength(1);

    const r = await cancel(owner, b.invoiceId);
    expect(r.error).toBeNull();

    expect(count(`select count(*) from public.revgift_box_invoices where box_id = '${b.boxId}'`)).toBe(0);
    expect(count(`select count(*) from public.revgift_box_invoice_lines l join public.revgift_box_applications a on a.id = l.application_id where a.box_id = '${b.boxId}'`)).toBe(0);
    expect(count(`select count(*) from public.revgift_box_payments where box_id = '${b.boxId}'`)).toBe(0);
    expect(count(`select count(*) from public.notification_outbox where revgift_invoice_id = '${b.invoiceId}'`)).toBe(0);
    const log = JSON.parse(psql(
      `select json_build_object('n', count(*), 'reason', max(reason), 'by', max(cancelled_by::text), 'amount', max((snapshot ->> 'amount_krw')::int), 'lines', max(jsonb_array_length(snapshot -> 'lines')), 'payments', max(payments::text), 'mails', max(jsonb_array_length(notifications)), 'cartons', max((select string_agg(c ->> 'cod_fee_krw', ',' order by c ->> 'waybill_no') from jsonb_array_elements(snapshot -> 'cartons') c)), 'nicks', max((select string_agg(l ->> 'nickname', ',' order by (l ->> 'line_no')::int) from jsonb_array_elements(snapshot -> 'lines') l)))::text
       from public.revgift_box_invoice_cancellations where invoice_id = '${b.invoiceId}'`,
    )) as { n: number; reason: string; by: string; amount: number; lines: number; payments: string; mails: number; cartons: string; nicks: string };
    expect({ ...log, payments: JSON.parse(log.payments).map((x: { toss_order_id: string; status: string }) => [x.toss_order_id, x.status]) }).toEqual(
      { n: 1, reason: "착불 금액을 잘못 넣음", by: OWNER_ACCOUNT, amount, lines: 2, payments: [[order, "pending"]], mails: 1, cartons: "3000,0", nicks: expect.stringMatching(/^(별빛,구름빵|구름빵,별빛)$/) },
    );
    expect(boxRow(b.boxId)).toEqual({ status: "arrived", invoiced_at: null, code_voided_at: null, paused: true });
    const cards = (await haru.rpc("my_revgift_box_cards")).data as { box_id?: string; kind?: string }[];
    expect(cards.filter((c) => c.box_id === b.boxId && c.kind === "invoice")).toEqual([]);

    // 멈춤: 자동 처리·명세서 내기를 불러도 안 나간다
    psql("select public.revgift_box_tick()");
    psql(`select public.revgift_box_try_invoice('${b.boxId}')`);
    expect(invoiceOf(b.boxId)).toBe("");
    // 지운 결제 대기 줄로는 승인을 잡지 못한다
    expect(psql(`select public.claim_revgift_box_payment('${order}')`)).toBe("f");
    // 6자리로 다시 불러진다 — 멈춤 표시와 함께
    const looked = await owner.rpc("office_gift_box_lookup", { p_code: b.code });
    expect(looked.error).toBeNull();
    expect(looked.data).toMatchObject({ id: b.boxId, invoice_paused: true });
  });

  it("INV-GB29 S29b: 다시 재기 · 착불 고치기 · 다시 보내기 → 새 금액의 새 명세서, 현황에 취소 줄 + 새 줄", async () => {
    const b = measuredBox();
    expect((await cancel(owner, b.invoiceId)).error).toBeNull();
    const byeolbit = b.apps.find((a) => a.nickname === "별빛")!;
    const tier = psql("select public.revgift_box_tier_of(100, 5)");
    expect(tier).not.toBe("xsmall");
    for (const args of [
      { p_code: b.code, p_label: byeolbit.label, p_nickname: null, p_size_cm: 100, p_weight_kg: 5, p_personal_krw: null },
      { p_code: b.code, p_label: null, p_nickname: "구름빵", p_size_cm: 100, p_weight_kg: 5, p_personal_krw: null },
    ]) {
      const m = await staff.rpc("office_gift_box_measure", args);
      expect(m.error).toBeNull();
      expect(m.data).toMatchObject({ result: "measured", tier });
    }
    expect(invoiceOf(b.boxId)).toBe(""); // 다시 재도 멈춤 동안은 안 나간다
    const cod = await owner.rpc("office_gift_box_set_carton_cod", { p_carton_id: b.cartons[0], p_cod_fee_krw: 0 });
    expect(cod.error).toBeNull();
    const before = psql("select now()::text");

    const resumed = await owner.rpc("office_gift_box_resume_invoice", { p_box_id: b.boxId });
    expect(resumed.error).toBeNull();
    const next = invoiceOf(b.boxId);
    expect(resumed.data).toEqual({ result: "issued", invoice_id: next });
    expect(next).not.toBe(b.invoiceId);
    const inv = JSON.parse(psql(`select json_build_object('cod', carton_cod_krw, 'fresh', created_at >= '${before}'::timestamptz)::text from public.revgift_box_invoices where id = '${next}'`));
    expect(inv).toEqual({ cod: 0, fresh: true });
    expect(psql(`select string_agg(l.tier, ',' order by l.line_no) from public.revgift_box_invoice_lines l where l.invoice_id = '${next}'`)).toBe(`${tier},${tier}`);
    expect(boxRow(b.boxId)).toMatchObject({ status: "invoiced", paused: false });
    expect(boxRow(b.boxId).code_voided_at).not.toBeNull();
    expect(count(`select count(*) from public.notification_outbox where revgift_invoice_id = '${next}' and channel = 'email'`)).toBe(1);

    const view = (await owner.rpc("office_gift_box_invoices")).data as { id: string; status: string; paused?: boolean; cancel_reason?: string }[];
    const mine = view.filter((v) => v.id === b.invoiceId || v.id === next);
    expect(mine.map((v) => [v.id, v.status])).toEqual([[next, "requested"], [b.invoiceId, "voided"]]);
    expect(mine[1]).toMatchObject({ paused: false, cancel_reason: "착불 금액을 잘못 넣음", cancelled_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    // 두 번째 취소 — 다시 보내기·착불 고치기 자리는 가장 최근 취소 줄에만
    expect((await cancel(owner, next, "두 번째")).error).toBeNull();
    const again = ((await owner.rpc("office_gift_box_invoices")).data as { id: string; paused: boolean }[]).filter((v) => v.id === b.invoiceId || v.id === next);
    expect(again.map((v) => [v.id, v.paused]).sort()).toEqual([[b.invoiceId, false], [next, true]].sort());
  });

  it("INV-GB29 S29b: 멈춘 선물함의 취소 줄에는 지금 큰 상자(고칠 대상)와 멈춤 표시가 있고, 조건이 안 맞으면 다시 보내기가 내지 않는다", async () => {
    const b = measuredBox();
    expect((await cancel(owner, b.invoiceId)).error).toBeNull();
    const view = (await owner.rpc("office_gift_box_invoices")).data as { id: string; status: string; paused: boolean; current_cartons: { id: string; cod_fee_krw: number }[] }[];
    const row = view.find((v) => v.id === b.invoiceId)!;
    expect(row).toMatchObject({ status: "voided", paused: true });
    expect(row.current_cartons.map((c) => [c.id, c.cod_fee_krw])).toEqual([[b.cartons[0], 3000], [b.cartons[1], 0]]);
    // 확인 필요가 남으면 내지 않고 이유를 돌려준다(멈춤은 풀린다 — 확인 필요가 풀리면 평소처럼 나간다)
    psql(`insert into public.revgift_box_holds (box_id, written_nickname, measured_tier, measured_size_cm, measured_weight_kg, recorded_by) values ('${b.boxId}', '모름', 'xsmall', 30, 1, '${OWNER_ACCOUNT}')`);
    psql(`update public.revgift_boxes set status = 'held' where id = '${b.boxId}'`);
    const resumed = await owner.rpc("office_gift_box_resume_invoice", { p_box_id: b.boxId });
    expect(resumed.error).toBeNull();
    expect(resumed.data).toEqual({ result: "not_ready" });
    expect(invoiceOf(b.boxId)).toBe("");
    expect(boxRow(b.boxId).paused).toBe(false);
  });

  it("INV-GB29 S29c (실패경로): 승인 중·결제 완료 명세서는 취소 거부, 멈춤이 아니면 다시 재기·착불 고치기 거부", async () => {
    const confirming = measuredBox();
    const started = await haru.rpc("revgift_box_start_payment", { p_box_id: confirming.boxId });
    expect(psql(`select public.claim_revgift_box_payment('${(started.data as { toss_order_id: string }).toss_order_id}')`)).toBe("t");
    const r1 = await cancel(owner, confirming.invoiceId);
    expect(r1.error?.code).toBe("55000");
    expect(invoiceOf(confirming.boxId)).toBe(confirming.invoiceId);

    deleteBoxes();
    const paid = measuredBox();
    const s2 = await haru.rpc("revgift_box_start_payment", { p_box_id: paid.boxId });
    psql(`update public.revgift_box_payments set status = 'done', payment_key = 'pk_test', settled_at = now() where toss_order_id = '${(s2.data as { toss_order_id: string }).toss_order_id}'`);
    const r2 = await cancel(owner, paid.invoiceId);
    expect(r2.error?.code).toBe("55000");
    expect(invoiceOf(paid.boxId)).toBe(paid.invoiceId);

    deleteBoxes();
    // 반송으로 넘어간 선물함은 결제 줄이 없어도 취소 거부
    const returning = measuredBox();
    psql(`update public.revgift_boxes set status = 'returning', returning_at = now() where id = '${returning.boxId}'`);
    expect((await cancel(owner, returning.invoiceId)).error?.code).toBe("55000");
    expect(invoiceOf(returning.boxId)).toBe(returning.invoiceId);

    deleteBoxes();
    // 보내는 중인 결제 요청 알림이 있으면 거부(본문이 이미 읽혀 옛 금액 메일이 나갈 수 있다)
    const sending = measuredBox();
    psql(`update public.notification_outbox set status = 'sending', claimed_at = now() where revgift_invoice_id = '${sending.invoiceId}'`);
    expect((await cancel(owner, sending.invoiceId)).error?.code).toBe("55006");
    expect(invoiceOf(sending.boxId)).toBe(sending.invoiceId);

    deleteBoxes();
    // 운영자 확인 표시가 붙은 결제 대기 줄도 취소 거부
    const review = measuredBox();
    const s3 = await haru.rpc("revgift_box_start_payment", { p_box_id: review.boxId });
    psql(`update public.revgift_box_payments set review_at = now() where toss_order_id = '${(s3.data as { toss_order_id: string }).toss_order_id}'`);
    expect((await cancel(owner, review.invoiceId)).error?.code).toBe("55000");

    deleteBoxes();
    // 멈춤이 아닌 도착 선물함: 실측한 선물을 라벨로 다시 재면 지금처럼 거부, 착불 고치기도 거부
    const open = measuredBox(false);
    psql(`insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier) values ('${open.boxId}', '${PROFILE.haru}', 'selected', 'xsmall')`);
    const again = await staff.rpc("office_gift_box_measure", { p_code: open.code, p_label: open.apps[0]!.label, p_nickname: null, p_size_cm: 100, p_weight_kg: 5, p_personal_krw: null });
    expect(again.error?.code).toBe("55000");
    // 닉네임으로 불러도 실측한 선물은 고르지 않는다(멈춤일 때만) — 실측값이 그대로다
    const byNick = await staff.rpc("office_gift_box_measure", { p_code: open.code, p_label: null, p_nickname: "별빛", p_size_cm: 100, p_weight_kg: 5, p_personal_krw: null });
    expect(byNick.data).not.toMatchObject({ result: "measured" });
    expect(psql(`select measured_size_cm::int || '/' || measured_tier from public.revgift_box_applications where id = '${open.apps[0]!.id}'`)).toBe("70/xsmall");
    const cod = await owner.rpc("office_gift_box_set_carton_cod", { p_carton_id: open.cartons[0], p_cod_fee_krw: 0 });
    expect(cod.error?.code).toBe("55000");
    // 멈춤이 아니면 다시 보내기도 거부
    expect((await owner.rpc("office_gift_box_resume_invoice", { p_box_id: open.boxId })).error?.code).toBe("55000");
    // 사유는 1~200자
    deleteBoxes();
    const b = measuredBox();
    for (const reason of ["", " ", "가".repeat(201)]) expect((await cancel(owner, b.invoiceId, reason)).error?.code).toBe("22023");
    // 착불 상한 밖
    expect((await cancel(owner, b.invoiceId)).error).toBeNull();
    const max = Number(psql("select (public.revgift_box_rules() ->> 'cod_max_krw')::int"));
    for (const fee of [-1, max + 1]) expect((await owner.rpc("office_gift_box_set_carton_cod", { p_carton_id: b.cartons[0], p_cod_fee_krw: fee })).error?.code).toBe("22023");
    expect((await owner.rpc("office_gift_box_set_carton_cod", { p_carton_id: b.cartons[0], p_cod_fee_krw: max })).error).toBeNull();
  });

  it("INV-GB29 ①②: 기한 지남도 취소된다 · 이미 나간 알림이 있어도 취소되고 통로·나간 시각이 기록에 남는다 · 6자리가 그새 다른 선물함에 쓰였으면 전체 거부", async () => {
    const overdue = measuredBox();
    psql(`update public.revgift_boxes set status = 'overdue' where id = '${overdue.boxId}'`);
    expect((await cancel(owner, overdue.invoiceId)).error).toBeNull();
    expect(boxRow(overdue.boxId)).toMatchObject({ status: "arrived", paused: true });

    deleteBoxes();
    const sent = measuredBox();
    // 발송 줄은 대기 → 보내는 중 → 나감 순서로만 바뀐다
    psql(`update public.notification_outbox set status = 'sending', claimed_at = now() where revgift_invoice_id = '${sent.invoiceId}'`);
    psql(`update public.notification_outbox set status = 'sent', claimed_at = null, finished_at = now() where revgift_invoice_id = '${sent.invoiceId}'`);
    expect((await cancel(owner, sent.invoiceId)).error).toBeNull();
    const mails = JSON.parse(psql(`select notifications::text from public.revgift_box_invoice_cancellations where invoice_id = '${sent.invoiceId}'`)) as { channel: string; status: string; finished_at: string | null }[];
    expect(mails.map((m) => [m.channel, m.status, /^\d{4}-\d{2}-\d{2}T/.test(String(m.finished_at))])).toEqual([["email", "sent", true]]);

    deleteBoxes();
    const taken = measuredBox();
    const other = measuredBox(false);
    psql(`update public.revgift_boxes set inbound_code = '${taken.code}' where id = '${other.boxId}'`);
    expect((await cancel(owner, taken.invoiceId)).error).not.toBeNull();
    expect(invoiceOf(taken.boxId)).toBe(taken.invoiceId);
    expect(boxRow(taken.boxId)).toMatchObject({ status: "invoiced", paused: false });
    expect(count(`select count(*) from public.revgift_box_invoice_cancellations where invoice_id = '${taken.invoiceId}'`)).toBe(0);
  });

  it("INV-GB29 ① (동시): 결제 승인 잡기가 선물함을 쥔 사이에 온 취소는 기다렸다가 「승인 중」을 보고 거부된다", async () => {
    const race = measuredBox();
    const s = await haru.rpc("revgift_box_start_payment", { p_box_id: race.boxId });
    const order = (s.data as { toss_order_id: string }).toss_order_id;
    // 다른 연결이 승인 잡기를 하고 2초 동안 끝내지 않는다 — 취소는 반드시 그 뒤에 줄 선다
    const hold = await holdRowLock(`select public.claim_revgift_box_payment('${order}')`, 2);
    const r = await cancel(owner, race.invoiceId);
    await hold.released;
    expect(r.error?.code).toBe("55000");
    expect(psql(`select status from public.revgift_box_payments where toss_order_id = '${order}'`)).toBe("confirming");
    expect(invoiceOf(race.boxId)).toBe(race.invoiceId);
  });

  it("INV-GB29 S29d (실패경로): 직원·크리에이터·팬은 거부(42501), 손님·서버 키는 실행 권한 없음, 취소 기록은 고칠 수 없다", async () => {
    const b = measuredBox();
    for (const client of [staff, haru, fan]) {
      expect((await cancel(client, b.invoiceId)).error?.code).toBe("42501");
      expect((await client.rpc("office_gift_box_resume_invoice", { p_box_id: b.boxId })).error?.code).toBe("42501");
      expect((await client.rpc("office_gift_box_set_carton_cod", { p_carton_id: b.cartons[0], p_cod_fee_krw: 0 })).error?.code).toBe("42501");
    }
    expect(invoiceOf(b.boxId)).toBe(b.invoiceId);
    expect((await admin.rpc("office_gift_box_cancel_invoice", { p_invoice_id: b.invoiceId, p_reason: "서버 키" })).error).not.toBeNull();
    for (const fn of ["office_gift_box_cancel_invoice(uuid, text)", "office_gift_box_resume_invoice(uuid)", "office_gift_box_set_carton_cod(uuid, integer)"]) {
      for (const role of ["anon", "service_role"]) {
        expect([fn, role, psql(`select has_function_privilege('${role}', 'public.${fn}', 'execute')`)]).toEqual([fn, role, "f"]);
      }
    }
    expect((await cancel(owner, b.invoiceId)).error).toBeNull();
    expect(() => psql(`update public.revgift_box_invoice_cancellations set reason = '고침' where invoice_id = '${b.invoiceId}'`)).toThrow();
    expect(() => psql(`delete from public.revgift_box_invoice_cancellations where invoice_id = '${b.invoiceId}'`)).toThrow();
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const priv of ["select", "insert", "update", "delete", "truncate"]) {
        expect([role, priv, psql(`select has_table_privilege('${role}', 'public.revgift_box_invoice_cancellations', '${priv}')`)]).toEqual([role, priv, "f"]);
      }
    }
    expect(() => psql("truncate public.revgift_box_invoice_cancellations")).toThrow();
    expect(count(`select count(*) from public.revgift_box_invoice_cancellations where invoice_id = '${b.invoiceId}'`)).toBe(1);
  });
});
