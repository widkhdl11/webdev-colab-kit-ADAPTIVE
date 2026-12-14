// 관리자 왼쪽 메뉴 (design-rules 8절, 시안 admin/*.html 의 side-nav). 작업 · 돈 · 고객 · 관리 네 묶음.
// 아직 만들지 않은 화면도 메뉴에는 둔다 — 그 주소는 지금 404 다.

export type AdminMenuItem = { href: string; label: string };
export type AdminMenuGroup = { name: string; items: readonly AdminMenuItem[] };

export const ADMIN_MENU: readonly AdminMenuGroup[] = [
  {
    name: "작업",
    items: [
      { href: "/admin", label: "대시보드" },
      // admin-console INV-K22·K23: 주문 목록·상세 — 대시보드 「새 주문」「승인 대기」 칸에서 넘어오는 화면이라 그 바로 아래
      { href: "/admin/orders", label: "주문" },
      { href: "/admin/work/inbound", label: "입고" },
      { href: "/admin/work/inspect", label: "검수" },
      { href: "/admin/work/outbound", label: "출고" },
      { href: "/admin/work/gift-boxes", label: "선물함 입고·실측" },
      { href: "/admin/work/gift-box-outbound", label: "선물함 출고·반송" },
      { href: "/admin/parcels", label: "들어온 상자" },
      { href: "/admin/unmatched", label: "보류 상자" },
      { href: "/admin/automation", label: "자동 처리 현황" },
      { href: "/admin/revgifts", label: "팬에게 보내기" },
    ],
  },
  {
    name: "돈",
    items: [
      { href: "/admin/payments", label: "결제·환불" },
      // revgift-box INV-GB28: 선물함 명세서(결제 요청) 현황 — 읽기만
      { href: "/admin/gift-box-invoices", label: "선물함 결제 요청" },
      { href: "/admin/pricing", label: "요금표" },
    ],
  },
  {
    name: "고객",
    items: [
      { href: "/admin/inquiries", label: "1:1 문의" },
      { href: "/admin/notices", label: "공지" },
      { href: "/admin/creators", label: "크리에이터 확인" },
      // member-admin INV-MA1: 회원 목록·상세 — 운영자만 읽는다
      { href: "/admin/members", label: "회원" },
    ],
  },
  {
    name: "관리",
    items: [
      // banners INV-Y1: 운영자만 올리고 고치고 내린다
      { href: "/admin/banners", label: "광고 배너" },
      { href: "/admin/prohibited", label: "보낼 수 없는 물품" },
      // admin-console INV-K19: 대표만 바꾸고, 바꾼 기록이 남는다
      { href: "/admin/office-address", label: "팬꾹 주소" },
      // address-protection INV-P7(D12): 거부된 시도·대표·직원 구분은 운영자만 보는 내부 기록
      { href: "/admin/access-log", label: "주소 열람 기록" },
      // metrics INV-Q1: 집계는 운영자 틀 안에서만
      { href: "/admin/metrics", label: "측정" },
    ],
  },
];

/** 지금 주소가 어느 묶음의 어느 화면인가. 하위 주소(/admin/parcels/123)는 그 화면으로 본다. */
export function adminPlaceOf(pathname: string): { group: string; item: AdminMenuItem } | null {
  for (const g of ADMIN_MENU) {
    for (const item of g.items) {
      const hit = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (hit) return { group: g.name, item };
    }
  }
  return null;
}

/** 메뉴 오른쪽 처리 대기 건수(시안 admin/*.html 의 .cnt). 주소별로 넘긴다 — 0건·못 읽음이면 띄우지 않는다. */
export type AdminNavCounts = Readonly<Partial<Record<string, number>>>;

/** 메뉴에 띄울 숫자 글자. 0 이하·정수 아님·없음은 null(숫자를 띄우지 않는다), 100 이상은 「99+」. */
export function navCountText(n: number | undefined): string | null {
  if (n === undefined || !Number.isInteger(n) || n <= 0) return null;
  return n > 99 ? "99+" : String(n);
}
