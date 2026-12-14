import type { Metadata } from "next";
import { readGiftBoxInvoices } from "@/features/office-gift-box/api/read-gift-box-invoices";
import { GiftBoxInvoices } from "@/features/office-gift-box/ui/gift-box-invoices";
import a from "@/shared/ui/admin.module.css";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "선물함 결제 요청 · 팬꾹 운영자" };
}

// 선물함 결제 요청 현황 (revgift-box INV-GB28, docs/ux/pages/admin-gift-box-invoices.md). 운영자가 아니면 404.
// 로그인한 운영자의 세션으로 읽는다. 결제 요청 취소·착불 고치기·다시 보내기(INV-GB29)는 대표에게만 그린다(DB 도 대표가 아니면 거부).
export default async function Page() {
  const { supabase, access } = await loadAdminSession();
  const rows = await readGiftBoxInvoices(supabase);
  return (
    <>
      <div className={a.pageHead}>
        <div>
          <h1>선물함 결제 요청</h1>
          <p>크리에이터에게 나간 선물함 명세서예요. 줄을 누르면 팬별 금액과 큰 상자 착불 금액이 보여요. 금액은 명세서를 만든 때의 요금으로 저장된 값이에요.</p>
        </div>
      </div>
      <GiftBoxInvoices rows={rows} canManage={access === "owner"} />
    </>
  );
}
