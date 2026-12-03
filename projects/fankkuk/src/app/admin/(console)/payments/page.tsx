import type { Metadata } from "next";
import { readAdminMemberKeys } from "@/entities/member/api/read-admin-members";
import { EMPTY_MEMBER_KEYS, memberOwnsPaymentUnit, memberParamOf, type MemberKeys } from "@/entities/member/model/admin-member";
import { readAdminPayments } from "@/entities/payment/api/read-admin-payments";
import { readPendingBoxes } from "@/entities/payment/api/read-pending-boxes";
import { readReviewPayments } from "@/entities/payment/api/read-review-payments";
import { PaymentsPanel } from "@/widgets/admin-payments/ui/payments-panel";
import { loadAdminSession } from "@/widgets/admin-shell/api/admin-session";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await loadAdminSession(); // 운영자가 아니면 제목도 만들지 않고 404
  return { title: "결제·환불 · 팬꾹 운영자" };
}

// 결제·환불 내역 (admin-console INV-K1·K7·K8). 읽기는 로그인한 운영자의 세션으로 — 운영자가 아니면 그 전에 404 다.
// member-admin INV-MA6: `?member=<회원 ID>` 면 그 회원이 낸(팬) 또는 받은(크리에이터) 결제만 — 열쇠는 DB 가 준다(운영자가 아니면 빈 열쇠).
// ID 꼴이 아닌 값은 거르기 없음이 아니라 빈 결과다.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await loadAdminSession();
  const member = memberParamOf((await searchParams).member);
  const [rows, pendingBoxes, reviewPayments, keys] = await Promise.all([
    readAdminPayments(supabase),
    readPendingBoxes(supabase),
    readReviewPayments(supabase),
    member.kind === "member" ? readAdminMemberKeys(supabase, member.id) : Promise.resolve<MemberKeys>(EMPTY_MEMBER_KEYS),
  ]);
  if (member.kind === "none") return <PaymentsPanel rows={rows} pendingBoxes={pendingBoxes} reviewPayments={reviewPayments} access={access} />;
  return (
    <PaymentsPanel
      rows={rows.filter((r) => memberOwnsPaymentUnit(keys, r.unitKind, r.unitId))}
      pendingBoxes={pendingBoxes.filter((b) => keys.box.has(b.boxId))}
      reviewPayments={reviewPayments.filter((p) => keys.toss.has(p.tossOrderId))}
      access={access}
    />
  );
}
