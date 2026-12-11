import { postJson, type PostJsonOutcome } from "@/shared/lib/http/post-json-client";
import type { OrderDeliveryWrite } from "../model/set-order-delivery";

// 브라우저에서 대표의 배송 완료·되돌리기를 보낸다(/api/admin/orders/delivery, delivery-status INV-DS15).
export function postOrderDelivery(write: OrderDeliveryWrite): Promise<PostJsonOutcome> {
  return postJson("/api/admin/orders/delivery", write, "배송 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.");
}
