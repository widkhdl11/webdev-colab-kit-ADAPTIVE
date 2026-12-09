import type { Metadata } from "next";
import { readAdminOrderDetail } from "@/entities/order/api/read-admin-orders";
import { readAdminPayments } from "@/entities/payment/api/read-admin-payments";
import { orderNoOfBox } from "@/entities/order/model/admin-order";
import type { PaymentRow } from "@/entities/payment/model/payment-rows";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";
import { OrderDetail } from "@/widgets/admin-orders/ui/order-detail";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "주문 상세 · 팬꾹 운영자" };
}

// 운영자 주문 상세 (admin-console INV-K23, 화면 명세 admin-orders). 없는 주문·꼴이 틀린 번호는 「주문을 찾을 수 없어요」,
// 읽기 실패는 다른 문구(없는 주문으로 보이지 않게). 대표에게만 환불 버튼 — 대상·금액은 결제·환불 화면과 같은 결제 내역 줄에서 온다(INV-K7).
export default async function Page({ params }: { params: Promise<{ orderNo: string }> }) {
  const { orderNo: raw } = await params;
  const { supabase, access } = await loadAdminSession(); // 운영자가 아니면 여기서 404 — 주소 값은 그 뒤에 읽는다
  const orderNo = decodedOrderNo(raw);
  if (orderNo === null) return <OrderDetail state="not_found" />;
  try {
    const [detail, payments] = await Promise.all([
      readAdminOrderDetail(supabase, orderNo),
      // 결제 내역을 못 읽어도 상세는 보인다 — 환불 버튼만 빠진다(결제·환불 화면에서 할 수 있다)
      access === "owner"
        ? readAdminPayments(supabase).catch((e: unknown) => {
            console.error("주문 상세의 환불 대상을 읽지 못했다", e instanceof Error ? e.message : typeof e);
            return [] as PaymentRow[];
          })
        : Promise.resolve<PaymentRow[]>([]),
    ]);
    if (!detail) return <OrderDetail state="not_found" />;
    const refundRows = payments.filter((r) => (r.unitKind === "gift" ? r.orderNo : r.unitKind === "gift_box" ? orderNoOfBox(r.orderNo) : null) === detail.summary.orderNo);
    return <OrderDetail state="found" detail={detail} access={access} refundRows={refundRows} />;
  } catch (e) {
    console.error("주문 상세를 읽지 못했다", e instanceof Error ? e.message : typeof e);
    return <OrderDetail state="error" />;
  }
}

// 주소의 %XX 가 깨져 있으면(잘못 붙여 넣은 주소) 없는 주문으로 — 500 이 나지 않게
function decodedOrderNo(raw: string): string | null {
  try {
    return decodeURIComponent(raw).trim().toUpperCase();
  } catch {
    return null;
  }
}
