// @vitest-environment node
import { describe, expect, it } from "vitest";
import { INVOICE_MANAGE_MESSAGE, manageGiftBoxInvoice } from "./manage-gift-box-invoice";

// 선물함 결제 요청 취소·착불 고치기·다시 보내기의 서버 쪽 (revgift-box INV-GB29). 판정은 DB 가 하고, 여기서는 대표인지·꼴만 보고 답을 고른다.

const INVOICE = "3c1d2e4a-1f7a-4c1e-9a55-8b0c2f9e4a10";
const BOX = "f1507205-2c09-4c13-aad6-fa9d3a6c8ce8";
const CARTON = "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10";

function fakeClient(result: { data?: unknown; error?: { code: string } | null } = {}, access: "owner" | "staff" | "none" = "owner") {
  const calls: { fn: string; args: unknown }[] = [];
  return {
    calls,
    client: {
      rpc: async (fn: string, args?: unknown) => {
        if (fn === "is_operator") return { data: access !== "none", error: null };
        if (fn === "is_owner") return { data: access === "owner", error: null };
        calls.push({ fn, args });
        return { data: result.data ?? null, error: result.error ?? null };
      },
    } as never,
  };
}

describe("INV-GB29: 결제 요청 취소·다시 보내기 — 서버 쪽", () => {
  it("INV-GB29: 취소는 명세서 번호와 다듬은 사유만 넘긴다", async () => {
    const f = fakeClient();
    const r = await manageGiftBoxInvoice(f.client, { kind: "cancel", invoiceId: INVOICE, reason: "  착불 금액 잘못 넣음 " });
    expect(r).toEqual({ status: 200, body: { result: "cancelled" } });
    expect(f.calls).toEqual([{ fn: "office_gift_box_cancel_invoice", args: { p_invoice_id: INVOICE, p_reason: "착불 금액 잘못 넣음" } }]);
  });

  it("INV-GB29 S29d: 운영자가 아니면 404, 직원이면 403 — 둘 다 DB 를 부르지 않는다", async () => {
    for (const [access, status] of [["none", 404], ["staff", 403]] as const) {
      const f = fakeClient({}, access);
      expect((await manageGiftBoxInvoice(f.client, { kind: "resume", boxId: BOX })).status).toBe(status);
      expect(f.calls).toEqual([]);
    }
  });

  it("INV-GB29 S29c: 사유가 비거나 200자를 넘으면, 착불이 범위 밖이면 부르지 않고 400 — 금액 칸은 받지 않는다", async () => {
    const f = fakeClient();
    for (const reason of ["", "   ", "가".repeat(201)]) {
      expect(await manageGiftBoxInvoice(f.client, { kind: "cancel", invoiceId: INVOICE, reason })).toEqual({ status: 400, body: { message: INVOICE_MANAGE_MESSAGE.reason } });
    }
    for (const codFeeKrw of [-1, 1.5, 100001]) {
      expect(await manageGiftBoxInvoice(f.client, { kind: "cod", cartonId: CARTON, codFeeKrw })).toEqual({ status: 400, body: { message: INVOICE_MANAGE_MESSAGE.cod } });
    }
    expect((await manageGiftBoxInvoice(f.client, { kind: "cancel", invoiceId: INVOICE, reason: "사유", amountKrw: 1000 })).status).toBe(400);
    expect(f.calls).toEqual([]);
  });

  it("INV-GB29 S29c: DB 가 결제 시작·멈춤 아님으로 거부하면 409 와 그 이유", async () => {
    const started = fakeClient({ error: { code: "55000" } });
    expect(await manageGiftBoxInvoice(started.client, { kind: "cancel", invoiceId: INVOICE, reason: "사유" })).toEqual({ status: 409, body: { message: INVOICE_MANAGE_MESSAGE.started } });
    // 결제 요청 알림을 보내는 중이면 DB 가 55006(사용 중)으로 거부 — 결제 시작과 다른 이유, 몇 분 뒤 다시 누르면 된다
    const sending = fakeClient({ error: { code: "55006" } });
    expect(await manageGiftBoxInvoice(sending.client, { kind: "cancel", invoiceId: INVOICE, reason: "사유" })).toEqual({ status: 409, body: { message: INVOICE_MANAGE_MESSAGE.sending } });
    const cod = fakeClient({ error: { code: "55000" } });
    expect(await manageGiftBoxInvoice(cod.client, { kind: "cod", cartonId: CARTON, codFeeKrw: 0 })).toEqual({ status: 409, body: { message: INVOICE_MANAGE_MESSAGE.notPaused } });
    const forbidden = fakeClient({ error: { code: "42501" } });
    expect((await manageGiftBoxInvoice(forbidden.client, { kind: "resume", boxId: BOX })).status).toBe(403);
  });

  it("INV-GB29 S29b: 다시 보내기 — 나가면 200, 조건이 안 맞으면 409 안내, 모르는 답은 500", async () => {
    const issued = fakeClient({ data: { result: "issued", invoice_id: INVOICE } });
    expect(await manageGiftBoxInvoice(issued.client, { kind: "resume", boxId: BOX })).toEqual({ status: 200, body: { result: "issued" } });
    expect(issued.calls).toEqual([{ fn: "office_gift_box_resume_invoice", args: { p_box_id: BOX } }]);
    const notReady = fakeClient({ data: { result: "not_ready" } });
    expect(await manageGiftBoxInvoice(notReady.client, { kind: "resume", boxId: BOX })).toEqual({ status: 409, body: { message: INVOICE_MANAGE_MESSAGE.notReady } });
    const odd = fakeClient({ data: { result: "issued" } });
    expect((await manageGiftBoxInvoice(odd.client, { kind: "resume", boxId: BOX })).status).toBe(500);
    const cod = fakeClient({ data: null });
    expect(await manageGiftBoxInvoice(cod.client, { kind: "cod", cartonId: CARTON, codFeeKrw: 0 })).toEqual({ status: 200, body: { result: "saved" } });
    expect(cod.calls).toEqual([{ fn: "office_gift_box_set_carton_cod", args: { p_carton_id: CARTON, p_cod_fee_krw: 0 } }]);
  });
});
