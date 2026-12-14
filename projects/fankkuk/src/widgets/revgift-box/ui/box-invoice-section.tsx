import type { BoxInvoice, LineProgress } from "@/entities/revgift-box/api/box-reads";
import type { BoxStatus } from "@/entities/revgift-box/model/box-status";
import { REGION_NAME, TIER_NAME } from "@/entities/revgift-box/model/box-tiers";
import { BoxPayButton } from "./box-pay-button";
import { DELIVERY_STAGE_LABEL } from "@/shared/config/delivery-status";
import type { DeliveryStatusSource } from "@/shared/config/delivery-status";
import { deliveryStage, isEstimatedStage } from "@/shared/lib/delivery/delivery-stage";
import { formatDateTime } from "@/shared/lib/format/datetime";
import s from "./revgift-box.module.css";

// 명세서·결제 (revgift-box INV-GB9·GB13·GB16·GB17·GB18·GB19 · UX 명세 「4페이지」). 팬 줄마다 구간(대형 초과는 「개인접수」)·택배비·할증(제주·도서만)·서비스료·금액,
// 착불로 받은 큰 상자 택배비, 합계. 팬 정보는 닉네임과 할증 구분뿐이다.
// - 결제 요청: 결제 기한(명세서 + 168시간 = 반송 시각) 한 줄 · 결제하기
// - 결제 기한 지남: 기한이 지났지만 결제 승인 중이라 반송을 미룬 선물함뿐 — 확인 중 문장, 결제하기 없음(새 결제는 DB 가 거부)
// - 결제 「승인 중」이 있으면 결제하기 대신 확인 중 문장(두 번 결제되지 않게)
// - 발송 중·끝: 「결제했어요. 바로 발송합니다」 · 줄마다 진행 칸
// - 착불 반송·반송됨: 「결제가 없어 착불로 돌려보냈어요」
// - 진행 칸: 송장을 출력한 줄은 배송 단계(delivery-status INV-DS1·DS2·DS6 — 팬의 받았어요가 확정, 확인 없이 출고 + 3일이면 예상으로 흐리게). 송장번호는 없다(INV-DS3)

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

const PROGRESS_NAME: Record<LineProgress, string> = {
  unpaid: "결제 전",
  paid: "출고 전",
  shipped: "출고",
  ended: "환불 대상",
  refunded: "환불 완료",
};

function ProgressCell({ line, now, deliverySource }: { line: BoxInvoice["lines"][number]; now: string; deliverySource: DeliveryStatusSource }) {
  const stage =
    line.progress === "paid" || line.progress === "shipped"
      ? deliveryStage(
          { printed: line.delivery.printed, shippedAt: line.delivery.shippedOn, confirmed: line.delivery.received, carrier: line.delivery.carrier },
          now,
          deliverySource,
        )
      : null;
  if (!stage) return <td>{PROGRESS_NAME[line.progress]}</td>;
  return (
    <td className={isEstimatedStage(stage) ? s.estimated : undefined} data-delivery-stage={stage}>
      {DELIVERY_STAGE_LABEL[stage]}
    </td>
  );
}

export type PayNotice = "paid" | "failed" | "in_progress" | null;

