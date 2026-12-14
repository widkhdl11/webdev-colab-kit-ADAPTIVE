import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, postOffice } = vi.hoisted(() => ({ refresh: vi.fn(), postOffice: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock("@/entities/parcel/api/post-office-client", () => ({ postOffice }));

import { giftBoxInvoicesFromRows } from "../model/gift-box-invoices";
import { GiftBoxInvoices } from "./gift-box-invoices";
import { CancelInvoiceButton } from "./invoice-actions";

// 결제 요청 취소 창 (revgift-box INV-GB29 ①, docs/ux/pages/admin-gift-box-invoices.md cancel_confirm).
// 취소가 거부되면 창과 이유를 그대로 둔다 — 바로 새로 고치면 상태가 「승인 중」으로 바뀐 줄에서 버튼째 창이 사라져 이유를 못 읽는다.
// 새로 고침은 창을 닫을 때 한다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom 은 dialog 의 showModal·close 를 그리지 않는다 — 열림 표시와 close 이벤트만 흉내 낸다
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute("open");
  this.dispatchEvent(new Event("close"));
};

const INVOICE = "3c1d2e4a-1f7a-4c1e-9a55-8b0c2f9e4a10";
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  refresh.mockReset();
  postOffice.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
async function openAndConfirm() {
  act(() => root.render(<CancelInvoiceButton invoiceId={INVOICE} boxName="생일 선물함" amountKrw={8400} />));
  act(() => button("결제 요청 취소").click());
  const area = host.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "착불 잘못 넣음");
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("취소하기").click());
}

describe("INV-GB29 ①: 결제 요청 취소 창", () => {
  it("INV-GB29 ①: 거부되면 창과 이유가 남고, 닫을 때 새로 고친다", async () => {
    postOffice.mockResolvedValue({ kind: "failed", status: 409, message: "결제가 시작됐거나 끝난 결제 요청은 취소할 수 없어요.", reason: null });
    await openAndConfirm();
    expect(host.querySelector("dialog")!.hasAttribute("open")).toBe(true);
    expect(host.textContent).toContain("결제가 시작됐거나 끝난 결제 요청은 취소할 수 없어요.");
    expect(refresh).not.toHaveBeenCalled();
    act(() => button("닫기").click());
    expect(host.querySelector("dialog")!.hasAttribute("open")).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("INV-GB29 ①: 취소되면 창을 닫고 새로 고친다(한 번)", async () => {
    postOffice.mockResolvedValue({ kind: "ok", body: { result: "cancelled" } });
    await openAndConfirm();
    expect(postOffice).toHaveBeenCalledWith("/api/admin/gift-box-invoices", { kind: "cancel", invoiceId: INVOICE, reason: "착불 잘못 넣음" });
    expect(host.querySelector("dialog")!.hasAttribute("open")).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("INV-GB29 ①: 거부 없이 그냥 닫으면 새로 고치지 않는다", () => {
    act(() => root.render(<CancelInvoiceButton invoiceId={INVOICE} boxName="생일 선물함" amountKrw={8400} />));
    act(() => button("결제 요청 취소").click());
    act(() => button("닫기").click());
    expect(refresh).not.toHaveBeenCalled();
  });
});

const BOX = "f1507205-2c09-4c13-aad6-fa9d3a6c8ce8";
const CARTON = "7a0d6b52-93c4-4f0e-8b7e-2a7b3c1d9e01";
const VOIDED = {
  id: INVOICE, box_id: BOX, box_name: "생일 선물함", creator_name: "하루", created_at: "2026-12-14T03:00:00Z", due_at: "2026-12-21T03:00:00Z",
  status: "voided", fan_count: 1, amount_krw: 4700, shipping_fee_krw: 4000, service_fee_krw: 700, carton_cod_krw: 0,
  lines: [{ line_no: 1, nickname: "별빛", tier: "xsmall", shipping_fee_krw: 4000, surcharge_region: "none", surcharge_krw: 0, service_fee_krw: 700, early_rate: false, amount_krw: 4700 }],
  cartons: [{ received_at: "2026-12-14T01:00:00Z", waybill_no: "123456789012", cod_fee_krw: 0 }],
  cancelled_at: "2026-12-14T05:00:00Z", cancel_reason: "착불 잘못 넣음", paused: true,
  current_cartons: [{ id: CARTON, received_at: "2026-12-14T01:00:00Z", waybill_no: "123456789012", cod_fee_krw: 0 }],
};

describe("INV-GB29 ③④: 멈춘 선물함의 착불 고치기·다시 보내기가 보내는 값", () => {
  it("INV-GB29 ④: 「결제 요청 다시 보내기」는 그 줄의 선물함 번호를, 착불 「저장」은 그 큰 상자 번호와 넣은 금액을 보낸다", async () => {
    postOffice.mockResolvedValue({ kind: "ok", body: { result: "issued" } });
    act(() => root.render(<GiftBoxInvoices rows={giftBoxInvoicesFromRows([VOIDED])!} canManage />));
    act(() => button("내역").click());
    const input = host.querySelector<HTMLInputElement>("input[inputmode=numeric]")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "2500");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("저장").click());
    await act(async () => button("결제 요청 다시 보내기").click());
    expect(postOffice.mock.calls).toEqual([
      ["/api/admin/gift-box-invoices", { kind: "cod", cartonId: CARTON, codFeeKrw: 2500 }],
      ["/api/admin/gift-box-invoices", { kind: "resume", boxId: BOX }],
    ]);
  });
});
