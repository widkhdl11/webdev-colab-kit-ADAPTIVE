import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { giftBoxInvoicesFromRows } from "../model/gift-box-invoices";
import { GiftBoxInvoices } from "./gift-box-invoices";

// 운영자 선물함 결제 요청 현황 (revgift-box INV-GB28). 화면은 DB 가 준 저장값만 그리고, 「내역」을 누르면 그 줄 아래에 팬 줄·큰 상자·합계가 펼쳐진다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROW = {
  id: "3c1d2e4a-1f7a-4c1e-9a55-8b0c2f9e4a10",
  box_id: "f1507205-2c09-4c13-aad6-fa9d3a6c8ce8",
  box_name: "생일 선물함",
  creator_name: "하루",
  created_at: "2026-12-14T03:00:00Z",
  due_at: "2026-12-21T03:00:00Z",
  status: "requested",
  fan_count: 2,
  amount_krw: 14400,
  shipping_fee_krw: 13000,
  service_fee_krw: 1400,
  carton_cod_krw: 4000,
  lines: [
    { line_no: 1, nickname: "별빛", tier: "xsmall", shipping_fee_krw: 4000, surcharge_region: "none", surcharge_krw: 0, service_fee_krw: 700, early_rate: false, amount_krw: 4700 },
    { line_no: 2, nickname: "구름빵", tier: "small", shipping_fee_krw: 4500, surcharge_region: "jeju", surcharge_krw: 500, service_fee_krw: 700, early_rate: false, amount_krw: 5700 },
  ],
  cartons: [{ received_at: "2026-12-14T01:00:00Z", waybill_no: "123456789012", cod_fee_krw: 4000 }],
};

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("INV-GB28: 선물함 결제 요청 현황 화면", () => {
  it("INV-GB28: 꼴이 다른 답(모르는 상태·주소 칸이 섞인 줄)은 받지 않는다", () => {
    expect(giftBoxInvoicesFromRows([ROW])).not.toBeNull();
    expect(giftBoxInvoicesFromRows([{ ...ROW, status: "unknown" }])).toBeNull();
    expect(giftBoxInvoicesFromRows([{ ...ROW, address: "서울" }])).toBeNull();
    expect(giftBoxInvoicesFromRows([{ ...ROW, lines: [{ ...ROW.lines[0], phone: "010" }] }])).toBeNull();
  });

  it("INV-GB28 S28: 목록 줄에 선물함·크리에이터·팬 수·금액·상태, 「내역」을 누르면 팬 줄·큰 상자·합계가 그 아래 펼쳐진다", () => {
    const rows = giftBoxInvoicesFromRows([ROW])!;
    act(() => root.render(<GiftBoxInvoices rows={rows} />));
    const row = host.querySelector("tbody tr")!;
    expect(row.textContent).toContain("생일 선물함");
    expect(row.textContent).toContain("하루");
    expect(row.textContent).toContain("14,400원");
    expect(row.textContent).toContain("결제 요청");
    expect(host.textContent).not.toContain("별빛"); // 접힌 동안 내역 없음
    const btn = row.querySelector("button")!;
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    act(() => btn.click());
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    const detail = row.nextElementSibling!;
    expect(detail.id).toBe(btn.getAttribute("aria-controls"));
    const text = detail.textContent!;
    expect(text).toContain("별빛");
    expect(text).toContain("극소형");
    expect(text).toContain("제주 500원");
    expect(text).toContain("123456789012");
    // 합계: 택배비·할증 = 배송비 칸 − 착불 큰 상자 · 착불 큰 상자 · 서비스료 · 결제 금액(모두 저장값)
    const kv = [...detail.querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    expect(kv).toEqual([["택배비·할증", "9,000원"], ["착불 큰 상자", "4,000원"], ["서비스료", "1,400원"], ["결제 금액", "14,400원"]]);
    act(() => btn.click());
    expect(host.textContent).not.toContain("별빛");
  });

  it("INV-GB28: 명세서가 없으면 빈 목록 문구", () => {
    act(() => root.render(<GiftBoxInvoices rows={[]} />));
    expect(host.textContent).toContain("아직 나간 결제 요청이 없어요.");
    expect(host.querySelector("table")).toBeNull();
  });

  it("INV-GB29: 새 칸이 없는 답(마이그레이션 전 DB)도 받는다 — 취소 칸은 비고 멈춤 아님", () => {
    const rows = giftBoxInvoicesFromRows([ROW])!;
    expect(rows[0]).toMatchObject({ cancelledAt: null, cancelReason: null, paused: false, currentCartons: [] });
  });
});

const CARTON_ID = "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10";
const NEW_KEYS = { cancelled_at: null, cancel_reason: null, paused: false, current_cartons: [] };
const openFirst = () => act(() => host.querySelector<HTMLButtonElement>("tbody tr button")!.click());
const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent);

describe("INV-GB29: 결제 요청 취소·다시 보내기 — 대표에게만", () => {
  it("INV-GB29 S29d: 직원 화면(canManage 없음)에는 펼쳐도 취소 버튼이 없다", () => {
    act(() => root.render(<GiftBoxInvoices rows={giftBoxInvoicesFromRows([{ ...ROW, ...NEW_KEYS }])!} />));
    openFirst();
    expect(buttons()).not.toContain("결제 요청 취소");
  });

  it("INV-GB29 ①: 대표 화면 — 결제 요청·기한 지남이면 취소 버튼, 승인 중·결제 완료·취소면 없다", () => {
    for (const [status, shown] of [["requested", true], ["overdue", true], ["confirming", false], ["paid", false], ["cancelled", false]] as const) {
      act(() => root.render(<GiftBoxInvoices rows={giftBoxInvoicesFromRows([{ ...ROW, ...NEW_KEYS, status }])!} canManage />));
      openFirst();
      expect([status, buttons().includes("결제 요청 취소")]).toEqual([status, shown]);
      act(() => root.render(<></>));
    }
  });

  it("INV-GB29 ⑤: 멈춘 취소 줄 — 상태 「결제 요청 취소」, 사유·취소 시각, 지금 큰 상자 착불 칸과 다시 보내기. 멈춤이 아니면 없다", () => {
    const voided = { ...ROW, status: "voided", cancelled_at: "2026-12-14T05:00:00Z", cancel_reason: "착불 금액 잘못 넣음", paused: true,
      current_cartons: [{ id: CARTON_ID, received_at: "2026-12-14T01:00:00Z", waybill_no: "123456789012", cod_fee_krw: 4000 }] };
    act(() => root.render(<GiftBoxInvoices rows={giftBoxInvoicesFromRows([voided])!} canManage />));
    expect(host.querySelector("tbody tr")!.textContent).toContain("결제 요청 취소");
    openFirst();
    expect(host.textContent).toContain("착불 금액 잘못 넣음");
    expect(buttons()).toContain("결제 요청 다시 보내기");
    expect(buttons()).not.toContain("결제 요청 취소");
    expect(host.querySelector<HTMLInputElement>("input[inputmode=numeric]")!.value).toBe("4000");
    act(() => root.render(<></>));
    act(() => root.render(<GiftBoxInvoices rows={giftBoxInvoicesFromRows([{ ...voided, paused: false, current_cartons: [] }])!} canManage />));
    openFirst();
    expect(buttons()).not.toContain("결제 요청 다시 보내기");
    expect(host.querySelector("input")).toBeNull();
  });
});
