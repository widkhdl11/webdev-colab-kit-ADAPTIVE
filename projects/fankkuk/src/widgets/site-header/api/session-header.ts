import type { SupabaseClient } from "@supabase/supabase-js";
import { readActionItemsOrNull } from "@/entities/action-item/api/read-action-items";
import { readMyCreatorBar, readMyFollowZone } from "@/entities/creator/api/creator-reads";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { FOLLOW_TOP_COUNT, sidebarFollowOrder } from "@/entities/creator/model/follow-order";
import { creatorPhotoUrl } from "@/entities/creator/model/link-images";
import { readFanProfile } from "@/entities/fan/api/read-fan-profile";
import { readMyFollowerFans } from "@/entities/fan/api/read-my-follower-fans";
import { fanImageUrl, type FanProfile } from "@/entities/fan/model/fan-profile";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { readCreatorActionItemsOrNull } from "@/features/creator-action-items/api/read-creator-action-items";
import { readBoxCards } from "@/entities/revgift-box/api/box-reads";
import { creatorActionCount } from "@/features/creator-action-items/model/action-count";
import { homePathOf } from "@/entities/session/model/home-path";
import { readPageViewer, viewerOwnName, type Viewer } from "@/entities/session/model/viewer";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import type { FanZone, FollowZone } from "../model/follow-zone";
import type { SiteHeaderProps } from "../ui/site-header";

// 로그인한 사람으로 헤더를 채운다. 사람 판정(readViewer)은 라우트가 한 번 하고 넘긴다.
// 운영자 화면은 아직 없어 운영자는 손님 헤더를 쓴다.
// 사이드바 숫자는 「지금 할 일」 하나뿐이라 선물 목록은 읽지도 넘기지도 않는다 — 주문번호·크리에이터 이름이 브라우저로 가지 않는다(v18 보안 리뷰 낮음 ①).
// 2026-12-12 부터 팬 사이드바 「팔로우한 크리에이터」 구역도 여기서 읽는다(readFollowZone — 본인 팔로우만, 사진·이름·주소만). 크리에이터 사이드바 「나를 팔로우한 팬」 구역도 여기서 읽는다(readFanZone — 본인 팔로워만, 닉네임·사진만, INV-FF).

/**
 * 본문이 처리할 일을 그리는 화면(홈·처리할 일·선물 상세)은 한 번 읽은 결과(또는 그 읽기가 끝나면 나올 결과)를 actions 로 넘겨,
 * 사이드바 숫자와 본문이 같은 결과의 줄 수가 되게 한다(action-center INV-J2 · 크리에이터는 INV-J6). 안 넘기면 같은 읽기 함수를 여기서 한 번 부른다.
 * 팬은 팬 처리할 일 읽기(my_action_items), 크리에이터는 크리에이터 처리할 일 읽기(my_creator_action_items) — 승인 요청만 따로 세는 숫자는 없다.
 * 읽기가 실패했으면(null) 뱃지만 빼고 헤더는 그린다 — 숫자 하나 때문에 화면 전체가 실패하지 않게.
 * 팬 프로필을 이미 읽는 화면(프로필 수정)은 그 결과를 fanProfile 로 넘긴다 — 같은 읽기를 두 번 하지 않는다. 안 넘기면 여기서 읽고, 실패하면 기본 얼굴.
 */
export async function readSiteHeader(
  client: Pick<SupabaseClient, "rpc">,
  viewer: Viewer | null,
  current?: string,
  actions?: readonly unknown[] | null | PromiseLike<readonly unknown[] | null>,
  fanProfile?: FanProfile | null | PromiseLike<FanProfile | null>,
  boxCards?: readonly unknown[] | PromiseLike<readonly unknown[]>,
): Promise<SiteHeaderProps> {
  // 계정 칸의 동그란 사진 — 본인 프로필 사진, 없거나 못 읽으면 null(기본 얼굴을 그린다)
  if (viewer?.role === "fan") {
    const [actionItems, profile, follows] = await Promise.all([
      actions === undefined ? readActionItemsOrNull(client) : actions,
      fanProfile === undefined ? readFanProfile(client, viewer.userId).catch(() => null) : fanProfile,
      readFollowZone(client),
    ]);
    const photoUrl = photoUrlOf(profile?.photoPath ?? null, fanImageUrl);
    return { role: "fan", current, nickname: viewerOwnName(viewer), actionCount: actionItems?.length ?? 0, viewerId: viewer.userId, photoUrl, follows };
  }
  if (viewer?.role === "creator") {
    // 선물함 카드(확인 필요·취소한 선물함 상자·명세서 결제 — revgift-box INV-GB26)도 「지금 할 일」 본문 맨 위에 있으니 숫자에 더한다. 못 읽으면 0장으로 센다. 본문이 선물함 카드를 그리는 화면은 그 읽기 결과를 boxCards 로 넘긴다 — 숫자와 본문이 같은 결과(INV-J6)
    const [items, bar, fans, cards] = await Promise.all([
      actions === undefined ? readCreatorActionItemsOrNull(client) : actions,
      readMyCreatorBar(client),
      readFanZone(client),
      boxCards === undefined ? readBoxCards(client).catch((): readonly unknown[] => []) : boxCards,
    ]);
    // 채널을 만들기 전(닉네임 없음)이면 본인 로그인 아이디(signup INV-U21 — 본인만 보는 자리)
    // 「내 팬꾹」 칸(옛 「내 페이지」)(카드 d6) — 공개로 열리는 본인 페이지가 있을 때만
    const photoUrl = photoUrlOf(bar.photoPath, creatorPhotoUrl);
    return { role: "creator", current, nickname: viewerOwnName(viewer), actionCount: creatorActionCount(items, cards), viewerId: viewer.userId, myPageHref: bar.pageHref, photoUrl, fans };
  }
  return { role: "guest", current };
}

