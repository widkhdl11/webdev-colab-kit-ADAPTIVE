"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GiftSendWait } from "./gift-ready-wait";
import { useFollowSave } from "./use-follow-save";

// 「팔로우하고 선물 보내기」 — 팔로우한 크리에이터에게만 보낼 수 있어서(session-login INV-L9) 팔로우하지 않은 사람에게 보이는 버튼.
// 누르면 팔로우를 저장하고 그 사람을 미리 고른 선물 보내기로 간다. 손님은 팔로우할 수 없으니 로그인으로 간다.
// 저장에 실패하면 이동하지 않고 알린다(저장·실패 처리는 useFollowSave). 보낼 수 있는지는 등록 때 서버·DB 가 다시 판정한다.
// receiverVerified=false(받는 크리에이터가 채널 인증 전 — creator-verification INV-V22): 보낼 수 없으니 버튼은 「팔로우」이고, 저장해도 보내기 화면으로
// 넘기지 않고 지금 화면을 다시 그린다(서버가 선물 보내기 자리를 정한다). 옅은 「선물 보내기」 + 그 위 칩 「준비 중」(GiftSendWait)을 먼저 두고 「팔로우」는 옆 테두리 — 공개 페이지와 같은 배치.

export function FollowThenSend({
  creatorId,
  creatorName,
  signedIn,
  className = "btn",
  receiverVerified,
}: {
  creatorId: string;
  creatorName: string;
  signedIn: boolean;
  className?: string;
  /** false = 받는 크리에이터가 채널 인증 전(INV-V22) — 팔로우만 하고 보내기 화면으로 넘기지 않는다 */
  receiverVerified: boolean;
}) {
  const router = useRouter();
  const { save, failText } = useFollowSave(creatorId);
  // INV-V22: 인증 전 크리에이터를 팔로우하면 같은 자리를 곧바로 옅은 「선물 보내기」로 바꾸고 초점을 옮긴다 — 화면을 다시 그리는 동안 초점이 사라지지 않게
  const [followedWait, setFollowedWait] = useState(false);
  const waitRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (followedWait) waitRef.current?.focus();
  }, [followedWait]);
  const text = receiverVerified ? "팔로우하고 선물 보내기" : "팔로우";
  const label = `${creatorName}님 ${text}`;
  // INV-V22: 인증 전이면 칩 「준비 중」은 옅은 「선물 보내기」 위(GiftSendWait 가 칩과 한 묶음), 「팔로우」는 그 옆 테두리 버튼 —
  // 공개 페이지와 같은 배치(2026-12-04 사용자 「팔로우 말고 선물 보내기 버튼 위에 준비중 배지」). 인증 완료면 버튼 하나만
  const followClass = receiverVerified ? className : `${className} btn--line`;
  const wait = receiverVerified ? null : <GiftSendWait creatorName={creatorName} className={className} />;

  if (!signedIn) {
    return (
      <>
        {wait}
        <Link className={followClass} href="/login" aria-label={`${label} — 로그인 필요`}>
          {text}
        </Link>
      </>
    );
  }

  const go = async () => {
    if (!(await save(true))) return;
    if (receiverVerified) {
      router.push(`/gifts/new?creator=${encodeURIComponent(creatorId)}`);
      return;
    }
    setFollowedWait(true);
    router.refresh();
  };

  if (followedWait) return <GiftSendWait creatorName={creatorName} className={className} buttonRef={waitRef} />;

  return (
    <>
      {wait}
      <button className={followClass} type="button" aria-label={label} onClick={() => void go()}>
        {text}
      </button>
      <span className="sr-only" role="status">
        {failText}
      </span>
    </>
  );
}
