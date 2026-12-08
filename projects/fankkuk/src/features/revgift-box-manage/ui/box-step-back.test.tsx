import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 큰 상자 보내기 → 상자 선택 「이전 단계」 (revgift-box INV-GB8b ②). 서버로 가는 요청은 가짜로 둔다 — 시험 대상은 확인 창과 보내는 값이다.
const sendBackToTiers = vi.fn();
const refresh = vi.fn();
const push = vi.fn();
vi.mock("../api/box-requests", () => ({ sendBackToTiers: (...a: unknown[]) => sendBackToTiers(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

import { BoxStepBack } from "./box-step-back";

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

const BOX = "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10";
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  for (const f of [sendBackToTiers, refresh, push]) f.mockReset();
  act(() => root.render(<BoxStepBack boxId={BOX} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);

describe("큰 상자 보내기의 「이전 단계」", () => {
  it("INV-GB8b S8j: 「이전 단계」는 확인 창부터 — 보류 안내를 보이고, 「상자 선택으로」를 눌러야 보낸 뒤 같은 주소를 다시 읽는다", async () => {
    act(() => button("이전 단계")!.click());
    expect(sendBackToTiers).not.toHaveBeenCalled();
    expect(host.textContent).toContain("돌아가 있는 동안 팬꾹에 도착한 큰 상자는 바로 받지 못하고 보류됩니다.");
    sendBackToTiers.mockResolvedValue({ kind: "ok", data: null });
    await act(async () => button("상자 선택으로")!.click());
    expect(sendBackToTiers).toHaveBeenCalledWith(BOX);
    expect(refresh).toHaveBeenCalled();
  });

  it("INV-GB8b S8k (실패경로): 큰 상자가 들어와 거부되면 서버 문구를 남기고 다시 읽지 않는다(다시 읽으면 버튼과 문구가 같이 사라진다), 서버에 닿지 못하면 다시 시도 문구", async () => {
    sendBackToTiers.mockResolvedValue({ kind: "refused", message: "큰 상자가 팬꾹에 들어온 뒤에는 이전 단계로 돌아갈 수 없습니다." });
    act(() => button("이전 단계")!.click());
    await act(async () => button("상자 선택으로")!.click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("큰 상자가 팬꾹에 들어온 뒤에는 이전 단계로 돌아갈 수 없습니다.");
    expect(refresh).not.toHaveBeenCalled();
    sendBackToTiers.mockResolvedValue({ kind: "failed" });
    act(() => button("이전 단계")!.click());
    await act(async () => button("상자 선택으로")!.click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("이전 단계로 돌아가지 못했습니다. 잠시 후 다시 시도해 주세요.");
    expect(refresh).not.toHaveBeenCalled();
  });
});
