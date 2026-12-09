import { psql } from "./helpers";

// 출고 알림 발송 묶음(notification-batching INV-NB6) 시험 공용 — 출고 줄은 묶음이 닫힐 때만 생긴다(2026-12-10).
// 시간은 기다리지 않는다 — 열린 묶음의 마지막 출력 시각을 2시간 넘게 과거로 옮기고, 자동 처리가 부르는 닫기 함수를 부른다.

/** 그 주문의 열린 발송 묶음을 2시간이 지난 것으로 옮기고 닫는다 — 바로 받기에 따라 출고 줄 또는 하루 묶음 소식이 생긴다 */
export function closeShipBatchOf(orderId: string): void {
  psql(
    `update public.ship_notice_batches set opened_at = opened_at - interval '2 hours 1 minute', last_printed_at = last_printed_at - interval '2 hours 1 minute'
       where order_id = '${orderId}' and closed_at is null;
     select public.notification_close_ship_batches();`,
  );
}

/** 상자 하나를 송장 출력 때처럼 그 결제의 발송 묶음에 넣고, 2시간이 지난 것으로 해 닫는다 — 「출고 사건」 하나 */
export function shipParcelNow(orderId: string, parcelId: string): void {
  psql(`select public.ship_batch_add_parcel('${parcelId}')`);
  closeShipBatchOf(orderId);
}
