import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminClient, deleteTestOrders, holdRowLock, psql, signedInClient } from "./helpers";
import { approve, FAN_PASS, fanSetsWaybill, finishPrint, inspect, paidGift, receiveAndLabel, waybill, type Unit } from "./office-helpers";
import { deleteTestRevgifts, followHaru, payTestRevgift, PROFILE, registerTestRevgift, unfollowHaru, type TestSend } from "./revgift-helpers";

// 출고 알림 발송 묶음 — DB 층 (docs/specs/notification-batching.md INV-NB6 · notifications.md INV-N3·N4, 시나리오 S6~S6f · S3g·S3h).
// 시각이 걸린 시험은 기다리지 않는다 — 열린 묶음의 마지막 출력 시각을 과거로 옮겨 「그만큼 시간이 흐른 상태」를 만든다(승인 요청 창 시험과 같은 방식).
// DB 의 now 는 바꾸지 않는다. 묶음을 닫는 자동 처리는 notification_close_ship_batches(5분마다 도는 office_run_scheduled 도 부른다).

const OUTBOX = "public.notification_outbox";
const ITEMS = "public.notification_digest_items";
const PREFS = "public.notification_preferences";
const BATCHES = "public.ship_notice_batches";
const BATCH_PARCELS = "public.ship_notice_batch_parcels";
const BYEOLBIT = PROFILE.byeolbit;
const HARU = PROFILE.haru;

const run = promisify(execFile);

// 상자 셋을 입고·검수·승인까지 실제 처리로 만드는 시험이 있어 기본 30초로는 모자라다
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

beforeEach(() => {
  psql(`delete from ${OUTBOX}; delete from ${ITEMS}; delete from ${PREFS}; delete from public.notification_kakao_templates;`);
});

afterEach(() => {
  deleteTestOrders();
  deleteTestRevgifts();
  unfollowHaru([PROFILE.daltokki]);
  psql(`delete from ${OUTBOX}; delete from ${ITEMS}; delete from ${PREFS}; delete from public.notification_kakao_templates;`);
});

function setInstant(account: string, on: boolean): void {
  psql(`insert into ${PREFS} (account_id, instant) values ('${account}', ${on}) on conflict (account_id) do update set instant = excluded.instant`);
}

/** 별빛 → 하루 선물, 상자 n 개를 모두 입고·검수 통과·승인까지 — 송장 출력만 남은 상태. 돌려주는 qrs 는 상자 순서 */
async function readyGift(n: number): Promise<{ g: Unit; qrs: string[] }> {
  const g = await paidGift(n);
  const staff = await signedInClient("fankkuk_staff");
  const qrs: string[] = [];
  for (const boxId of g.boxIds) {
    const no = waybill();
    await fanSetsWaybill(boxId, no);
    const qr = await receiveAndLabel(staff, no);
    await inspect(staff, qr, FAN_PASS);
    qrs.push(qr);
  }
  await approve(g);
  return { g, qrs };
}

function print(qr: string): void {
  expect(finishPrint(qr, waybill())).toBeNull();
}

