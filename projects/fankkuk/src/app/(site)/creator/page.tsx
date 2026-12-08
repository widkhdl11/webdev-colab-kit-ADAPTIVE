import { redirect } from "next/navigation";
import { readPublicBannersOrNull } from "@/entities/banner/api/read-banners";
import { readMyAccessLog } from "@/entities/address/api/access-log-rows";
import { readMyCreatorLink, readMyCreatorLook } from "@/entities/creator/api/creator-link-reads";
import { readMyPublicPageHref } from "@/entities/creator/api/creator-reads";
import { readMyCreatorSettings } from "@/entities/creator/api/my-creator-settings";
import { creatorBackgroundUrl, creatorPhotoUrl, creatorSymbolUrl, nameInitial } from "@/entities/creator/model/link-images";
import { NO_COLORS } from "@/entities/creator/model/creator-color";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { readCreatorActionItemsOrNull } from "@/features/creator-action-items/api/read-creator-action-items";
import { readMyGiftViews } from "@/entities/order/api/fan-gift-rows";
import { FAN_HOME } from "@/entities/session/model/home-path";
import { viewerOwnName } from "@/entities/session/model/viewer";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import type { StatusTone } from "@/shared/ui/status-tone";
import { readMyGiftProgress } from "@/widgets/creator-gift-progress/api/read-gift-progress";
import { countProgress, receivedStepOf, sentStepOf, type ProgressStepKey } from "@/widgets/creator-gift-progress/model/gift-progress";
import { PROGRESS_STEP_LABEL } from "@/widgets/creator-gift-progress/ui/gift-progress-page";
import { mainBannerSlot } from "@/widgets/home/ui/banner-slots";
import { CREATOR_HOME_LOG_ROWS, CreatorHomePage, type HomeProgressRow } from "@/widgets/home/ui/creator-home-page";
import { ACCOUNT_HREF } from "@/widgets/site-header/model/app-menu";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 홈 진행 중인 선물 뱃지 색(design-rules 35절 「진행 상태 색 뱃지」) — 팬 화면 뱃지(fanBadge)와 같은 갈래:
// 기다리는 단계 warn · 움직이는 단계 info · 문제·끝나지 않는 단계 danger. 단계 이름은 PROGRESS_STEP_LABEL 그대로
const PROGRESS_STEP_TONE: Record<ProgressStepKey, StatusTone> = {
  approval_waiting: "warn",
  to_office: "warn",
  inspecting: "warn",
  inspected: "info",
  shipped: "info",
  in_transit: "info",
  reply_waiting: "warn",
  not_received: "danger",
  late: "danger",
  returning: "danger",
  dispose_due: "danger",
};

// 크리에이터 메인 — 로그인한 크리에이터의 첫 화면(시안 v21-addendum3/cre-home.html). 맨 앞 프로필 구간은 본인 읽기 —
// 공개 이름·소개·팬덤 이름·테마 색(my_creator_settings, creator-link INV-E13)·프로필 사진(my_creator_link)·배경사진·심볼(my_creator_look). 본인 확인 전에도 나온다.
// 크리에이터 처리할 일(my_creator_action_items — 사이드바 숫자와 바로가기 「처리할 일」이 같은 결과, action-center INV-J6)·진행 중인 선물 수(선물 현황과 같은 읽기 my_gift_progress — 머리 「진행 중 N건」과 같은 값, action-center INV-J9)·열람 기록(my_access_log)·공지(list_notices)·
// 보낸 선물(my_gifts — 로그인한 사람이 보낸 주문)은 DB. 모두 인자 없이 로그인 토큰의 사람 것만 돌려준다.
// 큰 배너(자리 main)는 공개 읽기 한 번 — 본문 맨 위(design-rules 16절 ②), 소개 그림이 첫 장이라 늘 있고 못 읽으면 운영자 배너만 빠진다(banners INV-Y8·Y11).
// 팬은 팬 메인으로, 로그인하지 않았으면 로그인으로 보낸다.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  if (viewer?.role === "fan") redirect(FAN_HOME);
  if (viewer?.role !== "creator") redirect("/login");
  const photoBase = readPublicStorageBase();
  const [actions, progress, accessLog, sentGifts, allNotices, settings, link, look, banners] = await Promise.all([
    readCreatorActionItemsOrNull(supabase),
    readMyGiftProgress(supabase).catch(() => null),
    readMyAccessLog(supabase, CREATOR_HOME_LOG_ROWS),
    readMyGiftViews(supabase),
    readNotices(supabase),
    readMyCreatorSettings(supabase),
    readMyCreatorLink(supabase),
    readMyCreatorLook(supabase),
    readPublicBannersOrNull(supabase, photoBase, "main"),
  ]);
  // h1 은 공개 이름(design-rules 12절 「홈」). 크리에이터 줄이 없거나 채널을 아직 만들지 않았으면(이름 빈 값, signup INV-U21)
  // 위쪽 메뉴와 같은 본인 이름 — 닉네임, 없으면 본인 로그인 아이디(본인만 보는 자리)
  const publicName = settings?.publicName || viewerOwnName(viewer);
  // 사이드바 「내 팬꾹」 칸(옛 「내 페이지」)(카드 d6) — 공개로 열리는 본인 페이지가 있을 때만. 홈 본문은 이 주소를 쓰지 않는다
  const myPageHref = await readMyPublicPageHref(supabase);
  // 같은 읽기의 순서·기존 단계 표시를 그대로 쓰며 홈에는 앞 세 줄만 보인다.
  const progressRows: HomeProgressRow[] = progress ? [
    ...progress.received.slice(0, 3).map((row) => ({ id: row.orderNo, title: `${row.nickname}님이 보낸 선물`, description: row.itemKind, status: PROGRESS_STEP_LABEL[receivedStepOf(row).key], tone: PROGRESS_STEP_TONE[receivedStepOf(row).key] })),
    ...progress.sent.flatMap((group) => group.rows).slice(0, Math.max(0, 3 - progress.received.length)).map((row) => ({ id: row.shareId, title: `${row.nickname}님께 보낸 선물`, description: row.orderNo, status: PROGRESS_STEP_LABEL[sentStepOf(row).key], tone: PROGRESS_STEP_TONE[sentStepOf(row).key] })),
  ] : [];
  const notices = allNotices
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
    .map(({ id, title, date }) => ({ id, title, date }));
  return (
    <>
      <SiteHeader role="creator" current="/creator" nickname={viewerOwnName(viewer)} actionCount={actions?.length ?? 0} myPageHref={myPageHref} />
      <CreatorHomePage
        profile={{
          name: publicName,
          intro: settings?.intro ?? "",
          photoUrl: creatorPhotoUrl(photoBase, link?.photoPath ?? null),
          initial: nameInitial(publicName) || "?",
          backgroundUrl: creatorBackgroundUrl(photoBase, look?.bgPath ?? null),
          colors: settings?.colors ?? NO_COLORS,
          fanName: settings?.fanName ?? "",
          symbolUrl: creatorSymbolUrl(photoBase, look?.symbolPath ?? null),
        }}
        accountHref={ACCOUNT_HREF.creator}
        actionCount={actions?.length ?? null}
        actions={actions}
        accessLog={accessLog}
        notices={notices}
        ongoingCount={progress ? countProgress(progress) : null}
        progressRows={progressRows}
        sentGifts={sentGifts}
        banner={mainBannerSlot(banners)}
      />
      <SiteFooter />
    </>
  );
}
