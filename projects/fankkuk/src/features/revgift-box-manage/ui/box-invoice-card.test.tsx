import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoxCard } from "@/entities/revgift-box/api/box-reads";

// 「지금 할 일」 명세서 결제 카드 (revgift-box INV-GB26). 카드는 서버가 준 넷(이름·팬 수·금액·기한)만 그리고, 「결제하기」는 그 선물함 화면의 결제 칸으로 간다.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("../api/box-requests", () => ({}));

import { BoxCards, boxPayHref } from "./box-cards";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BOX = "f1507205-2c09-4c13-aad6-fa9d3a6c8ce8";
const CARD: BoxCard = {
  kind: "invoice",
  id: "3c1d2e4a-1f7a-4c1e-9a55-8b0c2f9e4a10",
  boxId: BOX,
  boxName: "결제 시험 선물함",
  createdAt: "2026-12-14T03:00:00Z",
  dueAt: "2026-12-21T03:00:00Z",
  amountKrw: 11100,
  fanCount: 2,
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

describe("INV-GB26: 명세서 결제 카드", () => {
  it("INV-GB26 S26: 선물함 이름·도착 소식·팬 수·금액·기한과 「결제하기」 링크(그 선물함의 결제 칸)를 그린다", () => {
    act(() => root.render(<BoxCards cards={[CARD]} />));
    const text = host.textContent ?? "";
    expect(text).toContain("선물함 결제 요청");
    expect(text).toContain("「결제 시험 선물함」 선물이 팬꾹에 도착해 실측을 마쳤습니다.");
    expect(text).toContain("팬 2명 · 11,100원 · 12월 21일 오후 12시까지"); // 기한은 시각까지(2026-12-14)
    const link = host.querySelector("a");
    expect(link?.textContent).toBe("결제하기");
    expect(link?.getAttribute("href")).toBe(`/creator/revgift-boxes/${BOX}?pay=1#pay`);
    expect(boxPayHref(BOX)).toBe(`/creator/revgift-boxes/${BOX}?pay=1#pay`);
  });

  it("INV-GB26 (실패경로): 카드가 없으면 아무것도 그리지 않는다", () => {
    act(() => root.render(<BoxCards cards={[]} />));
    expect(host.querySelector("li")).toBeNull();
  });
});