/** 송장 출력 DB 마무리를 다른 연결에서 — 동시 시험용(psql 헬퍼는 기다리는 동안 다른 일을 못 한다) */
async function printAsync(qr: string): Promise<void> {
  const fn = psql(`select case when share_id is null then 'invoice_finish_print' else 'revgift_finish_print' end from public.office_parcels where qr_code = '${qr}'`);
  await run("docker", ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-c", `select public.${fn}('${qr}', '${waybill()}')`]);
}

const payment = (p: { orderId?: string; sendId?: string }) => (p.orderId ? `order_id = '${p.orderId}'` : `send_id = '${p.sendId}'`);

/** 그 결제의 열린 묶음을 마지막 출력이 그만큼 전인 것으로 */
function ageOpen(p: { orderId?: string; sendId?: string }, interval: string): void {
  psql(`update ${BATCHES} set opened_at = opened_at - interval '${interval}', last_printed_at = last_printed_at - interval '${interval}' where ${payment(p)} and closed_at is null`);
}

async function closeBatches(): Promise<number> {
  const r = await adminClient().rpc("notification_close_ship_batches");
  if (r.error) throw new Error(`notification_close_ship_batches 실패: ${r.error.code} ${r.error.message}`);
  return r.data as number;
}

/** 그 결제의 묶음 「차례|상자 수|열림/닫힘」 — 상자 수는 묶음에 든 상자 */
function batchesOf(p: { orderId?: string; sendId?: string }): string[] {
  const out = psql(
    `select b.seq || '|' || (select count(*) from ${BATCH_PARCELS} x where x.batch_id = b.id) || '|' || case when b.closed_at is null then 'open' else 'closed' end
     from ${BATCHES} b where ${payment(p)} order by b.seq`,
  );
  return out === "" ? [] : out.split("\n");
}

/** 닫힌 묶음에 적힌 상자 수와 실제로 그 묶음에 든 상자 수 */
function closedCounts(p: { orderId?: string; sendId?: string }, seq: number): { stored: number; actual: number } {
  const [stored, actual] = psql(
    `select b.box_count || '|' || (select count(*) from ${BATCH_PARCELS} x where x.batch_id = b.id) from ${BATCHES} b where b.${payment(p)} and b.seq = ${seq}`,
  ).split("|");
  return { stored: Number(stored), actual: Number(actual) };
}

/** sql 을 한 트랜잭션에서 실행하고 커밋 전에 그만큼 머문다 — 그 sql 이 잡은 잠금을 쥔 채. sql 이 끝나고 잠자기에 들어간 뒤 돌아오고, result 는 sql 의 결과 */
async function holdWithResult(sql: string, seconds: number): Promise<{ result: Promise<string> }> {
  const marker = `hold_with_result_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const child = spawn(
    "docker",
    ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-At", "-c", `begin; ${sql}; select pg_sleep(${seconds}) as ${marker}; commit;`],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let out = "";
  child.stdout.on("data", (d: Buffer) => (out += d.toString()));
  const result = new Promise<string>((resolve, reject) => {
    child.on("exit", (code) => (code === 0 ? resolve(out.split(/\r?\n/).filter((l) => l.trim() !== "")[0] ?? "") : reject(new Error(`holdWithResult 실패 (${code})`))));
  });
  for (let i = 0; i < 100; i++) {
    const n = psql(`select count(*) from pg_stat_activity where state = 'active' and query like '%as ${marker}%' and wait_event = 'PgSleep' and pid <> pg_backend_pid()`);
    if (n === "1") return { result };
    await new Promise((r) => setTimeout(r, 50));
  }
  child.kill();
  throw new Error("holdWithResult: 실행이 시작되지 않았다");
}

/** 그 결제의 출고 줄 「묶음 차례|받는 계정|통로」 */
function shippedRows(p: { orderId?: string; sendId?: string }): string[] {
  const out = psql(
    `select b.seq || '|' || n.account_id || '|' || n.channel from ${OUTBOX} n join ${BATCHES} b on b.id = n.ship_batch_id
     where n.kind = 'shipped' and b.${payment(p)} order by b.seq, n.channel`,
  );
  return out === "" ? [] : out.split("\n");
}

const allShipped = () => Number(psql(`select count(*) from ${OUTBOX} where kind = 'shipped'`));

type Claimed = { id: string; kind: string; round: number; order_no: string | null; nickname: string; box_count: number | null; total_box_count: number | null; recipient_is_creator: boolean; must_deliver: boolean };

async function claimOnly(id: string): Promise<Claimed[]> {
  psql(`update ${OUTBOX} set next_attempt_at = case when id = '${id}' then now() - interval '1 minute' else now() + interval '1 day' end where status = 'pending'`);
  const r = await adminClient().rpc("notification_claim", { p_limit: 5 });
  if (r.error) throw new Error(`notification_claim 실패: ${r.error.code} ${r.error.message}`);
  return r.data as Claimed[];
}

function shippedRowId(p: { orderId?: string; sendId?: string }, seq: number): string {
  const id = psql(`select n.id from ${OUTBOX} n join ${BATCHES} b on b.id = n.ship_batch_id where n.kind = 'shipped' and n.channel = 'email' and b.${payment(p)} and b.seq = ${seq}`);
  if (!id) throw new Error(`출고 줄이 없다: 차례 ${seq}`);
  return id;
}

async function claimCounts(p: { orderId?: string; sendId?: string }, seq: number): Promise<[number | null, number | null]> {
  const [c] = await claimOnly(shippedRowId(p, seq));
  return [c!.total_box_count, c!.box_count];
}

// ── INV-NB6 발송 묶음 ─────────────────────────────────────────────

describe("출고 알림 발송 묶음 (INV-NB6)", () => {
  it("INV-NB6 · INV-N4 (S6): 10:00·10:30·11:10 출력 — 13:10 전에는 출고 줄이 없고, 13:10 뒤 자동 처리에서 「3상자 중 3상자」 줄 하나(차례 1)", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(3);
    print(qrs[0]!);
    ageOpen(g, "30 minutes");
    print(qrs[1]!);
    ageOpen(g, "40 minutes");
    print(qrs[2]!);
    expect(batchesOf(g)).toEqual(["1|3|open"]);
    expect(await closeBatches()).toBe(0);
    // 12:10 · 13:09 — 아직 2시간이 안 됐다
    ageOpen(g, "1 hour");
    expect(await closeBatches()).toBe(0);
    ageOpen(g, "59 minutes");
    expect(await closeBatches()).toBe(0);
    expect(shippedRows(g)).toEqual([]);
    // 13:10
    ageOpen(g, "1 minute");
    expect(await closeBatches()).toBe(1);
    expect(batchesOf(g)).toEqual(["1|3|closed"]);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    const [c] = await claimOnly(shippedRowId(g, 1));
    expect([c!.kind, c!.order_no, c!.total_box_count, c!.box_count, c!.recipient_is_creator, c!.must_deliver]).toEqual(["shipped", g.orderNo, 3, 3, false, false]);
  });

  it("INV-NB6 · INV-N4 (S6b): 10:00 에 둘, 15:00 에 하나 — 12:00 뒤 「3상자 중 2상자」(차례 1), 17:00 뒤 「3상자 중 1상자」(차례 2)", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(3);
    print(qrs[0]!);
    print(qrs[1]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    print(qrs[2]!);
    expect(batchesOf(g)).toEqual(["1|2|closed", "2|1|open"]);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(batchesOf(g)).toEqual(["1|2|closed", "2|1|closed"]);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`, `2|${BYEOLBIT}|email`]);
    expect(await claimCounts(g, 1)).toEqual([3, 2]);
    expect(await claimCounts(g, 2)).toEqual([3, 1]);
  });

  it("INV-NB6 ① (S6c, 실패경로): 같은 상자를 다시 출력해도 묶음의 상자 수가 늘지 않고, 닫힌 뒤 다시 출력해도 새 묶음이 열리지 않는다", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(2);
    print(qrs[0]!);
    print(qrs[0]!);
    expect(batchesOf(g)).toEqual(["1|1|open"]);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    print(qrs[0]!);
    expect(batchesOf(g)).toEqual(["1|1|closed"]);
    expect(await closeBatches()).toBe(0);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
  });

  it("INV-NB6 ② (경계): 출력 쪽 2시간 — 마지막 출력 + 1시간 59분의 출력은 같은 묶음, + 2시간이 넘은 출력은 그 묶음을 닫고 새 묶음을 연다", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(3);
    print(qrs[0]!);
    ageOpen(g, "1 hour 59 minutes");
    print(qrs[1]!);
    expect(batchesOf(g)).toEqual(["1|2|open"]);
    ageOpen(g, "2 hours 1 minute");
    print(qrs[2]!);
    expect(batchesOf(g)).toEqual(["1|2|closed", "2|1|open"]);
    expect(closedCounts(g, 1)).toEqual({ stored: 2, actual: 2 });
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
  });

  it("INV-NB6 ⑥ (S6d, 동시): 같은 결제의 두 상자 출력이 동시에 — 열린 묶음은 하나, 두 상자가 그 묶음에 든다", async () => {
    const { g, qrs } = await readyGift(2);
    const lock = await holdRowLock(`select 1 from public.orders where id = '${g.orderId}' for update`, 2);
    const sentAt = Date.now();
    await Promise.all([printAsync(qrs[0]!), printAsync(qrs[1]!)]);
    await lock.released;
    // 두 출력 모두 결제 행 잠금이 풀릴 때까지 기다렸다 — 겹친 상태에서 시작했다
    expect(Date.now() - sentAt).toBeGreaterThanOrEqual(1000);
    expect(batchesOf(g)).toEqual(["1|2|open"]);
  });

  it("INV-NB6 ⑥ (S6d, 동시 — 출력이 먼저 잠금): 2시간이 막 지난 열린 묶음을 출력이 잡은 동안 닫기가 오면 닫기는 그 묶음을 건너뛰고(0), 출력이 닫고 새 묶음을 연다", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(2);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    // 출력 한 건이 묶음 행을 잡은 채(커밋 전) 2초 머문다 — 그 사이 닫기를 부른다
    const printing = await holdWithResult(`select public.invoice_finish_print('${qrs[1]}', '${waybill()}')`, 2);
    const closedByScheduler = await closeBatches();
    // 출력의 결과는 오류 없음(빈 값) — 커밋까지 기다린다
    await printing.result;
    expect(closedByScheduler).toBe(0);
    expect(batchesOf(g)).toEqual(["1|1|closed", "2|1|open"]);
    // 닫힌 묶음에 적힌 상자 수가 실제로 든 상자 수와 같다
    expect(closedCounts(g, 1)).toEqual({ stored: 1, actual: 1 });
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    expect(await closeBatches()).toBe(0);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
  });

  it("INV-NB6 ⑥ (S6d, 동시 — 닫기가 먼저 잠금): 닫기가 묶음을 잡은 동안 새 출력이 오면 출력은 기다렸다가 닫힌 것을 보고 새 묶음을 연다 — 닫기는 1, 닫힌 묶음의 상자 수는 실제와 같다", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(2);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    const closing = await holdWithResult(`select public.notification_close_ship_batches()`, 2);
    const sentAt = Date.now();
    await printAsync(qrs[1]!);
    // 출력은 닫기의 묶음 행 잠금이 풀릴 때까지 기다렸다 — 겹친 상태에서 시작했다
    expect(Date.now() - sentAt).toBeGreaterThanOrEqual(1000);
    expect(await closing.result).toBe("1");
    expect(batchesOf(g)).toEqual(["1|1|closed", "2|1|open"]);
    expect(closedCounts(g, 1)).toEqual({ stored: 1, actual: 1 });
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    expect(await closeBatches()).toBe(0);
  });

  it("INV-NB6 ⑥ (S6d, 동시): 닫기 셋이 동시에 돌아도 묶음은 한 번 닫히고 출고 줄은 하나", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(1);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    const counts = await Promise.all([closeBatches(), closeBatches(), closeBatches()]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    expect(allShipped()).toBe(1);
  });

  it("INV-NB6 ⑥ (실패경로): 결제마다 열린 묶음은 DB 가 하나만 받는다 — 같은 결제에 두 번째 열린 묶음을 직접 넣으면 거부, 상자는 두 묶음에 들지 못한다", async () => {
    const { g, qrs } = await readyGift(1);
    print(qrs[0]!);
    const second = psql(
      `do $$ begin insert into ${BATCHES} (order_id, seq, opened_at, last_printed_at) values ('${g.orderId}', 2, now(), now());
         perform set_config('fankkuk_test.state', 'ok', false); exception when others then perform set_config('fankkuk_test.state', sqlstate, false); end $$;
       select current_setting('fankkuk_test.state')`,
    ).split("\n").pop();
    expect(second).toBe("23505");
    const parcel = psql(`select id from public.office_parcels where qr_code = '${qrs[0]}'`);
    psql(`update ${BATCHES} set closed_at = now(), box_count = 1, total_box_count = 1 where order_id = '${g.orderId}'`);
    const twice = psql(
      `do $$ declare v uuid; begin insert into ${BATCHES} (order_id, seq, opened_at, last_printed_at) values ('${g.orderId}', 2, now(), now()) returning id into v;
         insert into ${BATCH_PARCELS} (batch_id, parcel_id) values (v, '${parcel}');
         perform set_config('fankkuk_test.state', 'ok', false); exception when others then perform set_config('fankkuk_test.state', sqlstate, false); end $$;
       select current_setting('fankkuk_test.state')`,
    ).split("\n").pop();
    expect(twice).toBe("23505");
  });

  it("INV-NB6 ④ · INV-NB5 (S6f, 실패경로): 옛 「바로 받기」 값이 꺼짐이어도 묶음이 닫히면 출고 줄이 바로 생기고 하루 묶음 소식은 없다 — 오후 7시 묶음도 없다", async () => {
    setInstant(BYEOLBIT, false);
    const { g, qrs } = await readyGift(2);
    print(qrs[0]!);
    print(qrs[1]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    expect(psql(`select count(*) from ${ITEMS} where account_id = '${BYEOLBIT}'`)).toBe("0");
    const r = await adminClient().rpc("notification_enqueue_digest");
    expect(r.error).toBeNull();
    expect(psql(`select count(*) from ${OUTBOX} where account_id = '${BYEOLBIT}' and kind = 'status_digest'`)).toBe("0");
  });

  it("INV-NB6 ④ (S6f): 설정 줄이 없는 팬(기본)도 묶음이 닫히면 출고 줄이 바로 생긴다", async () => {
    const { g, qrs } = await readyGift(1);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    expect(psql(`select count(*) from ${ITEMS} where account_id = '${BYEOLBIT}'`)).toBe("0");
  });

  it("INV-NB6 · INV-N3 (S6e): 하루의 역조공 보내기 상자 둘 — 둘 다 출력, 2시간 뒤 하루에게 「2상자 중 2상자」 출고 줄 하나. 받는 팬들에게는 출고 줄이 없다", async () => {
    setInstant(HARU, true);
    setInstant(BYEOLBIT, true);
    setInstant(PROFILE.daltokki, true);
    const { send, qrs } = await readyRevgift();
    print(qrs[0]!);
    print(qrs[1]!);
    expect(batchesOf({ sendId: send.sendId })).toEqual(["1|2|open"]);
    ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows({ sendId: send.sendId })).toEqual([`1|${HARU}|email`]);
    expect(psql(`select count(*) from ${OUTBOX} where kind = 'shipped' and account_id in ('${BYEOLBIT}', '${PROFILE.daltokki}')`)).toBe("0");
    const [c] = await claimOnly(shippedRowId({ sendId: send.sendId }, 1));
    expect([c!.kind, c!.order_no, c!.nickname, c!.total_box_count, c!.box_count, c!.recipient_is_creator]).toEqual(["shipped", null, "하루", 2, 2, true]);
  });

  it("INV-NB5 · INV-NB6 ④ (S5e): 하루의 「한 번에 받기」 켜짐(옛 바로 받기 꺼짐) — 역조공 출고 묶음이 닫히면 출고 줄이 바로 간다. 하루 묶음 대기에는 들지 않는다", async () => {
    psql(`insert into ${PREFS} (account_id, instant, approval_batch) values ('${HARU}', false, true)`);
    const { send, qrs } = await readyRevgift();
    print(qrs[0]!);
    ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows({ sendId: send.sendId })).toEqual([`1|${HARU}|email`]);
    expect(psql(`select count(*) from ${ITEMS} where account_id = '${HARU}'`)).toBe("0");
  });
});

