"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import s from "./follow-button.module.css";
import { GiftIcon, GiftSendWait } from "./gift-ready-wait";
import { useUnfollowConfirm } from "./unfollow-dialog";
import { useFollowSave } from "./use-follow-save";

// 크리에이터 상세 머리의 버튼 묶음 (design-rules 31절, UX 명세 handle.md 「2026-10-25 재디자인」 상태표).
// 팔로우 안 함 = 「팔로우」 하나(채움). 누르면 팔로우만 저장하고 같은 자리에서 「선물 보내기」(채움) + 「팔로우 중」(테두리)으로 바뀐다 —
// 보내기 화면으로 넘어가지 않는다. 「팔로우 중」은 바로 끊지 않고 팔로우 취소 확인 창(useUnfollowConfirm)을 거친다.
// 로그인 전은 「팔로우」가 로그인 화면으로 가는 링크다. 운영자·크리에이터 자기 페이지에는 그리지 않는다(부르는 쪽이 정한다).
// 보낼 수 있는지는 등록 때 서버·DB 가 다시 판정한다(session-login INV-L9).
// 저장이 끝나기 전에는 바꾸지 않는다 — 저장 전에 「선물 보내기」가 보이면 팔로우가 없는 채로 보내기 화면에 갈 수 있어서다.
// 저장하는 동안은 버튼 글자를 그대로 두고 흐리게(사이트 공통 aria-disabled 모양) 누를 수 없게 한다.
// 저장이 실패하면 버튼 묶음 바로 아래에 한 줄(읽기 프로그램에도 알린다). 저장·실패 처리는 useFollowSave(「팔로우하고 선물 보내기」와 같이 쓴다).
// canSend=false(승인 서명 연결 전 — creator-link INV-E15, UX 명세 handle.md `unsigned`): 「팔로우」/「팔로우 중」은 그대로, 「선물 보내기」 자리에
// 누를 수 없는 회색 배지 「승인 수단 등록 전」. 보내기 화면으로 가는 링크는 그리지 않는다.
// receiverVerified=false(채널 인증 전 — creator-verification INV-V22, UX 명세 handle.md 2026-12-04 `unverified`, 시안 channel-verify-gift-gate-20261204 C안):
// 팔로우 전·후 모두 인증 완료와 같은 자리·모양의 「선물 보내기」를 옅게(누를 수 없음, 링크 없음) + 바로 위 가운데에 칩 「준비 중」. 팔로우 전에는 옆에 「팔로우」를 테두리로(2026-12-04 사용자 — 칩은 선물 보내기 위).
// 칩과 옅은 「선물 보내기」를 한 묶음(GiftSendWait 안의 ReadyChipStack)으로 둬서 버튼 폭이 바뀌어도 칩이 따라간다 — 옅은 「선물 보내기」는 GiftSendWait(다른 자리와 같은 부품).
// 크리에이터끼리 선물 닫힘(sendClosed)이면 칩도 옅은 버튼도 없다.

