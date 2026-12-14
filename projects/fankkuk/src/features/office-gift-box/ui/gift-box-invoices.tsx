"use client";

import { Fragment, useState } from "react";
import { REGION_NAME, TIER_NAME } from "@/entities/revgift-box/model/box-tiers";
import { formatDateTime } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { INVOICE_CANCELLABLE, INVOICE_VIEW_STATUS_NAME, type GiftBoxInvoice, type InvoiceViewStatus } from "../model/gift-box-invoices";
import { CancelInvoiceButton, PausedInvoiceTools } from "./invoice-actions";

// 선물함 결제 요청 현황 표 (revgift-box INV-GB28, docs/ux/pages/admin-gift-box-invoices.md).
// 목록은 DB 가 정한 발행 최근 순. 줄의 「내역」을 누르면 그 줄 아래에 팬 줄 · 큰 상자 · 합계가 펼쳐진다(한 번에 하나).
// 값은 모두 명세서에 저장된 값이다 — 요금표로 다시 계산하지 않는다(배송비 칸에서 착불 큰 상자를 빼 보이는 것만 한다).
// 대표에게만(canManage) 펼친 내역 아래 결제 요청 취소, 멈춘 선물함의 취소 줄에 착불 고치기·다시 보내기가 붙는다(INV-GB29).

const STATUS_TAG: Record<InvoiceViewStatus, string> = {
  requested: a.tagBrand ?? "",
  confirming: a.tagInfo ?? "",
  paid: "",
  overdue: a.tagDanger ?? "",
  cancelled: a.tagInk ?? "",
  voided: a.tagInk ?? "",
};

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const COLS = 8;

export function GiftBoxInvoices({ rows, canManage = false }: { rows: GiftBoxInvoice[]; canManage?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (rows.length === 0) {
    return (
      <section className={a.card}>
        <p className={a.sub}>아직 나간 결제 요청이 없어요.</p>
      </section>
    );
  }
  return (
    <div className={a.tblWrap}>
      <table className={a.tbl} style={{ minWidth: 960 }}>
        <caption className="sr-only">선물함 결제 요청 목록</caption>
        <thead>
          <tr>
            <th scope="col">발행</th>
            <th scope="col">선물함</th>
            <th scope="col">크리에이터</th>
            <th scope="col" className={a.num}>
              팬
            </th>
            <th scope="col" className={a.num}>
              결제 금액
            </th>
            <th scope="col">결제 기한</th>
            <th scope="col">상태</th>
            <th scope="col">
              <span className="sr-only">내역</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const open = openId === r.id;
            const detailId = `gbi-${r.id}`;
            return (
              <Fragment key={r.id}>
                <tr>
                  <td className={`${a.mono} ${a.nowrap}`}>{formatDateTime(r.createdAt)}</td>
                  <td>{r.boxName}</td>
                  <td>{r.creatorName}</td>
                  <td className={a.num}>{r.fanCount}</td>
                  <td className={a.num}>{won(r.amountKrw)}</td>
                  <td className={`${a.mono} ${a.nowrap}`}>{formatDateTime(r.dueAt)}</td>
                  <td className={a.nowrap}>
                    <span className={`${a.tag} ${STATUS_TAG[r.status]}`}>{INVOICE_VIEW_STATUS_NAME[r.status]}</span>
                  </td>
                  <td className={a.nowrap}>
                    <button
                      type="button"
                      className={`${a.btn} ${a.btnLine}`}
                      aria-expanded={open}
                      aria-controls={detailId}
                      onClick={() => setOpenId(open ? null : r.id)}
                    >
                      {open ? "접기" : "내역"}
                    </button>
                  </td>
                </tr>
                {open ? (
                  <tr id={detailId}>
                    <td colSpan={COLS}>
                      <InvoiceDetail invoice={r} canManage={canManage} />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InvoiceDetail({ invoice: r, canManage }: { invoice: GiftBoxInvoice; canManage: boolean }) {
  return (
    <div className={a.stack}>
      <table className={a.tbl}>
        <caption className="sr-only">{r.boxName} 팬별 금액</caption>
        <thead>
          <tr>
            <th scope="col">팬</th>
            <th scope="col">실측 구간</th>
            <th scope="col" className={a.num}>
              택배비
            </th>
            <th scope="col" className={a.num}>
              할증
            </th>
            <th scope="col" className={a.num}>
              서비스료
            </th>
            <th scope="col" className={a.num}>
              합
            </th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l) => (
            <tr key={l.lineNo}>
              <td>{l.nickname}</td>
              <td className={a.nowrap}>{TIER_NAME[l.tier]}</td>
              <td className={a.num}>{won(l.shippingFeeKrw)}</td>
              <td className={a.num}>{l.surchargeRegion === "none" ? "—" : `${REGION_NAME[l.surchargeRegion]} ${won(l.surchargeKrw)}`}</td>
              <td className={a.num}>
                {won(l.serviceFeeKrw)}
                {l.earlyRate ? " (초기)" : ""}
              </td>
              <td className={a.num}>{won(l.amountKrw)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className={a.tbl}>
        <caption className="sr-only">{r.boxName} 큰 상자</caption>
        <thead>
          <tr>
            <th scope="col">큰 상자 받은 때</th>
            <th scope="col">원 송장번호</th>
            <th scope="col" className={a.num}>
              착불 금액
            </th>
          </tr>
        </thead>
        <tbody>
          {r.cartons.length === 0 ? (
            <tr>
              <td colSpan={3} className={a.sub}>
                받은 큰 상자가 없어요.
              </td>
            </tr>
          ) : (
            r.cartons.map((c, i) => (
              <tr key={`${c.receivedAt}-${i}`}>
                <td className={`${a.mono} ${a.nowrap}`}>{formatDateTime(c.receivedAt)}</td>
                <td className={`${a.mono} ${a.nowrap}`}>{c.waybillNo ?? "—"}</td>
                <td className={a.num}>{won(c.codFeeKrw)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <dl className={a.kv}>
        {/* 명세서의 배송비 칸 = 택배비·할증 합 + 착불 큰 상자(INV-GB13) — 둘로 나눠 보인다 */}
        <dt>택배비·할증</dt>
        <dd>{won(r.shippingFeeKrw - r.cartonCodKrw)}</dd>
        <dt>착불 큰 상자</dt>
        <dd>{won(r.cartonCodKrw)}</dd>
        <dt>서비스료</dt>
        <dd>{won(r.serviceFeeKrw)}</dd>
        <dt>결제 금액</dt>
        <dd>{won(r.amountKrw)}</dd>
        {r.status === "voided" ? (
          <>
            <dt>취소한 때</dt>
            <dd className={a.mono}>{r.cancelledAt ? formatDateTime(r.cancelledAt) : "—"}</dd>
            <dt>취소 사유</dt>
            <dd>{r.cancelReason ?? "—"}</dd>
          </>
        ) : null}
      </dl>
      {canManage && INVOICE_CANCELLABLE.includes(r.status) ? <CancelInvoiceButton invoiceId={r.id} boxName={r.boxName} amountKrw={r.amountKrw} /> : null}
      {canManage && r.status === "voided" && r.paused ? <PausedInvoiceTools boxId={r.boxId} cartons={r.currentCartons} /> : null}
    </div>
  );
}
