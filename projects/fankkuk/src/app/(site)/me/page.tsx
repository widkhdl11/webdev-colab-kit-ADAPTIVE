import { redirect } from "next/navigation";
import { readMyAccount } from "@/entities/fan/api/read-my-account";
import { readMyNotificationSettings } from "@/entities/notification/api/read-my-notification-settings";
import { CREATOR_MY_HOME } from "@/entities/session/model/my-menu";
import { MyInfoPanel } from "@/widgets/my-info/ui/my-info-page";
import { MyShell } from "@/widgets/my-nav/ui/my-shell";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 로그인한 팬 자기 내 정보(DB). 크리에이터 설정은 따로라(my-account 비범위) 팬이 아니면 다른 화면으로 보낸다.
// 연락처가 담긴 화면이다. 요청마다 그리는 화면(force-dynamic)이라 운영 모드의 Next 가 Cache-Control: private, no-store 를 붙인다(INV-A6).
// 받을 주소 칸은 없다 — 팬 주소는 선물마다 그때 입력한다(address-protection INV-P17, 2026-11-08).
// 개발 서버는 no-cache 만 붙이고, proxy 에서 붙인 헤더는 Next 가 덮어쓴다(2026-10-02 실측 — 운영 빌드에서만 no-store 확인).
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "creator") redirect(CREATOR_MY_HOME);
  if (viewer?.role !== "fan") redirect("/login");
  // 알림 수신 설정(my_notification_settings — notification-preferences INV-NP4)도 본인 것만 읽는다
  const [account, notify] = await Promise.all([readMyAccount(supabase), readMyNotificationSettings(supabase)]);
  if (!account) throw new Error("내 정보를 읽지 못했다");
  const header = await readSiteHeader(supabase, viewer, "/me");
  return (
    <>
      <SiteHeader {...header} />
      {/* 2026-12-06 재배치: 크리에이터 계정 설정과 같은 틀 — 입력·설정형 720 · 회색 바탕 + 흰 카드(전: 목록형 880 · 흰 바탕) */}
      <MyShell width="form" backdrop="form">
        <MyInfoPanel account={account} notify={notify} />
      </MyShell>
      <SiteFooter />
    </>
  );
}
