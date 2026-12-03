import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { navCountText } from "../model/admin-menu";

// 운영자 왼쪽 메뉴의 처리 대기 건수 (시안 admin/creators.html 의 「크리에이터 확인 3」).
vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { AdminNav } from "./admin-nav";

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

const link = (href: string) => host.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;

describe("navCountText — 메뉴에 띄울 숫자", () => {
  it("1~99 는 그 숫자, 100 이상은 99+", () => {
    expect(navCountText(1)).toBe("1");
    expect(navCountText(99)).toBe("99");
    expect(navCountText(100)).toBe("99+");
  });
  it("0·음수·소수·없음은 띄우지 않는다", () => {
    for (const n of [0, -1, 1.5, Number.NaN, undefined]) expect(navCountText(n)).toBeNull();
  });
});

describe("AdminNav — 처리 대기 건수", () => {
  it("넘긴 주소의 메뉴에만 숫자가 붙고, 화면 읽기에는 「확인 대기 N건」으로 읽힌다", () => {
    act(() => root.render(<AdminNav counts={{ "/admin/creators": 3 }} />));
    const a = link("/admin/creators");
    expect(a.querySelector('[aria-hidden="true"]')?.textContent).toBe("3");
    expect(a.querySelector(".sr-only")?.textContent).toBe("확인 대기 3건");
    expect(a.firstChild?.textContent).toBe("크리에이터 확인");
    expect(link("/admin/members").children.length).toBe(0);
  });
  it("0건이면 숫자를 띄우지 않는다", () => {
    act(() => root.render(<AdminNav counts={{ "/admin/creators": 0 }} />));
    expect(link("/admin/creators").textContent).toBe("크리에이터 확인");
  });
  it("건수를 안 넘기면(못 읽음) 메뉴만 그린다", () => {
    act(() => root.render(<AdminNav />));
    expect(link("/admin/creators").textContent).toBe("크리에이터 확인");
  });
});