// ── INV-NB6 ③ 전체 상자 수는 나갈 상자만 (2026-12-10) ─────────────

describe("출고 알림의 전체 상자 수 (INV-NB6 ③)", () => {
  /** 트리거를 끄고 상자·몫 상태를 바로 바꾼다 — 그 상태에 이르는 흐름은 이 시험의 대상이 아니다 */
  const raw = (sql: string) => psql(`begin; set local session_replication_role = replica; ${sql}; commit;`);

  it("INV-NB6 ③ (팬 선물): 상자 넷 — 하나 출력, 하나는 아직 대기, 하나는 미도착으로 닫힘, 하나는 반송 대기 → 「2상자 중 1상자」", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(4);
    raw(`update public.boxes set missing_at = now() where id = '${g.boxIds[2]}'`);
    raw(`update public.office_parcels set state = 'return_waiting', return_waiting_at = now() where qr_code = '${qrs[3]}'`);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(await claimCounts(g, 1)).toEqual([2, 1]);
  });

  it("INV-NB6 ③ (팬 선물, 실패경로): 나가지 않는다고 확인되지 않은 상자(보류)는 센다 — 상자 셋 중 하나 출력, 하나 보류 → 「3상자 중 1상자」", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(3);
    raw(`update public.office_parcels set state = 'held' where qr_code = '${qrs[2]}'`);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(await claimCounts(g, 1)).toEqual([3, 1]);
  });

  it("INV-NB6 ③ (팬 선물): 이미 출고된 상자는 나중에 반송 단계가 돼도 센다 — 둘 출력·닫힘, 하나가 반송으로 바뀐 뒤 셋째 출력 → 「3상자 중 1상자」", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(3);
    print(qrs[0]!);
    print(qrs[1]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    raw(`update public.office_parcels set state = 'return_waiting', return_waiting_at = now() where qr_code = '${qrs[1]}'`);
    print(qrs[2]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(await claimCounts(g, 1)).toEqual([3, 2]);
    expect(await claimCounts(g, 2)).toEqual([3, 1]);
  });

  for (const [label, change] of [
    ["받지 않음", "reply = 'declined', replied_at = now()"],
    ["기한 지남", "reply = 'expired', replied_at = now()"],
    ["취소", "cancelled_at = now()"],
  ] as const) {
    it(`INV-NB6 ③ (역조공): 몫 둘 중 하나 출력, 다른 몫은 ${label} → 「1상자 중 1상자」`, async () => {
      setInstant(HARU, true);
      const { send, qrs } = await readyRevgift();
      raw(`update public.revgift_shares set ${change} where send_id = '${send.sendId}' and seq = 2`);
      print(qrs[0]!);
      ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
      expect(await closeBatches()).toBe(1);
      expect(await claimCounts({ sendId: send.sendId }, 1)).toEqual([1, 1]);
    });
  }

  it("INV-NB6 ③ (역조공, 실패경로): 다른 몫이 아직 받음·출력 전이면 센다 → 「2상자 중 1상자」", async () => {
    setInstant(HARU, true);
    const { send, qrs } = await readyRevgift();
    print(qrs[0]!);
    ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(await claimCounts({ sendId: send.sendId }, 1)).toEqual([2, 1]);
  });
});

