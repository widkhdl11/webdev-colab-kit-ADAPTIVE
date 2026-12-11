import Link from "next/link";
import { canOperatorCancel, shownBoxDelivery, type AdminOrderApproval, type AdminOrderDelivery, type AdminOrderDetail, type AdminOrderSummary } from "@/entities/order/model/admin-order";
import { approvalCell, formatStamp, type ApprovalTone } from "@/entities/payment/model/approval-cell";
import type { PaymentRow } from "@/entities/payment/model/payment-rows";
import { CreatorCancelForm } from "@/features/admin-order-cancel/ui/creator-cancel-form";
import { OrderDeliveryButton } from "@/features/admin-order-delivery/ui/order-delivery-button";
import { ReceivedCancelForm } from "@/features/admin-order-cancel/ui/received-cancel-form";
import { canMarkManual, canRefund } from "@/features/admin-refund/model/refund-access";
import { ManualRefundButton } from "@/features/admin-refund/ui/manual-refund-button";
import { RefundButton } from "@/features/admin-refund/ui/refund-button";
import type { DeliveryStatusSource } from "@/shared/config/delivery-status";
import { ITEM_CATEGORIES, ITEM_CATEGORY_LABEL, type ItemCategory } from "@/shared/config/item-category";
import { splitPgError } from "@/shared/lib/format/pg-error-text";
import a from "@/shared/ui/admin.module.css";
import {
  ACTOR_LABEL,
  CANCEL_KIND_LABEL,
  CARRIER_LABEL,
  DELIVERY_LABEL,
  INSPECTION_LABEL,
  PAYMENT_KIND_LABEL,
  PAYMENT_STATUS_LABEL,
  PHASE_LABEL,
  REFUND_STATUS_LABEL,
  signatureLabel,
  stageLabelOf,
  TIER_LABEL,
} from "../model/order-labels";

// 운영자 주문 상세 (admin-console INV-K23, 화면 명세 admin-orders). 위에서 아래로 요약 → 승인 → 결제 → 상자 → 취소·환불.
// 주소·실명·전화번호·서명 값은 DB 가 내보내지 않아 여기에도 없다(INV-K8). 직원과 대표가 보는 값은 같고,
// 환불 버튼과 입고 뒤 취소·크리에이터 쪽 취소 양식만 대표에게 보인다 — 직원에게는 버튼 자체가 없다(INV-K7, 실행 판정은 서버·DB 가 다시 한다).
// 환불 버튼은 결제·환불 화면과 같은 버튼이고, 환불할 금액·대상은 그 화면과 같은 결제 내역 줄(refundRows)에서 온다.
// 배송 칸(delivery-status INV-DS15): 출고된 주문은 진행 단계가 배송 중·배송 완료로 보이고, 택배사 연결 전(estimate)에는 대표에게만
// 「배송 완료로 바꾸기」·「배송 중으로 되돌리기」 버튼이 있다. 배송 칸이나 설정값을 못 읽었으면(deliverySource null) 「출고」로 보이고 버튼이 없다.

const won = new Intl.NumberFormat("ko-KR");
const APPROVAL_TAG: Record<ApprovalTone, string> = { brand: `${a.tag} ${a.tagBrand}`, warn: `${a.tag} ${a.tagWarn}`, ink: `${a.tag} ${a.tagInk}`, plain: a.tag };
const stamp = (iso: string | null) => (iso ? formatStamp(iso) : "—");
const dash = <span className={a.faint}>—</span>;

type Props =
  | {
      state: "found";
      detail: AdminOrderDetail;
      access: "staff" | "owner";
      refundRows: readonly PaymentRow[];
      /** 주문의 배송 칸 — 출고 전이거나 비었으면 null */
      delivery?: AdminOrderDelivery | null;
      /** 배송 단계 설정값. 읽지 못했으면 null */
      deliverySource?: DeliveryStatusSource | null;
    }
  | { state: "not_found" }
  | { state: "error" };

function BackLink() {
  return (
    <Link className={a.link} href="/admin/orders">
      주문 목록
    </Link>
  );
}

const isCategory = (v: string | null): v is ItemCategory => v !== null && (ITEM_CATEGORIES as readonly string[]).includes(v);

