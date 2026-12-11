import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
const refresh = vi.fn();
vi.mock("../api/post-order-delivery-client", () => ({ postOrderDelivery: (...args: unknown[]) => send(...args) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, replace: () => {} }) }));

import { OrderDeliveryButton } from "./order-delivery-button";

// 대표의 배송 완료·되돌리기 버튼 (delivery-status INV-DS15). 확인 창을 한 번 거쳐야 서버를 부른다.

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
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  send.mockReset();
  refresh.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const dialog = () => host.querySelector("dialog");

describe("INV-DS15: 배송 상태 버튼", () => {
  it("INV-DS15 (S15): 배송 완료로 바꾸기 — 누르면 확인 창만 열리고, 확인해야 서버를 부르고 화면을 다시 읽는다", async () => {
    send.mockResolvedValue({ kind: "ok", body: { ok: true } });
    act(() => root.render(<OrderDeliveryButton orderNo="FC-ABC123" delivered={false} />));
    expect(dialog()?.hasAttribute("open")).toBe(false);
    act(() => button("배송 완료로 바꾸기")!.click());
    expect(send).not.toHaveBeenCalled();
    expect(dialog()?.hasAttribute("open")).toBe(true);
    expect(dialog()?.textContent).toContain("FC-ABC123 배송 완료로 바꿀까요?");
    expect(dialog()?.textContent).toContain("팬과 크리에이터 화면에 도착으로 보여요.");
    await act(async () => {
      dialog()!.querySelector("form")!.requestSubmit();
    });
    expect(send).toHaveBeenCalledWith({ orderNo: "FC-ABC123", to: "delivered" });
    expect(refresh).toHaveBeenCalled();
    expect(dialog()?.hasAttribute("open")).toBe(false);
  });

  it("INV-DS15 ⑤: 배송 완료인 주문은 되돌리기 — 확인 문구가 다르고 in_transit 으로 보낸다", async () => {
    send.mockResolvedValue({ kind: "ok", body: { ok: true } });
    act(() => root.render(<OrderDeliveryButton orderNo="FC-ABC123" delivered />));
    expect(button("배송 완료로 바꾸기")).toBeUndefined();
    act(() => button("배송 중으로 되돌리기")!.click());
    expect(dialog()?.textContent).toContain("FC-ABC123 배송 중으로 되돌릴까요?");
    expect(dialog()?.textContent).toContain("대표가 바꾼 배송 완료와 그 날짜가 지워져요.");
    await act(async () => {
      dialog()!.querySelector("form")!.requestSubmit();
    });
    expect(send).toHaveBeenCalledWith({ orderNo: "FC-ABC123", to: "in_transit" });
  });

  it("INV-DS15 (실패경로): 취소를 누르면 서버를 부르지 않는다 · 서버가 거부하면 창에 그 문구가 남는다", async () => {
    act(() => root.render(<OrderDeliveryButton orderNo="FC-ABC123" delivered={false} />));
    act(() => button("배송 완료로 바꾸기")!.click());
    act(() => button("취소")!.click());
    expect(send).not.toHaveBeenCalled();
    expect(dialog()?.hasAttribute("open")).toBe(false);

    send.mockResolvedValue({ kind: "failed", status: 409, message: "배송 상태를 바꿀 수 있는 주문이 아니에요. 새로고침해 주세요.", field: null });
    act(() => button("배송 완료로 바꾸기")!.click());
    await act(async () => {
      dialog()!.querySelector("form")!.requestSubmit();
    });
    expect(dialog()?.hasAttribute("open")).toBe(true);
    expect(dialog()?.textContent).toContain("배송 상태를 바꿀 수 있는 주문이 아니에요.");
  });
});