export function BoxInvoiceSection({
  boxId,
  boxName,
  status,
  invoice,
  clientKey,
  notice,
  now,
  deliverySource,
  autoPay = false,
}: {
  boxId: string;
  boxName: string;
  status: BoxStatus;
  invoice: BoxInvoice;
  clientKey: string;
  notice: PayNotice;
  /** 화면을 그린 서버 시각 — 배송 단계의 날짜 경계 */
  now: string;
  /** DB 의 단계 설정값(delivery-status INV-DS11) */
  deliverySource: DeliveryStatusSource;
  /** 「지금 할 일」 명세서 카드에서 왔으면 결제 수단 칸을 연 채로(INV-GB26) */
  autoPay?: boolean;
}) {
  // INV-GB18 2026-12-05: 결제 기한은 반송 시각과 같은 하나다. 「결제 기한 지남」은 기한이 지났지만 결제 승인 중이라 반송을 미룬 선물함뿐이고, 이때 새 결제는 DB 가 거부한다 — 버튼을 두지 않는다
  // 기한이 지났는데 예약 작업이 아직 돌지 않아 결제 요청으로 남은 동안에도 버튼을 두지 않는다 — 눌러도 DB 가 거부한다(코드 리뷰 2026-12-05)
  const pastDue = Date.parse(now) >= Date.parse(invoice.payDueAt);
  const payable = status === "invoiced" && !pastDue;
  const waiting = status === "overdue";
  const lapsing = status === "invoiced" && pastDue;
  const paid = status === "paid" || status === "done";
  const returned = status === "returning" || status === "returned";
  return (
    <section className={s.stack} aria-labelledby="invoice-h">
      <h2 className={s.cmpH} id="invoice-h">
        명세서
      </h2>
      <div className={s.tableWrap}>
        <table className={s.invoice}>
          <thead>
            <tr>
              <th scope="col">팬</th>
              <th scope="col">구간</th>
              <th scope="col">택배비</th>
              <th scope="col">할증</th>
              <th scope="col">서비스료</th>
              <th scope="col">금액</th>
              {paid ? <th scope="col">진행</th> : null}
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l, i) => (
              <tr key={i}>
                <th scope="row" className={s.invNick} title={l.nickname}>
                  {l.nickname}
                </th>
                <td>{TIER_NAME[l.tier]}</td>
                <td>{won(l.shippingFeeKrw)}</td>
                <td>{l.surchargeRegion === "none" ? "—" : `${REGION_NAME[l.surchargeRegion]} ${won(l.surchargeKrw)}`}</td>
                <td>{won(l.serviceFeeKrw)}</td>
                <td>{won(l.amountKrw)}</td>
                {paid ? <ProgressCell line={l} now={now} deliverySource={deliverySource} /> : null}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {invoice.cartonCodKrw > 0 ? (
              <tr>
                <th scope="row" colSpan={5}>
                  착불로 받은 큰 상자 택배비
                </th>
                <td>{won(invoice.cartonCodKrw)}</td>
                {paid ? <td /> : null}
              </tr>
            ) : null}
            <tr>
              <th scope="row" colSpan={5}>
                합계
              </th>
              <td>
                <strong>{won(invoice.amountKrw)}</strong>
              </td>
              {paid ? <td /> : null}
            </tr>
          </tfoot>
        </table>
      </div>
      {payable ? (
        <div id="pay" className={s.stack}>
          <p className={s.note}>결제 기한: {formatDateTime(invoice.payDueAt)}. 기한까지 결제하지 않으면 선물을 착불로 돌려보냅니다.</p>
          {notice === "failed" ? (
            <p className="err" role="alert">
              결제가 완료되지 않았습니다. 다시 결제해 주세요.
            </p>
          ) : null}
          {invoice.paying || notice === "in_progress" ? (
            <p role="status">결제를 확인하고 있습니다. 잠시 뒤 새로고침해 주세요.</p>
          ) : (
            <BoxPayButton boxId={boxId} boxName={boxName} clientKey={clientKey} autoStart={autoPay && notice === null} />
          )}
        </div>
      ) : null}
      {lapsing ? <p role="status">결제 기한이 지나 선물을 착불로 돌려보냅니다.</p> : null}
      {waiting ? <p role="status">결제 기한이 지났습니다. 진행 중인 결제를 확인하고 있으며, 결제가 완료되지 않으면 선물을 착불로 돌려보냅니다.</p> : null}
      {paid ? <p role="status">결제했어요. 바로 발송합니다.</p> : null}
      {returned ? <p>결제가 없어 착불로 돌려보냈어요.</p> : null}
    </section>
  );
}