function Summary({ s, approval, delivery }: { s: AdminOrderSummary; approval: AdminOrderApproval | null; delivery: AdminOrderDelivery | null }) {
  const cell = approval ? approvalCell({ state: approval.state, at: approval.approvedAt, dueAt: approval.dueAt }) : null;
  return (
    <dl className={a.kv}>
      <dt>진행 단계</dt>
      <dd>{stageLabelOf(s.stage, delivery?.delivery ?? null)}</dd>
      <dt>크리에이터 승인</dt>
      <dd>{cell ? <span className={APPROVAL_TAG[cell.tone]}>{cell.label}</span> : dash}</dd>
      <dt>보낸 팬</dt>
      <dd style={{ overflowWrap: "anywhere" }}>{s.fanNickname ?? "—"}</dd>
      <dt>크리에이터</dt>
      <dd style={{ overflowWrap: "anywhere" }}>{s.creatorName ?? "—"}</dd>
      <dt>선물</dt>
      <dd style={{ overflowWrap: "anywhere" }}>
        {s.itemKind}
        {isCategory(s.itemCategory) && ITEM_CATEGORY_LABEL[s.itemCategory] !== s.itemKind && <span className={a.sub}> · {ITEM_CATEGORY_LABEL[s.itemCategory]}</span>}
      </dd>
      <dt>기념일</dt>
      <dd>{s.anniversaryName ?? "—"}</dd>
      <dt>결제 시각</dt>
      <dd className={a.mono}>{stamp(s.paidAt)}</dd>
    </dl>
  );
}

