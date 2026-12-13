import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { SupportPage } from "./support-page";

// 고객센터 — 2026-12-13 1:1 문의 양식·「내 문의」를 문의 전용 화면으로 옮겼다(UX 명세 support · support-inquiry, req-fankkuk-20261213-1).
// 이 화면의 문의 띠에는 문의 화면으로 가는 버튼 하나만 남는다. 자주 묻는 질문은 그대로.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const prices = {
  small: { priceKrw: 6111, revgiftPriceKrw: 5111, returnShippingKrw: 4111 },
  medium: { priceKrw: 8222, revgiftPriceKrw: 7222, returnShippingKrw: 5222 },
  large: { priceKrw: 12333, revgiftPriceKrw: 9333, returnShippingKrw: 6333 },
} as const;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("고객센터 — 문의 띠는 버튼 하나 (support-inquiry 기준 1)", () => {
  it("양식·입력 칸·「내 문의」가 없고, 「1:1 문의하기」가 /support/inquiry 로 간다(로그인과 상관없이 같은 모양)", () => {
    act(() => root.render(<SupportPage prices={prices} />));
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelectorAll("input, select, textarea")).toHaveLength(0);
    expect(host.querySelector("#mine-title")).toBeNull();
    const band = host.querySelector("#support-inquiry-title")?.closest("section");
    const links = [...(band?.querySelectorAll("a") ?? [])];
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["1:1 문의하기", "/support/inquiry"]]);
  });

  it("자주 묻는 질문은 그대로 있다", () => {
    act(() => root.render(<SupportPage prices={prices} />));
    expect(host.querySelector("#faq-title")?.textContent).toBe("자주 묻는 질문");
    expect(host.querySelectorAll('[role="tab"]').length).toBeGreaterThan(1);
  });

  it("(실패경로) 옛 위치 #inquiry-title 로 열렸으면 문의 화면으로 바꿔치기한다 — 다른 조각·조각 없음은 그대로", () => {
    const replace = vi.fn();
    const go = (hash: string) => {
      replace.mockClear();
      window.history.replaceState(null, "", `/support${hash}`);
      act(() => root.render(<SupportPage prices={prices} navigate={replace} />));
      act(() => root.render(<></>));
      return replace.mock.calls.map((c) => c[0]);
    };
    expect(go("#inquiry-title")).toEqual(["/support/inquiry"]);
    expect(go("#mine-title")).toEqual(["/support/inquiry"]);
    expect(go("#faq-title")).toEqual([]);
    expect(go("")).toEqual([]);
  });
});
