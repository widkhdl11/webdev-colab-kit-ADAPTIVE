import type { Metadata } from "next";
import { readAdminOrderDeliveries, readAdminOrders } from "@/entities/order/api/read-admin-orders";
import { orderOfMember, orderViewOf, type AdminOrderDelivery, type AdminOrderRow, type OrderDelivery } from "@/entities/order/model/admin-order";
import { memberParamOf, rowsForMember } from "@/entities/member/model/admin-member";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";
import { OrdersPanel } from "@/widgets/admin-orders/ui/orders-panel";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "주문 · 팬꾹 운영자" };
}

// 운영자 주문 목록 (admin-console INV-K22, 화면 명세 admin-orders). 읽기는 로그인한 운영자의 세션으로 — 운영자가 아니면 그 전에 404 다.
// ?view= 는 거르기 탭(대시보드 「새 주문」「승인 대기」 칸이 이 주소로 보낸다), ?member= 는 그 회원이 보냈거나 받은 주문(ID 꼴이 아니면 빈 결과).
// 목록을 읽지 못하면 화면은 그리고 표 자리에 읽기 실패를 보인다 — 빈 결과(0건)로 보이지 않게.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await loadAdminSession();
  const sp = await searchParams;
  const view = orderViewOf(sp.view);
  const member = memberParamOf(sp.member);
  let rows: AdminOrderRow[] | null;
  try {
    rows = await readAdminOrders(supabase);
  } catch (e) {
    console.error("주문 목록을 읽지 못했다", e instanceof Error ? e.message : typeof e);
    rows = null;
  }
  // 배송 칸(delivery-status INV-DS15)은 목록에 나온 출고 주문만 읽는다. 못 읽어도 목록은 보인다 — 출고된 주문이 「출고」로 보일 뿐이다
  const shippedNos = (rows ?? []).filter((r) => r.stage === "shipped").map((r) => r.orderNo);
  const read = await readAdminOrderDeliveries(supabase, shippedNos).catch((e: unknown) => {
    console.error("주문 배송 칸을 읽지 못했다", e instanceof Error ? e.message : typeof e);
    return new Map<string, AdminOrderDelivery>();
  });
  const deliveries = new Map<string, OrderDelivery>([...read].map(([no, d]) => [no, d.delivery]));
  const memberId = member.kind === "member" ? member.id : null;
  const shown = rows === null ? null : [...rowsForMember(member, rows, (r) => orderOfMember(r, memberId ?? ""))];
  const memberName = memberId === null ? null : (rows?.find((r) => r.fanId === memberId)?.fanNickname ?? rows?.find((r) => r.creatorProfileId === memberId)?.creatorName ?? null);
  return <OrdersPanel rows={shown} view={view} member={member.kind === "none" ? null : { id: memberId ?? "", name: memberName }} deliveries={deliveries} />;
}
