import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { readOfficeAddress } from "@/entities/order/api/read-office-address";
import { readBoxCards, readMyBox, readPriceTable, type BoxCard } from "@/entities/revgift-box/api/box-reads";
import { readDeliveryStatusSource } from "@/features/delivery-tracking/api/read-delivery-source";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { BoxManagePage } from "@/widgets/revgift-box/ui/box-manage-page";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 한 주소가 단계마다 다른 화면(보낼 팬 정하기 · 상자 선택 · 큰 상자 보내기 · 명세서)이라 탭 제목은 단계 이름이 아니라 「선물함」(ux 리뷰 12-08)
export const metadata: Metadata = { title: "선물함" };

// 신청 관리 창(크리에이터, revgift-box INV-GB7·GB9). 읽기 함수가 주인 본인일 때만 돌려준다 — 아니면 없는 주소.
// 신청 받는 중이면 보낼 팬 정하기, 그 밖은 단계 페이지. 신청 링크는 서버가 만든다(비공개면 초대 토큰 — 주인에게만 보인다).
export default async function Page({ params, searchParams }: { params: Promise<{ boxId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { boxId } = await params;
  const q = await searchParams;
  // 결제창에서 돌아온 결과(revgift-box INV-GB18) — 문구 고르기에만 쓴다. 결제 상태는 읽기 함수가 정한다
  // 「지금 할 일」 명세서 카드의 「결제하기」는 ?pay=1 로 온다(INV-GB26) — 결제 수단 칸을 연 채로 그린다(그 판단은 결제 버튼이 브라우저 주소에서 읽는다 — 뒤로 가기로 캐시된 화면이 다시 붙어도 결제를 또 시작하지 않게). 결제해도 되는지는 화면의 결제 가능 판정과 서버가 정한다
  const notice = q.paid === "1" ? "paid" : q.payment === "failed" ? "failed" : q.payment === "in_progress" ? "in_progress" : null;
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  if (viewer?.role !== "creator") redirect(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${boxId}`)}`);
  // 선물함 카드(지금 할 일 맨 위 카드와 같은 읽기)는 한 번만 읽어 사이드바 숫자(INV-J6)와 확인 필요 카드에 같이 쓴다 — 표시용이라 실패하면 0장
  const boxCards = readBoxCards(supabase).catch((): BoxCard[] => []);
  const [header, box, deliverySource] = await Promise.all([
    readSiteHeader(supabase, viewer, "/creator/revgift-boxes", undefined, undefined, boxCards),
    readMyBox(supabase, boxId),
    readDeliveryStatusSource(supabase),
  ]);
  if (!box) notFound();
  // 신청 받는 중이면 같은 단계 페이지가 「보낼 팬 정하기」를 그린다(UX 명세 「2026-12-08 바꿀 것」) — 목록의 모달은 확인만 하고 이 주소로 보낸다
  // 2페이지 예상 금액용 요금(마감 때만) · 확인 필요 카드(확인 필요 때만) — 표시용이라 실패해도 화면은 그린다
  // 팬꾹 주소(admin-console INV-K19)는 상자를 보내는 단계에서만 쓴다
  const sending = box.status === "awaiting_box" || box.status === "arrived" || box.status === "held";
  const [price, cards, officeAddress] = await Promise.all([
    box.status === "closed" ? readPriceTable(supabase).catch(() => null) : Promise.resolve(null),
    box.status === "held" ? boxCards : Promise.resolve([]),
    sending ? readOfficeAddress(supabase) : Promise.resolve(null),
  ]);
  return (
    <>
      <SiteHeader {...header} />
      <BoxManagePage
        box={box} price={price} cards={cards} clientKey={process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? ""} notice={notice}
        now={new Date().toISOString()}
        deliverySource={deliverySource}
        officeAddress={officeAddress}
        senderName={viewer.nickname || undefined}
        step={q.step === "pick" ? "pick" : undefined}
      />
      <SiteFooter />
    </>
  );
}
