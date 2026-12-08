import { afterEach, describe, expect, it } from "vitest";
import { approveRpc, deleteTestOrders, payTestOrder, psql, registerTestOrder, signedInClient } from "./helpers";
import { deleteTestRevgifts } from "./revgift-helpers";

// 「결제·환불」 목록의 크리에이터 승인 상태 (admin-console INV-K21).
// 운영자 결제 내역 읽기(admin_payment_rows)가 팬 선물 줄마다 승인 상태·승인 시각·기한을 준다. 서명 값은 주지 않는다.

afterEach(() => {
  deleteTestOrders();
  deleteTestRevgifts();
});

type Row = { order_no: string; unit_kind: string; approval_state: string | null; approval_at: string | null; approval_due_at: string | null } & Record<string, unknown>;

async function rowsAs(loginId: string): Promise<Row[]> {
  const { data, error } = await (await signedInClient(loginId)).rpc("admin_payment_rows");
  expect(error).toBeNull();
  return (data ?? []) as Row[];
}

async function rowOf(orderNo: string): Promise<Row> {
  const row = (await rowsAs("fankkuk_admin")).find((r) => r.order_no === orderNo);
  if (!row) throw new Error(`${orderNo} 줄이 없다`);
  return row;
}

async function paid(): Promise<{ orderId: string; orderNo: string; requestId: string }> {
  const o = await registerTestOrder();
  const requestId = await payTestOrder(o);
  return { orderId: o.orderId, orderNo: o.orderNo, requestId };
}

const ms = (iso: string) => Date.parse(iso);

describe("INV-K21: 팬 선물 줄의 크리에이터 승인 상태", () => {
  it("INV-K21 (S21b): 승인 전 주문은 「승인 대기」, 기한은 결제 완료 시각 뒤 — 승인 시각은 없다", async () => {
    const g = await paid();
    const row = await rowOf(g.orderNo);
    expect(row.approval_state).toBe("waiting");
    expect(row.approval_at).toBeNull();
    const registered = psql(`select to_char(registered_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') from public.orders where id = '${g.orderId}'`);
    expect(row.approval_due_at).not.toBeNull();
    expect(ms(row.approval_due_at!)).toBeGreaterThan(ms(registered));
  });

  it("INV-K21 (S21): 크리에이터가 서명해 승인하면 「승인 완료」와 주문의 승인 시각, 기한은 비운다", async () => {
    const g = await paid();
    const r = await approveRpc(g.requestId);
    expect(r.data).toBe("approved");
    const row = await rowOf(g.orderNo);
    expect(row.approval_state).toBe("approved");
    const approvedAt = psql(`select to_char(approved_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') from public.orders where id = '${g.orderId}'`);
    expect(ms(row.approval_at!)).toBe(ms(approvedAt));
    expect(row.approval_due_at).toBeNull();
  });

  it("INV-K21 (S21b): 기한이 지나면 자동 처리 전이어도 「기한 지남」 — 기한 1분 전은 아직 「승인 대기」", async () => {
    const g = await paid();
    const first = await rowOf(g.orderNo);
    // 함수가 준 기한과 결제 완료 시각의 간격을 그대로 쓴다(규칙 값을 시험에 숫자로 쓰지 않는다)
    const gapSec = psql(`select extract(epoch from ('${first.approval_due_at}'::timestamptz - registered_at))::bigint from public.orders where id = '${g.orderId}'`);
    psql(`update public.orders set registered_at = now() - make_interval(secs => ${gapSec} - 60) where id = '${g.orderId}'`);
    expect((await rowOf(g.orderNo)).approval_state).toBe("waiting");
    psql(`update public.orders set registered_at = now() - make_interval(secs => ${gapSec} + 60) where id = '${g.orderId}'`);
    expect((await rowOf(g.orderNo)).approval_state).toBe("expired");
  });

  it("INV-K21 (S21b): 크리에이터가 거절하면 「거절」", async () => {
    const g = await paid();
    const d = await (await signedInClient("haru_creator")).rpc("decline_gift", { p_request_id: g.requestId, p_block: false });
    expect(d.error).toBeNull();
    expect((await rowOf(g.orderNo)).approval_state).toBe("declined");
  });

  it("INV-K21 (S21b): 승인 전에 팬이 취소하면 「주문 취소」, 기한은 비운다", async () => {
    const g = await paid();
    expect((await (await signedInClient("byeolbit_fan")).rpc("cancel_my_gift", { p_order_no: g.orderNo })).error).toBeNull();
    const row = await rowOf(g.orderNo);
    expect(row.approval_state).toBe("canceled");
    expect(row.approval_due_at).toBeNull();
  });

  it("INV-K21 (실패경로): 팬·크리에이터가 읽으면 빈 결과 — 승인 상태도 나오지 않는다", async () => {
    const g = await paid();
    expect((await rowOf(g.orderNo)).approval_state).toBe("waiting");
    expect(await rowsAs("byeolbit_fan")).toEqual([]);
    expect(await rowsAs("haru_creator")).toEqual([]);
  });

  it("INV-K21·K8: 줄에 서명 내용·서명자 값 칸이 없다 — 승인 칸은 상태·시각·기한 셋뿐", async () => {
    const g = await paid();
    await approveRpc(g.requestId);
    const row = await rowOf(g.orderNo);
    const keys = Object.keys(row).filter((k) => k.startsWith("approval") || k.includes("sign"));
    expect(keys.sort()).toEqual(["approval_at", "approval_due_at", "approval_state"]);
  });
});