// 버튼 아이콘 — 꾸밈이라 읽지 않는다. 마우스를 올렸을 때의 움직임은 follow-button.module.css(사용자 「버튼 디테일 살려줘」)
function Icon({ d }: { d: string }) {
  return (
    <svg data-icon="line" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const PLUS = "M12 5v14M5 12h14";
const CHECK = "m5 12.5 4.5 4.5L19 7.5";
const CROSS = "M6.5 6.5l11 11m0-11-11 11";

export function ProfileFollowActions({
  creatorId,
  creatorName,
  initialFollowing,
  signedIn,
  canSend = true,
  sendClosed = false,
  receiverVerified,
}: {
  creatorId: string;
  creatorName: string;
  /** 서버가 정한 처음 상태 — true 면 「선물 보내기」 + 「팔로우 중」 */
  initialFollowing: boolean;
  /** false = 로그인 전(「팔로우」가 로그인 링크) */
  signedIn: boolean;
  /** false = 승인 서명 연결 전 — 「선물 보내기」 대신 「승인 수단 등록 전」 배지 */
  canSend?: boolean;
  /** true = 크리에이터끼리 선물을 닫아 둔 동안(creator-gift-open) — 「선물 보내기」도 「승인 수단 등록 전」도 그리지 않고 팔로우만 */
  sendClosed?: boolean;
  /** false = 받는 크리에이터가 채널 인증 전(INV-V22) — 「선물 보내기」를 옅게(누를 수 없음) + 위 칩 「준비 중」 */
  receiverVerified: boolean;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  // 상태가 바뀐 뒤에만 새 버튼 글자가 짧게 나타난다(follow-button 과 같은 효과, design-prompt 12-7) — 처음 그릴 때는 움직이지 않는다
  const [changed, setChanged] = useState(false);
  const lbl = changed ? `${s.lbl} ${s.swapIn}` : s.lbl;
  const { save, saving, isSaving, failText } = useFollowSave(creatorId);
  const unfollowConfirm = useUnfollowConfirm();
  // 상태가 바뀌면 누른 버튼이 사라진다 — 바뀐 뒤 초점을 옮길 자리(팔로우 → 「선물 보내기」, 팔로우 취소 → 「팔로우」)
  const focusNextRef = useRef<"gift" | "follow" | null>(null);
  const giftRef = useRef<HTMLAnchorElement>(null);
  // 인증 전 — 팔로우 뒤 초점은 옅은 「선물 보내기」로(누를 수는 없지만 초점을 받아 칩 「준비 중」을 같이 읽어 준다)
  const waitRef = useRef<HTMLButtonElement>(null);
  const followRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const next = focusNextRef.current;
    if (!next) return;
    focusNextRef.current = null;
    (next === "gift" ? (giftRef.current ?? waitRef.current) : followRef.current)?.focus();
  }, [following]);

  const noSend = sendClosed ? null : <span className={s.noSend}>승인 수단 등록 전</span>;
  // INV-V22: 인증 전이면 팔로우 전·후 모두 옅은 「선물 보내기」 바로 위 가운데에 칩 「준비 중」(GiftSendWait 가 칩과 한 묶음) —
  // 팔로우 전에는 그 옆에 「팔로우」를 테두리 버튼으로(채움 버튼은 하나, 주 버튼은 선물 보내기 — 2026-12-04 사용자). 선물 닫힘이면 칩도 옅은 버튼도 없다
  const unverified = !receiverVerified && !sendClosed;
  const followClass = unverified ? `btn btn--line ${s.follow}` : `btn ${s.follow}`;

  if (!signedIn) {
    return (
      <>
        {unverified ? <GiftSendWait creatorName={creatorName} /> : null}
        <Link className={followClass} href="/login" aria-label={`${creatorName}님 팔로우 — 로그인 필요`}>
          <span className={s.ico}>
            <Icon d={PLUS} />
          </span>
          팔로우
        </Link>
        {canSend || !receiverVerified ? null : noSend}
      </>
    );
  }

  const change = async (next: boolean) => {
    if (!(await save(next))) return;
    focusNextRef.current = next ? "gift" : "follow";
    setFollowing(next);
    setChanged(true);
    // 받는 상태·보내기 자리는 서버가 다시 정한다(쉬는 중이 되었으면 버튼 자리가 안내 한 줄로 바뀐다)
    router.refresh();
  };

  const onFollow = () => void change(true);
  const onUnfollow = () => {
    if (isSaving()) return;
    unfollowConfirm.ask(creatorName, () => void change(false));
  };
  // 저장 중에는 보내기 화면으로 넘어가지 않는다(disabled 대신 aria-disabled — 초점을 잃지 않게)
  const blockWhileSaving = (e: MouseEvent<HTMLAnchorElement>) => {
    if (isSaving()) e.preventDefault();
  };
  const busy = saving ? true : undefined;

  return (
    <>
      {following ? (
        <>
          {unverified ? (
            // 인증 완료의 「선물 보내기」와 같은 모양(.btn · 선물 상자 아이콘)을 옅게 — 누름 처리·링크 없음(aria-disabled 로 초점은 남긴다)
            <GiftSendWait creatorName={creatorName} labelClassName={lbl} buttonRef={waitRef} />
          ) : !receiverVerified ? null : canSend && !sendClosed ? (
          <Link
            ref={giftRef}
            className={`btn ${s.gift}`}
            href={`/gifts/new?creator=${encodeURIComponent(creatorId)}`}
            aria-label={`${creatorName}님 선물 보내기`}
            aria-disabled={busy}
            onClick={blockWhileSaving}
          >
            {/* 빛 줄은 이 칸 안에서만 지나간다 — 버튼 자체에 overflow: hidden 을 걸면 공용 누름 덧칸(44)까지 잘린다 */}
            <span className={s.shine} aria-hidden="true" />
            <GiftIcon />
            <span className={lbl}>선물 보내기</span>
          </Link>
          ) : (
            noSend
          )}
          <button className={`btn btn--line ${s.following}`} type="button" aria-label={`${creatorName}님 팔로우 중`} aria-disabled={busy} aria-busy={busy} onClick={onUnfollow}>
            <span className={s.swap}>
              <Icon d={CHECK} />
              <Icon d={CROSS} />
            </span>
            {/* 마우스를 올리거나 키보드 초점이 오면 「팔로우 취소」로 바뀐다 — 바뀔 글자는 CSS 가 같은 칸에 겹쳐 그려(data-alt) 버튼 폭이 흔들리지 않고,
                버튼 글자(textContent)는 「팔로우 중」 하나로 남는다. 이름은 aria-label 이 맡는다 */}
            <span className={`${lbl} ${s.swapText}`} data-alt="팔로우 취소">
              <span>팔로우 중</span>
            </span>
          </button>
        </>
      ) : (
        <>
          {unverified ? <GiftSendWait creatorName={creatorName} labelClassName={lbl} buttonRef={waitRef} /> : null}
          <button ref={followRef} className={followClass} type="button" aria-label={`${creatorName}님 팔로우`} aria-disabled={busy} aria-busy={busy} onClick={onFollow}>
            <span className={s.ico}>
              <Icon d={PLUS} />
            </span>
            <span className={lbl}>팔로우</span>
          </button>
        </>
      )}
      {!following && !canSend && receiverVerified ? noSend : null}
      {/* 저장 실패 알림 — 늘 같은 칸(읽기 프로그램이 바뀐 글자를 읽는다). 비었을 때는 자리를 차지하지 않고, 실패하면 버튼 묶음 아래 한 줄로 보인다 */}
      <span className={failText ? s.cardNotice : "sr-only"} role="status">
        {failText}
      </span>
      {unfollowConfirm.dialog}
    </>
  );
}