/**
 * 사이드바 「팔로우한 크리에이터」 구역(sidebar-follow-autocomplete INV-FZ1·FZ7·FZ8). 그 요청의 로그인 세션으로 읽는다(INV-FZ6 — 사람마다 따로 그린다).
 * 순서는 여기(서버)서 정한다 — 선물한 사람 앞 3명은 고정(fixed 줄 수로 알린다), 나머지는 그릴 때마다 섞는다.
 * 브라우저는 받은 순서를 그리되, 같은 경로에서 다시 그려질 때는 아래쪽을 직전 순서대로 지킨다(follow-zone.tsx, INV-FZ8 ②).
 * 정렬 키(선물 보낸 횟수)는 브라우저로 보내지 않는다. 읽기가 실패하면 error — 헤더는 그린다(구역은 제목 줄만).
 */
async function readFollowZone(client: Pick<SupabaseClient, "rpc">): Promise<FollowZone> {
  try {
    const rows = sidebarFollowOrder(await readMyFollowZone(client));
    return {
      status: "ok",
      fixed: Math.min(FOLLOW_TOP_COUNT, rows.filter((r) => r.giftCount > 0).length),
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        href: creatorPagePath({ id: r.id, handle: r.handle }),
        photoUrl: photoUrlOf(r.photoPath, creatorPhotoUrl),
        faceTone: r.faceTone,
      })),
    };
  } catch {
    return { status: "error" };
  }
}

/**
 * 크리에이터 사이드바 「나를 팔로우한 팬」 구역(sidebar-follow-autocomplete INV-FF1~FF4 · FF6). 그 요청의 로그인 세션으로 읽는다.
 * 순서·상한·공개 시행일 전 사진 가리기는 DB 가 이미 했다 — 받은 순서 그대로, 사진 경로만 공개 주소로 바꾼다(정해진 꼴이 아니면 null — 기본 그림).
 * 읽기가 실패하면 error — 헤더는 그린다(구역은 제목 줄만).
 */
async function readFanZone(client: Pick<SupabaseClient, "rpc">): Promise<FanZone> {
  try {
    const rows = await readMyFollowerFans(client);
    return { status: "ok", items: rows.map((r) => ({ id: r.id, name: r.nickname, photoUrl: photoUrlOf(r.photoPath, fanImageUrl) })) };
  } catch {
    return { status: "error" };
  }
}

/** 저장 경로 → 공개 주소. 경로가 없거나 주소를 못 만들면 null — 사진 하나 때문에 상단 바가 실패하지 않게. */
function photoUrlOf(path: string | null, toUrl: (storageBase: string, path: string | null) => string | null): string | null {
  if (!path) return null;
  try {
    return toUrl(readPublicStorageBase(), path);
  } catch {
    return null;
  }
}

/** 로그인한 사람의 첫 화면. 손님·운영자(아직 화면 없음)는 null. */
export function signedInHome(viewer: Viewer | null): string | null {
  return homePathOf(viewer?.role);
}

/** 화면(페이지·레이아웃)이 쓰는 한 줄: 요청한 사람의 세션 클라이언트와 확인된 사용자(INV-L2 화면용 — 서명 확인. API 라우트는 readViewer). */
export async function loadSession(): Promise<{ supabase: SupabaseClient; viewer: Viewer | null }> {
  const supabase = await createRequestSupabase();
  return { supabase, viewer: await readPageViewer(supabase) };
}
