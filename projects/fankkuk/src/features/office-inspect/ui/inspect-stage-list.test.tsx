import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StagePage, StageRow } from "@/entities/parcel/model/stage-list";

// 검수 화면의 검수 대기 목록·대표의 스캔 없이 부착 확인 (office-workflow INV-W18). 서버로 가는 호출만 가짜로 둔다.
const api = vi.hoisted(() => ({ postInspect: vi.fn() }));
const office = vi.hoisted(() => ({ postOffice: vi.fn() }));
const stage = vi.hoisted(() => ({ fetchStagePage: vi.fn() }));
vi.mock("@/entities/parcel/api/post-stage-client", () => stage);
vi.mock("../api/post-inspect-client", () => api);
vi.mock("@/entities/parcel/api/post-office-client", () => office);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { InspectWorkbench } from "./inspect-workbench";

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

function row(qr: string, state: StageRow["state"], enteredAt: string): StageRow {
  return { qr, kind: "gift", orderNo: `FC-${qr}`, sender: "별빛", receiver: "하루", tier: "small", item: "앨범", state, nextStep: "inspect", enteredAt };
}

const LIST: StagePage = {
  rows: [row("Q-000001", "received", "2026-12-08T01:00:00Z"), row("Q-000002", "labeled", "2026-12-09T01:00:00Z"), row("Q-000003", "held", "2026-12-09T02:00:00Z")],
  total: 250,
};

const BRIEF = { kind: "ok", body: { brief: { qr: "Q-000001", kind: "gift", orderNo: "FC-Q-000001", receiver: "하루", item: "앨범" } } };

function render(access: "staff" | "owner") {
  act(() => root.render(<InspectWorkbench operatorNickname="담당" access={access} list={LIST} />));
}

