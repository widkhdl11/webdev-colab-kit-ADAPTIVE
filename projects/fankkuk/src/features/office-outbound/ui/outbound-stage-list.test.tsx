import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StagePage, StageRow } from "@/entities/parcel/model/stage-list";

// 출고 화면의 단계별 목록·대표의 스캔 없이 출고 확정 (office-workflow INV-W18). 서버로 가는 호출만 가짜로 둔다.
const api = vi.hoisted(() => ({ postOutbound: vi.fn() }));
const office = vi.hoisted(() => ({ postOffice: vi.fn() }));
vi.mock("../api/post-outbound-client", () => api);
vi.mock("@/entities/parcel/api/post-office-client", () => office);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { OutboundWorkbench } from "./outbound-workbench";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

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

const QR = "Q-123456";

function row(over: Partial<StageRow>): StageRow {
  return {
    qr: QR,
    kind: "gift",
    orderNo: "FC-7K3M9",
    sender: "별빛",
    receiver: "하루",
    tier: "small",
    item: "앨범",
    state: "label_printed",
    nextStep: "confirm_shipment",
    enteredAt: "2026-12-09T01:00:00Z",
    ...over,
  };
}

const READY: StagePage = { rows: [row({}), row({ qr: "Q-222222", orderNo: "FC-2", state: "inspected", nextStep: "print_label" })], total: 2 };
const WAITING: StagePage = { rows: [row({ qr: "Q-333333", orderNo: "FC-3", state: "inspected", nextStep: "wait_approval" })], total: 1 };

const LOOKUP = {
  kind: "ok",
  body: {
    parcel: {
      qr: QR,
      kind: "gift",
      orderNo: "FC-7K3M9",
      senderNickname: "별빛",
      receiverName: "하루",
      tier: "small",
      state: "label_printed",
      nextStep: "confirm_shipment",
      envelopeNo: "E-000123",
      outboundWaybillNo: "640123457788",
      returnWaybillNo: null,
      openTarget: false,
    },
  },
};
const BRIEF = { kind: "ok", body: { brief: { qr: QR, kind: "gift", orderNo: "FC-7K3M9", receiver: "하루", item: "앨범" } } };

function render(access: "staff" | "owner", waiting: StagePage | null = WAITING) {
  act(() => root.render(<OutboundWorkbench access={access} operatorNickname="담당" ready={READY} waiting={waiting} />));
}

function buttons(text: string) {
  return [...host.querySelectorAll("button")].filter((b) => b.textContent === text && !b.closest("dialog"));
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("출고 화면 단계별 목록 (office-workflow INV-W18)", () => {
  it("INV-W18: 나갈 수 있는 상자는 전체 건수와 함께, 지금 못 나가는 상자는 아래에 이유와 함께 보인다", () => {
    render("staff");
    const text = host.textContent ?? "";
    expect(text).toContain("나갈 수 있는 상자");
    expect(text).toContain("2건");
    expect(text).toContain("지금 못 나가는 상자");
    expect(text).toContain("크리에이터 승인을 기다려요");
    const headings = [...host.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings.indexOf("나갈 수 있는 상자")).toBeLessThan(headings.indexOf("지금 못 나가는 상자"));
  });

  it("INV-W18: 지금 못 나가는 상자가 0건이면 그 묶음을 그리지 않는다", () => {
    render("staff", { rows: [], total: 0 });
    expect([...host.querySelectorAll("h2")].map((h) => h.textContent)).not.toContain("지금 못 나가는 상자");
    // 위 건수 줄에는 0건으로 보인다(일 설계 e)
    expect(host.textContent).toContain("지금 못 나가는 상자 0건");
  });

  it("INV-W18 (S18b, 실패경로): 직원 화면에는 줄 버튼이 없다", () => {
    render("staff");
    expect(buttons("출고 확정")).toHaveLength(0);
    expect(buttons("출고")).toHaveLength(0);
  });

  it("INV-W18: 대표 화면의 줄 버튼 — 송장 출력한 상자는 「출고 확정」, 출고 조건 충족 상자는 「출고」, 못 나가는 상자에는 없다", () => {
    render("owner");
    expect(buttons("출고 확정")).toHaveLength(1);
    expect(buttons("출고")).toHaveLength(1);
    const waitingRow = [...host.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("FC-3"));
    expect(waitingRow?.querySelector("button")).toBeNull();
  });

  it("INV-W18 (S18d): 「출고 확정」 → 상자를 열고 확인창 — 운송장 번호를 넣어야 확정이 눌리고, 넣은 번호로 스캔 없이 출고 확정을 보낸다", async () => {
    render("owner");
    api.postOutbound.mockResolvedValueOnce(LOOKUP);
    office.postOffice.mockResolvedValueOnce(BRIEF);
    await act(async () => buttons("출고 확정")[0].click());
    await flush();
    const dialog = host.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("출고하면 되돌릴 수 없어요");
    expect(dialog.textContent).toContain("하루");
    expect(dialog.textContent).toContain("앨범");
    const submit = dialog.querySelector<HTMLButtonElement>("button[type=submit]")!;
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    // 번호 없이 누르면 보내지 않는다
    await act(async () => submit.click());
    expect(api.postOutbound).toHaveBeenCalledTimes(1);

    type(dialog.querySelector<HTMLInputElement>("#advance-waybill")!, "6401 2345 7788");
    expect(submit.getAttribute("aria-disabled")).toBe("false");
    api.postOutbound.mockResolvedValueOnce({ kind: "ok", body: { ok: true } });
    api.postOutbound.mockResolvedValueOnce(LOOKUP);
    await act(async () => submit.click());
    await flush();
    expect(api.postOutbound).toHaveBeenCalledWith({ kind: "ship_without_scan", qr: QR, waybill: "6401 2345 7788" });
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(host.textContent).toContain("출고됐어요");
    expect(host.textContent).toContain("E-000123");
  });

  it("INV-W18 (실패경로): 번호가 이 상자 것이 아니면 확인창에 오류 한 줄 — 창은 열린 채, 출고됐다고 하지 않는다", async () => {
    render("owner");
    api.postOutbound.mockResolvedValueOnce(LOOKUP);
    office.postOffice.mockResolvedValueOnce(BRIEF);
    await act(async () => buttons("출고 확정")[0].click());
    await flush();
    const dialog = host.querySelector("dialog")!;
    type(dialog.querySelector<HTMLInputElement>("#advance-waybill")!, "111122223333");
    api.postOutbound.mockResolvedValueOnce({ kind: "failed", status: 400, message: "이 상자의 라벨·송장이 아니에요.", reason: "wrong_code" });
    await act(async () => dialog.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
    await flush();
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("이 상자의 라벨·송장이 아니에요.");
    expect(host.textContent).not.toContain("출고됐어요");
  });

  it("INV-W18: 확정 대기 카드에도 대표에게만 「출고 확정」 버튼이 있다", async () => {
    render("owner");
    api.postOutbound.mockResolvedValueOnce(LOOKUP);
    await act(async () => buttons("출고")[0].click());
    await flush();
    const onCard = () => buttons("출고 확정").filter((b) => !b.closest("table"));
    expect(onCard()).toHaveLength(1);
    act(() => root.render(<OutboundWorkbench access="staff" operatorNickname="담당" ready={READY} waiting={WAITING} />));
    expect(onCard()).toHaveLength(0);
  });
});
