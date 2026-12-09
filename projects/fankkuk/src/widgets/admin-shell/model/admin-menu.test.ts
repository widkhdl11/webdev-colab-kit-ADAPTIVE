import { describe, expect, it } from "vitest";
import { ADMIN_MENU, adminPlaceOf } from "./admin-menu";

// 관리자 왼쪽 메뉴 — 주문 목록·상세로 가는 길 (admin-console INV-K22·K23, 화면 명세 admin-orders 「같이 바꾸는 곳」).

describe("왼쪽 메뉴 「주문」", () => {
  it("INV-K22: 「작업」 묶음의 대시보드 바로 아래에 「주문」(/admin/orders)이 있다", () => {
    const work = ADMIN_MENU.find((g) => g.name === "작업")!;
    expect(work.items.slice(0, 2)).toEqual([
      { href: "/admin", label: "대시보드" },
      { href: "/admin/orders", label: "주문" },
    ]);
  });

  it("INV-K23: 주문 상세 주소에서도 「주문」이 켜진다 — 대시보드가 아니다", () => {
    expect(adminPlaceOf("/admin/orders")?.item.label).toBe("주문");
    expect(adminPlaceOf("/admin/orders/FC-ABC123")?.item.label).toBe("주문");
    expect(adminPlaceOf("/admin")?.item.label).toBe("대시보드");
  });
});
