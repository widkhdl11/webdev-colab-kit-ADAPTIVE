import { describe, expect, it } from "vitest";
import { setOrderDelivery } from "./set-order-delivery";

// 대표의 배송 완료·되돌리기 (delivery-status INV-DS15). 대표 판정·설정값·주문 상태·기록은 DB 함수가 최종으로 한다.

type Who = { operator: boolean; owner: boolean };

function fakeClient(error: { code: string } | null, who: Who = { operator: true, owner: true }) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => {
      if (fn === "is_operator") return { data: who.operator, error: null };
      if (fn === "is_owner") return { data: who.owner, error: null };
      calls.push({ fn, args });
      return { data: error ? null : true, error };
    },
  } as never;
  return { calls, client };
}

describe("INV-DS15: 대표의 배송 완료·되돌리기 (서버)", () => {
  it("INV-DS15 (S15): 대표가 배송 완료·되돌리기 — 주문번호와 값을 그대로 DB 함수에 넘기고 200", async () => {
    const { calls, client } = fakeClient(null);
    expect(await setOrderDelivery(client, { orderNo: "FC-7K3M9", to: "delivered" })).toEqual({ status: 200, body: { ok: true } });
    expect(await setOrderDelivery(client, { orderNo: "FC-7K3M9-2", to: "in_transit" })).toEqual({ status: 200, body: { ok: true } });
    expect(calls).toEqual([
      { fn: "admin_set_order_delivery", args: { p_order_no: "FC-7K3M9", p_to: "delivered" } },
      { fn: "admin_set_order_delivery", args: { p_order_no: "FC-7K3M9-2", p_to: "in_transit" } },
    ]);
  });

  it("INV-DS15 ① (S15b, 실패경로): 운영자가 아니면 404, 직원 운영자는 403 — 둘 다 DB 함수를 부르지 않는다", async () => {
    const guest = fakeClient(null, { operator: false, owner: false });
    expect((await setOrderDelivery(guest.client, { orderNo: "FC-7K3M9", to: "delivered" })).status).toBe(404);
    expect(guest.calls).toEqual([]);
    const staff = fakeClient(null, { operator: true, owner: false });
    expect(await setOrderDelivery(staff.client, { orderNo: "FC-7K3M9", to: "delivered" })).toEqual({ status: 403, body: { message: "배송 상태는 대표만 바꿀 수 있어요." } });
    expect(staff.calls).toEqual([]);
  });

  it("INV-DS15 ③ (실패경로): 없는 값·꼴이 틀린 주문번호·남는 칸은 DB 를 부르지 않고 400", async () => {
    const { calls, client } = fakeClient(null);
    for (const body of [null, { orderNo: "FC-7K3M9", to: "arrived" }, { orderNo: "XX-1", to: "delivered" }, { orderNo: "FC-7K3M9", to: "delivered", actor: "x" }]) {
      expect((await setOrderDelivery(client, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it("INV-DS15 ①②③ (실패경로): DB 거부 — 42501 → 403, 55000(webhook·출고 전) → 409, P0002 → 404", async () => {
    expect((await setOrderDelivery(fakeClient({ code: "42501" }).client, { orderNo: "FC-7K3M9", to: "delivered" })).status).toBe(403);
    expect(await setOrderDelivery(fakeClient({ code: "55000" }).client, { orderNo: "FC-7K3M9", to: "delivered" })).toEqual({
      status: 409,
      body: { message: "배송 상태를 바꿀 수 있는 주문이 아니에요. 새로고침해 주세요." },
    });
    expect((await setOrderDelivery(fakeClient({ code: "P0002" }).client, { orderNo: "FC-7K3M9", to: "delivered" })).status).toBe(404);
  });
});
