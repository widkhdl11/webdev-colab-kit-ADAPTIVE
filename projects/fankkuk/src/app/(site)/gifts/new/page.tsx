import { viewerOwnName } from "@/entities/session/model/viewer";
import { readActionItemsOrNull } from "@/entities/action-item/api/read-action-items";
import { unpaidResumeHref } from "@/entities/action-item/model/action-items";
import { readCreatorCards, readMyFollowIds, readOwnCreatorId } from "@/entities/creator/api/creator-reads";
import { readMyRecentRecipientIds } from "@/entities/order/api/recent-recipients";
import { readMovingCreatorIds } from "@/entities/creator/api/creator-verification-reads";
import { readCreatorReceiving } from "@/entities/creator/api/receiving-reads";
import { kstToday } from "@/entities/creator/model/receiving";
import { readCreatorHardItems } from "@/entities/gift-item/api/hard-items-reads";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { redirect } from "next/navigation";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { giftSendOpenFor } from "@/features/creator-follow/model/creator-gift-open";
import { pickOrder } from "@/features/gift-register/model/pick-order";
import { initialPickId, pickedOutsideList } from "@/features/gift-register/model/send-pick";
import { sendList } from "@/features/gift-register/model/sender-rule";
import { GiftRegisterPage } from "@/widgets/gift-register/ui/gift-register-page";
import { readSealingPublicKeyPem } from "@/shared/lib/envelope/sealing-key-config";
import { loadSession, readSiteHeader } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";

import type { failNoticeKey } from "@/features/checkout/model/checkout";

export const dynamic = "force-dynamic";

const PAYMENT_NOTICE = {
  failed: "결제가 완료되지 않아 선물이 등록되지 않았습니다. 다시 시도해 주세요.",
  in_progress: "결제 처리 중입니다. 잠시 후 ‘보낸 선물’에서 결과를 확인해 주세요.",
  // creator-verification INV-V10 (2026-12-05): 결제 전에 받는 크리에이터의 채널 인증이 취소됐다 — 승인 API 를 부르지 않았으므로 결제되지 않았다
  unverified: "크리에이터의 채널 인증이 취소되어 결제되지 않았습니다. 채널 인증이 다시 완료되면 선물을 보낼 수 있습니다.",
} satisfies Record<ReturnType<typeof failNoticeKey>, string>;

