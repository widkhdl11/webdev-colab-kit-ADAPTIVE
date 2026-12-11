import { describe, expect, it } from "vitest";
import { ADMIN_ORDER_DELIVERIES_MAX, readAdminOrderDeliveries, readAdminOrderDetail } from "./read-admin-orders";

// 운영자 주문 상세 읽기 (admin-console INV-K23). DB 호출만 가짜로 두고 어떤 번호로 몇 번 찾는지 본다.

const summary = (orderNo: string) => ({
  order_no: orderNo,
  stage: "pending_payment",
  fan_id: "00000000-0000-4000-a000-000000000001",
  fan_nickname: "별빛",
  creator_profile_id: null,
  creator_name: "하루",
  item_kind: "인형",
  item_category: "doll",
  anniversary_name: null,
  paid_at: null,
});

/** 있는 주문번호 목록을 받아, 그 번호면 결제 전 상세를 주고 아니면 빈 값을 주는 가짜 DB */
function fakeDb(existing: readonly string[]) {
  const asked: string[] = [];
  const client = {
    rpc: async (_fn: string, args: { p_order_no: string }) => {
      asked.push(args.p_order_no);
      return { data: existing.includes(args.p_order_no) ? { paid: false, summary: summary(args.p_order_no) } : null, error: null };
    },
  };
  return { client: client as unknown as Parameters<typeof readAdminOrderDetail>[0], asked };
}

describe("INV-K23: 주문 상세 읽기", () => {
  it("INV-K23: 상자 번호로 들어오면 그 번호의 주문이 없을 때만 -N 을 뗀 주문을 찾는다", async () => {
    const db = fakeDb(["FC-ABC12"]);
    expect((await readAdminOrderDetail(db.client, "FC-ABC12-2"))?.summary.orderNo).toBe("FC-ABC12");
    expect(db.asked).toEqual(["FC-ABC12-2", "FC-ABC12"]);
  });

  it("INV-K23: 상자 나눔 꼴(FC-001-2) 주문번호가 따로 있으면 그 주문이 나온다 — 떼지 않는다", async () => {
    const db = fakeDb(["FC-001", "FC-001-2"]);
    expect((await readAdminOrderDetail(db.client, "FC-001-2"))?.summary.orderNo).toBe("FC-001-2");
    expect(db.asked).toEqual(["FC-001-2"]);
  });

  it("INV-K23 (실패경로): 꼴이 아닌 번호는 DB 를 부르지 않고 없는 주문, 뗀 번호도 없으면 없는 주문", async () => {
    const db = fakeDb([]);
    expect(await readAdminOrderDetail(db.client, "' or 1=1 --")).toBeNull();
    expect(db.asked).toEqual([]);
    expect(await readAdminOrderDetail(db.client, "FC-ZZZZZ-3")).toBeNull();
    expect(db.asked).toEqual(["FC-ZZZZZ-3", "FC-ZZZZZ"]);
  });
});

describe("INV-DS15: 주문 배송 칸 읽기 — 넘긴 주문번호만", () => {
  function fakeRpc(data: unknown) {
    const calls: { fn: string; args: unknown }[] = [];
    const client = {
      rpc: async (fn: string, args: unknown) => {
        calls.push({ fn, args });
        return { data, error: null };
      },
    } as never;
    return { calls, client };
  }

  it("INV-DS15: 주문번호 배열을 그대로 넘기고 주문번호 → 배송 칸으로 돌려받는다", async () => {
    const { calls, client } = fakeRpc([{ order_no: "FC-AAA01", delivery: "in_transit", delivered_at: null }]);
    const got = await readAdminOrderDeliveries(client, ["FC-AAA01", "FC-AAA02"]);
    expect(calls).toEqual([{ fn: "admin_order_deliveries", args: { p_order_nos: ["FC-AAA01", "FC-AAA02"] } }]);
    expect(got.get("FC-AAA01")).toEqual({ delivery: "in_transit", deliveredAt: null });
    expect(got.has("FC-AAA02")).toBe(false);
  });

  it("INV-DS15 (실패경로): 빈 목록이면 DB 를 부르지 않고, 한도를 넘기면 부르지 않고 던진다", async () => {
    const { calls, client } = fakeRpc([]);
    expect((await readAdminOrderDeliveries(client, [])).size).toBe(0);
    const many = Array.from({ length: ADMIN_ORDER_DELIVERIES_MAX + 1 }, (_, i) => `FC-A${String(i).padStart(4, "0")}`);
    await expect(readAdminOrderDeliveries(client, many)).rejects.toThrow();
    expect(calls).toEqual([]);
  });
});
