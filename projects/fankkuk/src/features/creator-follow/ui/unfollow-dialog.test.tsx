import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useUnfollowConfirm } from "./unfollow-dialog";

// 팔로우 취소 창의 덮개 누름 — 창 안에서 누르기 시작해(글자 고르기) 덮개 위에서 떼면 닫지 않는다(2026-12-06, 공용 backdrop-press).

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
let ask: (name: string, onConfirm: () => void) => void = () => {};
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function Page() {
  const c = useUnfollowConfirm();
  ask = c.ask;
  return c.dialog;
}

const press = (down: Element, up: Element) =>
  act(() => {
    const Pointer = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
    down.dispatchEvent(new Pointer("pointerdown", { bubbles: true }));
    up.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

describe("팔로우 취소 창 — 덮개 누름", () => {
  it("덮개에서 누르고 떼면 닫히고, 팔로우 취소는 부르지 않는다", () => {
    act(() => root.render(<Page />));
    let confirmed = 0;
    act(() => ask("하루", () => (confirmed += 1)));
    const dialog = document.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    press(dialog, dialog);
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(confirmed).toBe(0);
  });

  it("(실패경로) 창 안에서 누르기 시작해 덮개 위에서 떼면 닫지 않는다", () => {
    act(() => root.render(<Page />));
    act(() => ask("하루", () => {}));
    const dialog = document.querySelector("dialog")!;
    press(dialog.querySelector("h2")!, dialog);
    expect(dialog.hasAttribute("open")).toBe(true);
  });
});