/** 하루 → 별빛·달토끼 역조공 보내기 하나(몫 둘) — 결제 뒤 두 팬이 받고, 두 상자가 사무실 검수를 통과한 상태를 DB 에 바로 만든다.
 *  받기·주소 봉인·입고 흐름은 이 시험의 대상이 아니다(역조공 출력 시험이 본다) — 송장 출력 함수의 출고 조건(받음·검수 완료)만 맞춘다. */
async function readyRevgift(): Promise<{ send: TestSend; qrs: string[] }> {
  followHaru([PROFILE.daltokki]);
  const send = await registerTestRevgift([
    { fanId: BYEOLBIT, tier: "small" },
    { fanId: PROFILE.daltokki, tier: "small" },
  ]);
  await payTestRevgift(send);
  // 결제 때 몫마다 사무실 상자 줄이 생긴다 — 그 줄을 검수 완료로 옮긴다
  psql(
    `begin; set local session_replication_role = replica;
     update public.revgift_shares set reply = 'accepted', replied_at = now() - interval '2 days', received_at = now() - interval '1 day', inspected_at = now() - interval '1 day'
       where send_id = '${send.sendId}';
     insert into public.office_parcels (share_id, state) select s.id, 'awaiting' from public.revgift_shares s where s.send_id = '${send.sendId}' on conflict (share_id) do nothing;
     update public.office_parcels p set state = 'inspected', received_at = now() - interval '1 day', labeled_at = now() - interval '1 day', inspected_at = now() - interval '1 day'
       from public.revgift_shares s where s.id = p.share_id and s.send_id = '${send.sendId}';
     commit;`,
  );
  const qrs = psql(
    `select p.qr_code from public.office_parcels p join public.revgift_shares s on s.id = p.share_id where s.send_id = '${send.sendId}' order by s.seq`,
  ).split("\n");
  expect(qrs).toHaveLength(2);
  return { send, qrs };
}

