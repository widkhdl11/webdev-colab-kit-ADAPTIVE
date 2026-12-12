import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SortSelect } from "./sort-select";

// 순서 고르기 — 마우스로 고르면 바로 보내고, 키보드로 값을 넘기는 중에는 보내지 않는다(WCAG 3.2.2, 2026-12-12 ui-reviewer)
let host: HTMLDivElement;
let root: Root;
let submit: ReturnType<typeof vi.fn>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  submit = vi.fn();
  HTMLFormElement.prototype.requestSubmit = submit as unknown as HTMLFormElement["requestSubmit"];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => {
    root.render(
      <form>
        <SortSelect value="gifts" />
      </form>,
    );
  });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const sel = () => host.querySelector("select") as HTMLSelectElement;
const change = (v: string) => {
  const el = sel();
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  setter?.call(el, v);
  el.dispatchEvent(new Event("change", { bubbles: true }));
};

describe("SortSelect", () => {
  it("마우스·터치로 고르면 바로 양식을 보낸다", () => {
    act(() => {
      sel().dispatchEvent(new Event("pointerdown", { bubbles: true }));
      change("name");
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("방향키로 값을 넘기는 중에는 보내지 않고, Enter 를 누르면 보낸다", () => {
    act(() => {
      sel().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
      change("name");
    });
    expect(submit).not.toHaveBeenCalled();
    act(() => {
      sel().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("키보드로 넘긴 뒤 다시 마우스로 고르면 바로 보낸다", () => {
    act(() => {
      sel().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
      sel().dispatchEvent(new Event("pointerdown", { bubbles: true }));
      change("gifts");
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
