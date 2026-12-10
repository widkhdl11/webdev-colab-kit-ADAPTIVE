import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addressCodeCheckChar } from "@/entities/parcel/model/address-code";
import type { StagePage } from "@/entities/parcel/model/stage-list";

// 입고 화면 — 대표의 「라벨 부착 확인까지 한 번에」와 올 예정 목록 (office-workflow INV-W18 S18f). 서버로 가는 호출만 가짜로 둔다.
const api = vi.hoisted(() => ({ postInbound: vi.fn() }));
vi.mock("../api/post-inbound-client", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { InboundWorkbench } from "./inbound-workbench";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const CODE = "K7M3X" + addressCodeCheckChar("K7M3X");
const LIST: StagePage = {
  rows: [{ qr: null, kind: "gift", orderNo: "FC-9", sender: "별빛", receiver: "하루", tier: "medium", item: "앨범", state: "no_waybill", nextStep: "wait_waybill", enteredAt: "2026-12-08T01:00:00Z" }],
  total: 1,
};

function render(access: "staff" | "owner") {
  act(() => root.render(<InboundWorkbench initialPending={null} operatorNickname="담당" access={access} list={LIST} />));
}

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function inbound() {
  const scan = host.querySelector<HTMLInputElement>("#inbound-scan")!;
  type(scan, "123456789012");
  await act(async () => {
    scan.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  type(host.querySelector<HTMLInputElement>("#inbound-code-input")!, CODE);
  await act(async () => {
    host.querySelector<HTMLFormElement>("form[aria-label='팬꾹 주소 6자리 입력']")!.requestSubmit();
  });
}

const toggle = () => [...host.querySelectorAll("label")].find((l) => l.textContent?.includes("라벨 부착 확인까지 한 번에"))?.querySelector("input") ?? null;

describe("입고 화면 (office-workflow INV-W18)", () => {
  it("INV-W18: 올 예정 목록은 결제일 묶음과 건수로 보이고, 줄에 버튼이 없다(보기만)", () => {
    render("owner");
    const text = host.textContent ?? "";
    expect(text).toContain("올 예정");
    expect(text).toContain("1건");
    expect(text).toContain("FC-9");
    expect(text).toContain("중형");
    const listRow = [...host.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("FC-9"));
    expect(listRow?.querySelector("button")).toBeNull();
  });

  it("INV-W18 (S18b, 실패경로): 직원 화면에는 「라벨 부착 확인까지 한 번에」 칸이 없다", () => {
    render("staff");
    expect(toggle()).toBeNull();
  });

  it("INV-W18 (S18f): 대표가 칸을 켜고 입고하면 alsoLabel 을 같이 보내고, 부착 확인까지 됐으면 대기 라벨 줄을 비운다", async () => {
    render("owner");
    act(() => toggle()!.click());
    api.postInbound.mockResolvedValueOnce({ kind: "ok", body: { result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: true } });
    await inbound();
    expect(api.postInbound).toHaveBeenCalledWith({ kind: "inbound", barcode: "123456789012", code: CODE, alsoLabel: true });
    expect(host.textContent).toContain("라벨 부착 확인까지 했어요");
    expect(host.textContent).toContain("붙이기를 기다리는 라벨 없음");
  });

  it("INV-W18: 칸을 끈 채면 alsoLabel 을 보내지 않고 지금처럼 부착 대기 라벨이 생긴다", async () => {
    render("owner");
    api.postInbound.mockResolvedValueOnce({ kind: "ok", body: { result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null } });
    await inbound();
    expect(api.postInbound).toHaveBeenCalledWith({ kind: "inbound", barcode: "123456789012", code: CODE });
    expect(host.textContent).toContain("붙이기를 기다리는 라벨 1장");
  });

  it("INV-W18 (실패경로): 칸을 켰어도 부착 확인이 안 됐으면(labeled 거짓) 부착 대기 라벨이 남는다", async () => {
    render("owner");
    act(() => toggle()!.click());
    api.postInbound.mockResolvedValueOnce({ kind: "ok", body: { result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: false, labelFailed: true } });
    await inbound();
    expect(host.textContent).toContain("붙이기를 기다리는 라벨 1장");
    expect(host.textContent).not.toContain("라벨 부착 확인까지 했어요");
    expect(host.textContent).toContain("부착 확인은 하지 못했어요");
  });
});