// ── INV-N3 출고 알림 시점 ───────────────────────────────────────────

describe("출고 알림 시점 (INV-N3)", () => {
  it("INV-N3 (S3g): 검수 완료 주문 — 송장 출력 때 바로는 출고 줄이 없고 2시간 뒤 하나, 그 뒤 출고 확정에도 줄은 그대로 하나", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(1);
    const out = waybill();
    expect(finishPrint(qrs[0]!, out)).toBeNull();
    expect(allShipped()).toBe(0);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`]);
    const staff = await signedInClient("fankkuk_staff");
    expect((await staff.rpc("office_confirm_shipment", { p_qr: qrs[0], p_waybill: out })).error).toBeNull();
    expect(psql(`select status from public.orders where id = '${g.orderId}'`)).toBe("shipped");
    expect(await closeBatches()).toBe(0);
    expect(allShipped()).toBe(1);
  });

  it("INV-N3 · INV-N4 (S3h): 상자 둘 중 하나만 출력, 2시간 뒤 「2상자 중 1상자」 — 다음 날 둘째 출력, 2시간 뒤 「2상자 중 1상자」 줄이 하나 더(묶음 차례 2)", async () => {
    setInstant(BYEOLBIT, true);
    const { g, qrs } = await readyGift(2);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    // 다음 날 — 닫힌 묶음의 시각도 하루 앞으로(차례는 날짜가 아니라 묶음으로 정해진다)
    psql(`update ${BATCHES} set opened_at = opened_at - interval '1 day', last_printed_at = last_printed_at - interval '1 day' where order_id = '${g.orderId}'`);
    print(qrs[1]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`, `2|${BYEOLBIT}|email`]);
    expect(await claimCounts(g, 1)).toEqual([2, 1]);
    expect(await claimCounts(g, 2)).toEqual([2, 1]);
  });

  it("INV-N3 (실패경로): 출고는 발송 묶음으로만 생긴다 — 공통 함수를 출고로 직접 불러도 줄도 묶음 소식도 생기지 않는다", async () => {
    setInstant(BYEOLBIT, true);
    const g = await paidGift(1);
    expect(psql(`select public.notification_enqueue('shipped', '${g.orderId}', null, 1::smallint, '${BYEOLBIT}', now())`)).toBe("0");
    setInstant(BYEOLBIT, false);
    expect(psql(`select public.notification_enqueue('shipped', '${g.orderId}', null, 1::smallint, '${BYEOLBIT}', now())`)).toBe("0");
    expect(allShipped()).toBe(0);
    expect(psql(`select count(*) from ${ITEMS} where order_id = '${g.orderId}'`)).toBe("0");
  });
});

