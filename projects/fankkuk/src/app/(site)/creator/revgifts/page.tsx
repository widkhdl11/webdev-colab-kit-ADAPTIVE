import { redirect } from "next/navigation";
import { readOfficeAddress } from "@/entities/order/api/read-office-address";
import { readMyShareBoxes } from "@/entities/parcel/api/box-reads";
import { readSentRevgifts } from "@/entities/revgift/api/revgift-reads";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { RevgiftSentPage } from "@/widgets/revgift-sent/ui/revgift-sent-page";
import { MyShell } from "@/widgets/my-nav/ui/my-shell";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SentTabs } from "@/widgets/site-header/ui/sent-tabs";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 보낸 역조공(크리에이터). DB 읽기 함수가 로그인한 크리에이터가 보낸 몫만, 크리에이터가 봐도 되는 칸만 돌려준다(INV-R8).
// 몫마다 원 송장번호(입고 전까지 고침)는 my_share_boxes 가 같은 크리에이터의 몫만 준다(design-rules 8-1).
// 결제 성공 뒤 서버가 ?paid=1 로 보낸다 — 이 값은 안내 한 줄만 바꾼다.
// 사무실 주소는 팬 선물 안내와 같은 DB 설정(office_address, admin-console INV-K19)에서 읽고, 묶음에 붙일지는 DB 판정(ship_to_office)을 따른다(INV-R14).
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { paid } = await searchParams;
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(SIGNED_IN_HOME);
  if (viewer?.role !== "creator") redirect("/login");
  // 「내 상자 찾기」는 선물 현황(/creator/progress)으로 옮겼다(action-center INV-J10)
  const [header, rows, boxes, officeAddress] = await Promise.all([
    readSiteHeader(supabase, viewer, "/creator/revgifts"),
    readSentRevgifts(supabase),
    readMyShareBoxes(supabase),
    readOfficeAddress(supabase),
  ]);
  return (
    <>
      <SiteHeader {...header} />
      {/* 목록형 880 — 탭으로 잇는 /gifts 와 같은 기둥(design-rules 25절 「보낸 내역 880 한 단」). 2026-12-05 까지 1200 으로 남아 탭을 바꾸면 폭이 달라졌다 */}
      <MyShell width="list">
        <RevgiftSentPage tabs={<SentTabs current="fans" />} rows={rows} boxes={boxes} paid={paid === "1"} officeAddress={officeAddress} senderName={viewer.nickname || undefined} />
      </MyShell>
      <SiteFooter />
    </>
  );
}