// 크리에이터 목록은 DB(채널이 있는 공개 크리에이터 — 확인 전 포함, creator-verification INV-V22)에서 읽는다. 평균 승인 시간은 승인 기록으로 계산한 값,
// 기록이 없으면 소개 칸 값(approvalTimeOf — 다른 화면과 같은 값).
// session-login INV-L9(2026-10-07 바뀜, 카드 d41): 팬·크리에이터 모두 내가 팔로우한 크리에이터에게만 보낸다 — 목록도 그 사람들만이다.
// 크리에이터는 자기 자신을 뺀다(INV-L8). 채널 인증 전 크리에이터는 목록에 남기되 고를 수 없다(회색 카드 + 「준비 중」 — 인증 전에게는 보낼 수 없다,
// creator-verification INV-V22, 2026-12-04). 팔로우한 사람을 목록에서 못 찾아 헷갈리지 않게 빼지 않는다.
// 주소로 인증 전 크리에이터를 고르고 오면 미리 고르지 않고 보낼 수 없다는 안내를 보인다(팔로우 여부와 상관없이). 판정은 등록 때 서버·DB 가 다시 한다.
// 순서: ?creator=<id> 로 미리 고른 사람 → 최근에 선물한 사람 → 최근에 팔로우한 사람(pickOrder).
// 미리 고른 사람을 팔로우하지 않았으면 목록에 넣지 않고 「팔로우하고 선물 보내기」를 따로 보여 준다.
// 채널 이사 중(creator-verification INV-V12)인 크리에이터에는 표시를 붙인다(moving_creator_ids).
// 쉬는 중·기념일(creator_receiving)도 붙인다 — creator-receiving INV-B2·B9.
// 로그인하지 않았어도 화면은 보인다 — 팔로우한 사람이 없으니 로그인 안내가 나온다(INV-L3).
// 결제창에서 실패하고 돌아오면(?payment=failed&order=주문번호) 오류 줄 아래 「결제하기 ›」(2026-10-22 d113 D-3). 쿼리의 주문번호는 믿지 않는다 —
// 로그인한 사람의 지금 할 일 읽기(action-center INV-J3, 내가 보낸 주문만)에 그 주문의 결제 미완료 줄이 있을 때만 링크를 그린다. 남의 주문번호면 아무것도 보이지 않는다.
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { creator, payment, order } = await searchParams;
  const { supabase, viewer } = await loadSession();
  // 크리에이터끼리 선물은 지금 닫아 둔다(2026-11-11 사용자) — 크리에이터가 들어오면 크리에이터 홈으로
  if (!giftSendOpenFor(viewer)) redirect(SIGNED_IN_HOME);
  const creatorSender = viewer?.role === "creator";
  const preselectedId = typeof creator === "string" ? creator : null;
  const signedIn = viewer !== null;
  const [cards, ownCreatorId, prices, movingIds, recentRecipientIds, followIds] = await Promise.all([
    readCreatorCards(supabase, { signedIn }),
    creatorSender ? readOwnCreatorId(supabase) : Promise.resolve(null),
    readPublicPrices(supabase),
    readMovingCreatorIds(supabase),
    signedIn ? readMyRecentRecipientIds(supabase) : Promise.resolve([]),
    signedIn ? readMyFollowIds(supabase) : Promise.resolve([]),
  ]);
  // INV-V12: 채널 이사 중인 크리에이터는 목록에 그대로 두고 표시만 붙인다 — 고르면 안내하고 넘어가지 않는다(등록은 DB 가 막는다)
  const moving = new Set(movingIds);
  const sendable = pickOrder(sendList(cards, ownCreatorId), { pinnedId: preselectedId, recentRecipientIds, followIds });
  // creator-receiving: 공개 받는 상태(쉬는 중·기념일)
  const ids = sendable.map((c) => c.id);
  // hard-items: 살아 있는 받기 어려운 품목 — 고른 종류가 겹치면 결제 전에 안내한다(INV-H8). 등록은 DB 가 다시 판정한다(INV-H7)
  const [receiving, hardItems] = await Promise.all([readCreatorReceiving(supabase, ids), readCreatorHardItems(supabase, ids)]);
  const ordered = sendable.map((c) => ({
    ...c,
    moving: moving.has(c.id),
    receiving: receiving.get(c.id),
    hardItems: hardItems.get(c.id),
  }));
  // INV-V22: 목록에 있어도 인증 전이면 미리 고르지 않는다 — 아래 pickedOutsideList 가 안내 카드(unverifiedPick)로 보낸다
  const initialCreatorId = initialPickId(ordered, preselectedId);
  // 미리 고른 사람을 아직 팔로우하지 않았으면(자기 자신이 아니면) 그 사람만 따로 — 팔로우하고 보내게
  // 노출을 끄고 팔로우하지 않은 크리에이터는 목록에 없다 — 주소로 고른 사람은 한 명 읽기로 찾는다(my-account INV-A10 S10b)
  const pickedCard =
    preselectedId && !initialCreatorId && preselectedId !== ownCreatorId
      ? (cards.find((c) => c.id === preselectedId) ?? (await readCreatorCards(supabase, { signedIn, onlyId: preselectedId }))[0])
      : undefined;
  const outside = pickedOutsideList(pickedCard);
  const followFirst = outside.followFirst ? { id: outside.followFirst.id, name: outside.followFirst.name, platform: outside.followFirst.platform } : null;
  const unverifiedPick = outside.unverifiedPick ? { id: outside.unverifiedPick.id, name: outside.unverifiedPick.name, handle: outside.unverifiedPick.handle } : null;
  // 객체에 직접 적은 열쇠만 — ?payment=constructor 같은 값이 원형의 함수를 꺼내 화면을 깨지 않게(2026-12-05 보안 리뷰 낮음)
  const notice = typeof payment === "string" && Object.hasOwn(PAYMENT_NOTICE, payment) ? PAYMENT_NOTICE[payment as keyof typeof PAYMENT_NOTICE] : undefined;
  const resumeHref = payment === "failed" && signedIn && typeof order === "string" ? unpaidResumeHref(await readActionItemsOrNull(supabase), order) : null;
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "";
  if (!clientKey) console.warn("NEXT_PUBLIC_TOSS_CLIENT_KEY 가 없어 결제창을 열 수 없다");
  return (
    <>
      <SiteHeader {...await readSiteHeader(supabase, viewer, "/gifts/new")} />
      <GiftRegisterPage
        creators={ordered}
        prices={prices}
        initialCreatorId={initialCreatorId}
        clientKey={clientKey}
        notice={notice}
        resumeHref={resumeHref}
        signedIn={signedIn}
        followFirst={followFirst}
        unverifiedPick={unverifiedPick}
        today={kstToday(new Date())}
        // payment INV-M25: 팬이 보낼 때만 결제 단계에 반송 주소 칸 — 크리에이터는 등록 주소로 반송한다
        returnAddress={viewer?.role === "fan" ? { accountId: viewer.userId, sealingKeyPem: readSealingPublicKeyPem(process.env), recipientName: viewerOwnName(viewer) } : null}
      />
      <SiteFooter />
    </>
  );
}