export function OrderDetail(props: Props) {
  if (props.state !== "found") {
    return (
      <>
        <div className={a.pageHead}>
          <div>
            <h1 id="order-title" tabIndex={-1}>
              주문 상세
            </h1>
          </div>
        </div>
        <div className={a.stack}>
          <p className={props.state === "error" ? a.errorLine : a.empty}>
            {props.state === "error" ? "주문을 불러오지 못했습니다. 새로고침해 주세요." : "주문을 찾을 수 없어요."}
          </p>
          <BackLink />
        </div>
      </>
    );
  }

  const { detail, access, refundRows } = props;
  const delivery = props.delivery ?? null;
  const deliverySource = props.deliverySource ?? null;
  const s = detail.summary;
  const head = (
    <div className={a.pageHead}>
      <div>
        <h1 id="order-title" tabIndex={-1} className={a.mono}>
          {s.orderNo}
        </h1>
      </div>
      <BackLink />
    </div>
  );

  if (detail.kind === "unpaid") {
    return (
      <>
        {head}
        <div className={a.stack}>
          <section className={a.card} aria-labelledby="order-summary">
            <div className={a.sectionH}>
              <h2 id="order-summary">요약</h2>
            </div>
            <Summary s={s} approval={null} delivery={null} />
          </section>
          <p className={a.empty}>결제를 마치지 않은 주문이에요.</p>
        </div>
      </>
    );
  }

  const { approval, payments, boxes, cancellation, refunds } = detail;
  const approvalNow = approvalCell({ state: approval.state, at: approval.approvedAt, dueAt: approval.dueAt });
  // 환불 버튼을 누가 보는지는 결제·환불 화면과 같은 판정 하나로 정한다(INV-K7) — 직원이면 빈 목록
  const refundable = refundRows.filter((r) => canRefund(access, { status: r.refund.status, needsReview: r.needsReview, retryClosed: r.retryClosed }) && r.refund.amountKrw !== null);
  const manual = refundRows.filter((r) => canMarkManual(access, r.refund.status, r.needsReview));

  return (
    <>
      {head}
      <div className={a.stack}>
        <section className={a.card} aria-labelledby="order-summary">
          <div className={a.sectionH}>
            <h2 id="order-summary">요약</h2>
          </div>
          <Summary s={s} approval={approval} delivery={delivery} />
        </section>

        <section className={a.card} aria-labelledby="order-approval">
          <div className={a.sectionH}>
            <h2 id="order-approval">크리에이터 승인</h2>
          </div>
          <dl className={a.kv}>
            <dt>상태</dt>
            <dd>{approvalNow ? <span className={APPROVAL_TAG[approvalNow.tone]}>{approvalNow.label}</span> : dash}</dd>
            {approval.state === "approved" && (
              <>
                <dt>승인 시각</dt>
                <dd className={a.mono}>{stamp(approval.approvedAt)}</dd>
              </>
            )}
            {approval.state === "waiting" && (
              <>
                <dt>승인 기한</dt>
                <dd className={a.mono}>{approval.dueAt ? `${formatStamp(approval.dueAt)}까지` : "—"}</dd>
              </>
            )}
            <dt>서명 방식</dt>
            <dd>{signatureLabel(approval.signature?.method ?? null)}</dd>
            <dt>서명 시각</dt>
            <dd className={a.mono}>{stamp(approval.signature?.signedAt ?? null)}</dd>
          </dl>
          {approval.cancellations.length > 0 && (
            <>
              <div className={a.sectionH} style={{ marginTop: 12 }}>
                <h3 className={a.sub}>승인 취소 기록</h3>
              </div>
              <ul>
                {approval.cancellations.map((c) => (
                  <li key={c.canceledAt} className={a.mono} style={{ overflowWrap: "anywhere" }}>
                    {formatStamp(c.canceledAt)} · {PHASE_LABEL[c.phase]} · {ACTOR_LABEL[c.by]} · 취소된 서명 {signatureLabel(c.signatureMethod)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className={a.card} aria-labelledby="order-payments">
          <div className={a.sectionH}>
            <h2 id="order-payments">결제</h2>
          </div>
          <div className={a.tblWrap}>
            <table className={a.tbl} style={{ minWidth: 820 }}>
              <caption className="sr-only">결제</caption>
              <thead>
                <tr>
                  <th scope="col">종류</th>
                  <th scope="col" className={a.num}>결제 금액</th>
                  <th scope="col" className={a.num}>상품 대금</th>
                  <th scope="col" className={a.num}>기본 서비스료</th>
                  <th scope="col" className={a.num}>검수비</th>
                  <th scope="col" className={a.num}>배송비</th>
                  <th scope="col">상태</th>
                  <th scope="col">결제 시각</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p, i) => (
                  <tr key={`${p.kind}-${p.boxSeq ?? 0}-${i}`}>
                    <td className={a.nowrap}>
                      {PAYMENT_KIND_LABEL[p.kind]}
                      {p.boxSeq !== null && <span className={a.sub}> · 상자 {p.boxSeq}</span>}
                    </td>
                    <td className={`${a.num} ${a.mono}`}>
                      <b>{won.format(p.amountKrw)}</b>
                    </td>
                    <td className={`${a.num} ${a.mono}`}>{won.format(p.goodsKrw)}</td>
                    <td className={`${a.num} ${a.mono}`}>{won.format(p.serviceFeeKrw)}</td>
                    <td className={`${a.num} ${a.mono}`}>{won.format(p.inspectionFeeKrw)}</td>
                    <td className={`${a.num} ${a.mono}`}>{won.format(p.shippingFeeKrw)}</td>
                    <td className={a.nowrap}>{PAYMENT_STATUS_LABEL[p.status]}</td>
                    <td className={`${a.mono} ${a.nowrap}`}>{stamp(p.paidAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={a.card} aria-labelledby="order-boxes">
          <div className={a.sectionH}>
            <h2 id="order-boxes">상자</h2>
          </div>
          <div className={a.tblWrap}>
            <table className={a.tbl} style={{ minWidth: 1180 }}>
              <caption className="sr-only">상자</caption>
              <thead>
                <tr>
                  <th scope="col">상자</th>
                  <th scope="col">신고 구간</th>
                  <th scope="col">실측 구간</th>
                  <th scope="col">입고</th>
                  <th scope="col">검수</th>
                  <th scope="col">출고</th>
                  <th scope="col">송장번호</th>
                  <th scope="col">배송</th>
                </tr>
              </thead>
              <tbody>
                {boxes.map((b) => {
                  const shown = shownBoxDelivery(b, delivery, deliverySource);
                  return (
                  <tr key={b.seq}>
                    <td className={`${a.mono} ${a.nowrap}`}>
                      {boxes.length > 1 ? `${s.orderNo}-${b.seq}` : s.orderNo}
                      {b.missingAt && (
                        <span className={`${a.tag} ${a.tagInk}`} style={{ display: "block", marginTop: 2, width: "fit-content" }}>
                          도착하지 않음
                        </span>
                      )}
                    </td>
                    <td className={a.nowrap}>{TIER_LABEL[b.declaredTier]}</td>
                    <td className={a.nowrap}>{b.measuredTier ? TIER_LABEL[b.measuredTier] : "—"}</td>
                    <td className={`${a.mono} ${a.nowrap}`}>{stamp(b.receivedAt)}</td>
                    <td className={a.nowrap}>
                      {b.inspection ? INSPECTION_LABEL[b.inspection] : "—"}
                      {b.inspectedAt && <span className={`${a.sub} ${a.mono}`} style={{ display: "block" }}>{formatStamp(b.inspectedAt)}</span>}
                    </td>
                    <td className={`${a.mono} ${a.nowrap}`}>{stamp(b.shippedAt)}</td>
                    <td className={`${a.mono} ${a.nowrap}`}>
                      {b.waybillNo ?? "—"}
                      {b.courier && <span className={a.sub} style={{ display: "block" }}>{CARRIER_LABEL[b.courier]}</span>}
                    </td>
                    <td className={a.nowrap}>
                      {shown.delivery ? DELIVERY_LABEL[shown.delivery] : "—"}
                      {shown.deliveredAt && <span className={`${a.sub} ${a.mono}`} style={{ display: "block" }}>{formatStamp(shown.deliveredAt)}</span>}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {(cancellation || refunds.length > 0) && (
          <section className={a.card} aria-labelledby="order-cancel">
            <div className={a.sectionH}>
              <h2 id="order-cancel">취소·환불</h2>
            </div>
            {cancellation && (
              <dl className={a.kv}>
                <dt>주문 취소</dt>
                <dd>{CANCEL_KIND_LABEL[cancellation.kind]}</dd>
                <dt>취소 시각</dt>
                <dd className={a.mono}>{stamp(cancellation.canceledAt)}</dd>
                <dt>취소한 쪽</dt>
                <dd>{cancellation.by ? ACTOR_LABEL[cancellation.by] : "—"}</dd>
              </dl>
            )}
            {refunds.length > 0 && (
              <div className={a.tblWrap}>
                <table className={a.tbl} style={{ minWidth: 760 }}>
                  <caption className="sr-only">환불</caption>
                  <thead>
                    <tr>
                      <th scope="col">대상</th>
                      <th scope="col" className={a.num}>환불 금액</th>
                      <th scope="col">상태</th>
                      <th scope="col">처음 누른 시각</th>
                      <th scope="col">끝난 시각</th>
                    </tr>
                  </thead>
                  <tbody>
                    {refunds.map((r) => (
                      <tr key={`${r.createdAt}-${r.paymentKind}-${r.boxSeq ?? 0}`}>
                        <td className={a.nowrap}>
                          {PAYMENT_KIND_LABEL[r.paymentKind]}
                          {r.boxSeq !== null && <span className={a.sub}> · 상자 {r.boxSeq}</span>}
                        </td>
                        <td className={`${a.num} ${a.mono}`}>{won.format(r.amountKrw)}원</td>
                        <td>
                          {REFUND_STATUS_LABEL[r.status]}
                          {r.manual && <span className={a.sub}> · 직접 환불함</span>}
                          {r.status === "failed" && r.error && <RefundErrorText raw={r.error} />}
                        </td>
                        <td className={`${a.mono} ${a.nowrap}`}>{formatStamp(r.createdAt)}</td>
                        <td className={`${a.mono} ${a.nowrap}`}>{stamp(r.settledAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {(refundable.length > 0 || manual.length > 0) && (
          <section className={a.card} aria-labelledby="order-refund-actions">
            <div className={a.sectionH}>
              <h2 id="order-refund-actions">환불하기</h2>
            </div>
            <div className={a.btnRow}>
              {refundable.map((r) => (
                <RefundButton
                  key={`refund-${r.unitKind}-${r.unitId}`}
                  unitKind={r.unitKind}
                  unitId={r.unitId}
                  orderNo={r.orderNo}
                  payerNickname={r.payerNickname}
                  amountKrw={r.refund.amountKrw!}
                  retry={r.refund.status === "failed"}
                  returnFocusId="order-title"
                />
              ))}
              {manual.map((r) => (
                <ManualRefundButton
                  key={`manual-${r.unitKind}-${r.unitId}`}
                  unitKind={r.unitKind}
                  unitId={r.unitId}
                  orderNo={r.orderNo}
                  payerNickname={r.payerNickname}
                  amountKrw={r.refund.amountKrw}
                  returnFocusId="order-title"
                />
              ))}
            </div>
          </section>
        )}
        {/* 배송 상태 바꾸기는 대표에게, 택배사 연결 전 · 출고된 주문에서만 — 판정은 DB 가 다시 한다(INV-DS15) */}
        {access === "owner" && deliverySource === "estimate" && s.stage === "shipped" && delivery && (
          <section className={a.card} aria-labelledby="order-delivery">
            <div className={a.sectionH}>
              <h2 id="order-delivery">배송 상태</h2>
            </div>
            <div className={a.btnRow}>
              <OrderDeliveryButton orderNo={s.orderNo} delivered={delivery?.delivery === "delivered"} />
            </div>
          </section>
        )}
        {/* 취소 양식은 대표에게, DB 가 취소를 받는 단계에서만 — 이미 끝난 주문에 눌러도 거부될 양식을 그리지 않는다 */}
        {access === "owner" && canOperatorCancel(s.stage) && <ReceivedCancelForm initialOrderNo={s.orderNo} />}
        {access === "owner" && canOperatorCancel(s.stage) && <CreatorCancelForm initialOrderNo={s.orderNo} />}
      </div>
    </>
  );
}

// 결제사 답은 사람 말을 먼저, 코드는 결제사 문의용으로 뒤에 흐리게 — 결제·환불 화면과 같다
function RefundErrorText({ raw }: { raw: string }) {
  const { message, code } = splitPgError(raw);
  return (
    <span className={a.sub} style={{ display: "block", fontSize: 13, marginTop: 2 }}>
      {message}
      {code && <span className={a.faint}> · 결제사 코드 {code}</span>}
    </span>
  );
}
