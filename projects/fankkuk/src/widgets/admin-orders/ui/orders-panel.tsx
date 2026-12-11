"use client";

import Link from "next/link";
import { useState } from "react";
import { adminOrderHref, inOrderView, type AdminOrderRow, type OrderDelivery, type OrderView } from "@/entities/order/model/admin-order";
import a from "@/shared/ui/admin.module.css";
import { approvalCell, formatStamp, type ApprovalTone } from "@/entities/payment/model/approval-cell";
import { ORDER_TABS, stageLabelOf } from "../model/order-labels";

// 운영자 주문 목록 (admin-console INV-K22, 화면 명세 admin-orders). 주문 한 건이 한 줄이고, 주문번호를 누르면 상세로 간다.
// 탭은 주소(?view=)로 걸어 대시보드 칸이 그 주소로 보낸다. 검색은 화면 안에서만 — 주문번호·보낸 팬·크리에이터 이름.
// 읽기 실패는 빈 결과와 다른 문구로 보인다(0건으로 읽히지 않게).
// 출고된 주문의 진행 단계는 배송 칸이 있으면 배송 중·배송 완료로 보인다(delivery-status INV-DS15). 배송 칸을 못 읽었으면 「출고」.

const APPROVAL_TAG: Record<ApprovalTone, string> = { brand: `${a.tag} ${a.tagBrand}`, warn: `${a.tag} ${a.tagWarn}`, ink: `${a.tag} ${a.tagInk}`, plain: a.tag };

function SearchIcon() {
  return (
    <svg data-icon="line" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle data-duo="" cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

type Props = {
  /** null = 읽기 실패 */
  rows: readonly AdminOrderRow[] | null;
  view: OrderView;
  /** ?member= 로 들어왔을 때 — 그 회원의 닉네임(없으면 ID 만 안다) */
  member: { id: string; name: string | null } | null;
  /** 주문번호 → 배송 칸(출고된 주문만). 못 읽었으면 비어 있다 */
  deliveries?: ReadonlyMap<string, OrderDelivery>;
};

function viewHref(view: OrderView, memberId: string | null): string {
  const q = new URLSearchParams();
  if (view !== "all") q.set("view", view);
  if (memberId) q.set("member", memberId);
  const s = q.toString();
  return s ? `/admin/orders?${s}` : "/admin/orders";
}

export function OrdersPanel({ rows, view, member, deliveries }: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (rows ?? []).filter(
    (r) =>
      inOrderView(r, view) &&
      (q === "" || r.orderNo.toLowerCase().includes(q) || r.fanNickname.toLowerCase().includes(q) || r.creatorName.toLowerCase().includes(q)),
  );
  const count = (v: OrderView) => (rows ?? []).filter((r) => inOrderView(r, v)).length;

  return (
    <>
      <div className={a.pageHead}>
        <div>
          <h1 id="orders-title" tabIndex={-1}>
            {member ? `${member.name ?? "회원"}님의 주문` : "주문"}
          </h1>
        </div>
        {member && (
          <Link className={a.link} href={viewHref(view, null)}>
            전체 주문 보기
          </Link>
        )}
      </div>

      <div className={a.stack}>
        <div className={a.toolbar}>
          <nav className={a.tabs} aria-label="주문 거르기">
            {ORDER_TABS.map((t) => (
              <Link key={t.key} className={a.tab} href={viewHref(t.key, member?.id ?? null)} aria-current={view === t.key ? "page" : undefined}>
                {t.label} {rows && <span className={a.tabN}>{count(t.key)}</span>}
              </Link>
            ))}
          </nav>
          <div className={a.search}>
            <label className="sr-only" htmlFor="order-search">
              주문번호·닉네임·크리에이터 검색
            </label>
            <SearchIcon />
            <input id="order-search" type="search" placeholder="주문번호 · 닉네임 · 크리에이터" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        <p className="sr-only" role="status">
          {rows === null ? "주문 목록을 불러오지 못했습니다." : `${shown.length}건`}
        </p>
        <div className={a.tblWrap}>
          <table className={a.tbl} style={{ minWidth: 760 }}>
            <caption className="sr-only">주문 목록</caption>
            <thead>
              <tr>
                <th scope="col">주문번호</th>
                <th scope="col">보낸 팬</th>
                <th scope="col">크리에이터</th>
                <th scope="col">결제 시각</th>
                <th scope="col" className={a.num}>
                  상자
                </th>
                <th scope="col">크리에이터 승인</th>
                <th scope="col">진행 단계</th>
              </tr>
            </thead>
            <tbody>
              {rows === null ? (
                <tr>
                  <td colSpan={7} className={a.empty}>
                    <span className={a.errorLine}>주문 목록을 불러오지 못했습니다. 새로고침해 주세요.</span>
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={7} className={a.empty}>
                    조건에 맞는 주문이 없어요.
                  </td>
                </tr>
              ) : (
                shown.map((r) => {
                  const approval = approvalCell(r.approval);
                  return (
                    <tr key={r.orderNo}>
                      <td className={`${a.mono} ${a.nowrap}`}>
                        <Link className={a.link} href={adminOrderHref(r.orderNo)}>
                          <strong>{r.orderNo}</strong>
                        </Link>
                      </td>
                      <td style={{ overflowWrap: "anywhere" }}>{r.fanNickname}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{r.creatorName}</td>
                      <td className={`${a.mono} ${a.nowrap}`}>{formatStamp(r.paidAt)}</td>
                      <td className={`${a.num} ${a.mono}`}>{r.boxCount}</td>
                      <td className={a.nowrap}>
                        {approval && (
                          <>
                            <span className={APPROVAL_TAG[approval.tone]}>{approval.label}</span>
                            {approval.detail && (
                              <span className={`${a.sub} ${a.mono}`} style={{ display: "block", marginTop: 2 }}>
                                {approval.detail}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className={a.nowrap}>{stageLabelOf(r.stage, deliveries?.get(r.orderNo) ?? null)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className={a.hint}>최근 결제 500건까지 보여요.</p>
      </div>
    </>
  );
}