function buttons(text: string) {
  return [...host.querySelectorAll("button")].filter((b) => b.textContent === text && !b.closest("dialog"));
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("검수 대기 목록 (office-workflow INV-W18)", () => {
  it("INV-W18: 전체 건수와 날짜 묶음(오래된 날 위)으로 보이고, 남은 줄이 있으면 「더 보기」에 읽은 수/전체를 보인다", () => {
    render("staff");
    const text = host.textContent ?? "";
    expect(text).toContain("250건");
    const days = [...host.querySelectorAll("tbody > tr:first-child > th")].map((th) => th.textContent ?? "");
    expect(days).toHaveLength(2);
    expect(days[0]).toContain("12월 8일");
    expect(days[1]).toContain("12월 9일");
    expect(text).toContain("더 보기 (3/250건)");
  });

  it("INV-W18 (S18b, 실패경로): 직원 화면에는 줄 버튼이 없다", () => {
    render("staff");
    expect(buttons("부착 확인")).toHaveLength(0);
    expect(buttons("검수")).toHaveLength(0);
    expect(buttons("열기")).toHaveLength(0);
  });

  it("INV-W18: 대표 화면 — 입고 완료 상자는 「부착 확인」, 부착 확인 상자는 「검수」, 크리에이터 확인 대기는 「열기」", () => {
    render("owner");
    expect(buttons("부착 확인")).toHaveLength(1);
    expect(buttons("검수")).toHaveLength(1);
    expect(buttons("열기")).toHaveLength(1);
  });

  it("INV-W18 (S18f): 「부착 확인」 → 상자 요약이 든 확인창 → 「넘기기」로 스캔 없이 부착 확인을 보낸다", async () => {
    render("owner");
    office.postOffice.mockResolvedValueOnce(BRIEF);
    await act(async () => buttons("부착 확인")[0].click());
    await flush();
    const dialog = host.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(office.postOffice).toHaveBeenCalledWith("/api/admin/work/inspect", { kind: "brief", qr: "Q-000001" });
    expect(dialog.textContent).toContain("FC-Q-000001");
    expect(dialog.textContent).toContain("하루");
    api.postInspect.mockResolvedValueOnce({ kind: "ok", body: { state: "labeled" } });
    await act(async () => dialog.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
    await flush();
    expect(api.postInspect).toHaveBeenCalledWith({ kind: "label_without_scan", qr: "Q-000001" });
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("INV-W18 (실패경로): 이미 넘어간 상자면 확인창에 오류 한 줄 — 창은 열린 채", async () => {
    render("owner");
    office.postOffice.mockResolvedValueOnce(BRIEF);
    await act(async () => buttons("부착 확인")[0].click());
    await flush();
    const dialog = host.querySelector("dialog")!;
    api.postInspect.mockResolvedValueOnce({ kind: "failed", status: 409, message: "이미 처리됐거나 지금 단계가 아니에요.", reason: "wrong_step" });
    await act(async () => dialog.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
    await flush();
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("이미 처리됐거나 지금 단계가 아니에요.");
  });

  it("INV-W18: 요약을 읽기 전에는 「넘기기」가 눌리지 않는다", async () => {
    render("owner");
    office.postOffice.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => buttons("부착 확인")[0].click());
    const submit = host.querySelector<HTMLButtonElement>("dialog button[type=submit]")!;
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    await act(async () => submit.click());
    expect(api.postInspect).not.toHaveBeenCalled();
  });

  it("INV-W18: 「검수」는 스캔한 것과 같은 상자 카드를 열고, 목록은 아래에 남는다. 「목록으로」는 카드만 닫는다", async () => {
    render("owner");
    api.postInspect.mockResolvedValueOnce({
      kind: "ok",
      body: {
        parcel: {
          qr: "Q-000002",
          kind: "gift",
          orderNo: "FC-Q-000002",
          senderNickname: "별빛",
          receiverName: "하루",
          tier: "small",
          state: "labeled",
          nextStep: "inspect",
          envelopeNo: "Q-000002",
          outboundWaybillNo: null,
          returnWaybillNo: null,
          openTarget: false,
        },
      },
    });
    await act(async () => buttons("검수")[0].click());
    await flush();
    expect(api.postInspect).toHaveBeenCalledWith({ kind: "lookup", qr: "Q-000002" });
    expect(host.textContent).toContain("FC-Q-000002");
    expect(host.querySelector("table")).not.toBeNull();
    expect(host.textContent).toContain("250건");
    expect(buttons("목록으로")).toHaveLength(1);
    await act(async () => buttons("목록으로")[0].click());
    expect(buttons("목록으로")).toHaveLength(0);
    expect(host.querySelector("table")).not.toBeNull();
  });

  it("INV-W18: 「더 보기」는 읽은 줄 수부터 다음 쪽을 읽어 아래에 붙이고, 건수를 갱신한다", async () => {
    render("staff");
    stage.fetchStagePage.mockResolvedValueOnce({ ok: true, page: { rows: [row("Q-000004", "labeled", "2026-12-10T01:00:00Z")], total: 4 } });
    const more = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("더 보기"))!;
    await act(async () => more.click());
    await flush();
    expect(stage.fetchStagePage).toHaveBeenCalledWith("inspect", 3);
    expect(host.textContent).toContain("FC-Q-000004");
    // 다 읽었으면 「더 보기」가 없다
    expect([...host.querySelectorAll("button")].some((b) => b.textContent?.startsWith("더 보기"))).toBe(false);
  });

  it("INV-W18 (실패경로): 다음 쪽을 못 읽으면 그 자리에 안내하고 읽은 줄은 그대로", async () => {
    render("staff");
    stage.fetchStagePage.mockResolvedValueOnce({ ok: false, message: "목록을 읽지 못했어요. 잠시 뒤 다시 해 주세요." });
    const more = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("더 보기"))!;
    await act(async () => more.click());
    await flush();
    expect(host.textContent).toContain("목록을 읽지 못했어요");
    expect(host.textContent).toContain("FC-Q-000003");
  });
});
