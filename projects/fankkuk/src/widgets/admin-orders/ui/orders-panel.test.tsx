import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AdminOrderRow } from "@/entities/order/model/admin-order";
import { OrdersPanel } from "./orders-panel";

// 운영자 주문 목록 (admin-console INV-K22, 화면 명세 admin-orders 상태표).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const FAN = "00000000-0000-4000-a000-000000000001";
const row = (orderNo: string, over: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
  orderNo,
  fanId: FAN,
  fanNickname: "별빛",
  creatorProfileId: null,
  creatorName: "하루",
  paidAt: "2026-12-09T02:00:00Z",
  recent: true,
  boxCount: 1,
  stage: "registered",
  approval: { state: "waiting", at: null, dueAt: "2026-12-16T02:00:00Z" },
  ...over,
});

function render(node: React.ReactNode) {
  act(() => root.render(node));
}
const orderNos = () => [...host.querySelectorAll("tbody a")].map((x) => x.textContent);

describe("INV-K22: 주문 목록", () => {
  it("INV-K22: 주문번호는 상세 링크, 탭은 ?view= 주소 — 지금 탭은 aria-current", () => {
    render(<OrdersPanel rows={[row("FC-AAA01")]} view="waiting" member={null} />);
    expect(host.querySelector('tbody a[href="/admin/orders/FC-AAA01"]')).not.toBeNull();
    const tabs = [...host.querySelectorAll("nav a")];
    expect(tabs.map((t) => t.getAttribute("href"))).toEqual(["/admin/orders", "/admin/orders?view=recent", "/admin/orders?view=waiting", "/admin/orders?view=open"]);
    expect(tabs.find((t) => t.getAttribute("aria-current") === "page")?.textContent).toContain("승인 대기");
  });

  it("INV-K22 (S22d): 탭이 걸러 보인다 — 승인 대기 탭에는 승인 대기 주문만", () => {
    const rows = [row("FC-AAA01"), row("FC-AAA02", { approval: { state: "approved", at: "2026-12-09T05:00:00Z", dueAt: null }, recent: false })];
    render(<OrdersPanel rows={rows} view="waiting" member={null} />);
    expect(orderNos()).toEqual(["FC-AAA01"]);
    render(<OrdersPanel rows={rows} view="all" member={null} />);
    expect(orderNos()).toEqual(["FC-AAA01", "FC-AAA02"]);
  });

  it("INV-K22 (실패경로): 빈 결과와 읽기 실패는 다른 문구 — 실패는 0건으로 보이지 않는다", () => {
    render(<OrdersPanel rows={[]} view="all" member={null} />);
    expect(host.textContent).toContain("조건에 맞는 주문이 없어요.");
    render(<OrdersPanel rows={null} view="all" member={null} />);
    expect(host.textContent).toContain("주문 목록을 불러오지 못했습니다. 새로고침해 주세요.");
    expect(host.textContent).not.toContain("조건에 맞는 주문이 없어요.");
    expect(host.querySelector('[role="status"]')?.textContent).not.toContain("0건");
  });

  it("INV-K22 (S22f): 회원으로 들어오면 「○○님의 주문」과 「전체 주문 보기」, 탭 주소에 회원이 남는다", () => {
    render(<OrdersPanel rows={[row("FC-AAA01")]} view="all" member={{ id: FAN, name: "별빛" }} />);
    expect(host.querySelector("h1")?.textContent).toBe("별빛님의 주문");
    expect(host.querySelector('a[href="/admin/orders"]')?.textContent).toBe("전체 주문 보기");
    expect([...host.querySelectorAll("nav a")].map((x) => x.getAttribute("href"))).toContain(`/admin/orders?view=waiting&member=${FAN}`);
  });
});

describe("INV-DS15: 출고된 주문의 진행 단계", () => {
  it("INV-DS15 (S15): 배송 칸이 있으면 배송 중·배송 완료, 못 읽었으면 출고 — 출고 전 주문은 배송 칸과 무관하다", () => {
    const rows = [row("FC-AAA01", { stage: "shipped" }), row("FC-AAA02", { stage: "shipped" }), row("FC-AAA03", { stage: "shipped" }), row("FC-AAA04", { stage: "inspected" })];
    const deliveries = new Map([
      ["FC-AAA01", "in_transit" as const],
      ["FC-AAA02", "delivered" as const],
      ["FC-AAA04", "delivered" as const],
    ]);
    render(<OrdersPanel rows={rows} view="all" member={null} deliveries={deliveries} />);
    const stages = [...host.querySelectorAll("tbody tr")].map((tr) => tr.lastElementChild?.textContent);
    expect(stages).toEqual(["배송 중", "배송 완료", "출고", "검수 완료"]);
    render(<OrdersPanel rows={rows} view="all" member={null} />);
    expect([...host.querySelectorAll("tbody tr")].map((tr) => tr.lastElementChild?.textContent)).toEqual(["출고", "출고", "출고", "검수 완료"]);
  });
});