// ── 출고 알림톡 템플릿 — 팬과 역조공 크리에이터는 다른 템플릿 (2026-12-10) ─────

describe("출고 알림톡 템플릿 (INV-N7 · INV-NB6, 2026-12-10)", () => {
  function setShippedTemplates(fan: string, revgift: string | null): void {
    psql(
      `insert into public.notification_kakao_templates (kind, template_code, revgift_template_code) values ('shipped', '${fan}', ${revgift === null ? "null" : `'${revgift}'`})`,
    );
  }

  it("INV-N7 (S7): 팬 선물 — 출고 템플릿이 있으면 묶음이 닫힐 때 이메일·카카오 줄 둘", async () => {
    setInstant(BYEOLBIT, true);
    setShippedTemplates("TPL_SHIPPED", null);
    const { g, qrs } = await readyGift(1);
    print(qrs[0]!);
    ageOpen(g, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows(g)).toEqual([`1|${BYEOLBIT}|email`, `1|${BYEOLBIT}|kakao`]);
  });

  it("INV-N7 (실패경로): 역조공 — 팬 출고 템플릿이 있어도 역조공 칸이 비면 카카오 줄을 만들지 않는다(이메일 줄만)", async () => {
    setInstant(HARU, true);
    setShippedTemplates("TPL_SHIPPED", null);
    const { send, qrs } = await readyRevgift();
    print(qrs[0]!);
    ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows({ sendId: send.sendId })).toEqual([`1|${HARU}|email`]);
  });

  it("INV-N7: 역조공 — 역조공 칸에 템플릿이 있으면 이메일·카카오 줄 둘", async () => {
    setInstant(HARU, true);
    setShippedTemplates("TPL_SHIPPED", "TPL_SHIPPED_REV");
    const { send, qrs } = await readyRevgift();
    print(qrs[0]!);
    ageOpen({ sendId: send.sendId }, "2 hours 1 minute");
    expect(await closeBatches()).toBe(1);
    expect(shippedRows({ sendId: send.sendId })).toEqual([`1|${HARU}|email`, `1|${HARU}|kakao`]);
  });

  it("INV-N7 (실패경로): 역조공 칸은 출고 줄에만, 템플릿 코드 꼴만 받는다", () => {
    expect(() => psql(`insert into public.notification_kakao_templates (kind, template_code, revgift_template_code) values ('delivered', 'TPL_D', 'TPL_REV')`)).toThrow();
    expect(() => psql(`insert into public.notification_kakao_templates (kind, template_code, revgift_template_code) values ('shipped', 'TPL_S', 'bad code!')`)).toThrow();
    expect(psql(`select count(*) from public.notification_kakao_templates`)).toBe("0");
  });
});
