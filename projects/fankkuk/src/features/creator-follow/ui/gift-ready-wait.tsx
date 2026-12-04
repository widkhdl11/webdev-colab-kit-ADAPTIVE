"use client";

import { useId, type ReactNode, type Ref } from "react";
import s from "./follow-button.module.css";

// 받는 크리에이터가 채널 인증 전일 때(creator-verification INV-V22, UX 명세 handle.md 2026-12-04 `unverified`, 시안 channel-verify-gift-gate-20261204 C안)
// 선물 보내기 자리의 칩 「준비 중」 묶음과 옅은 「선물 보내기」 — 공개 페이지 버튼 묶음(ProfileFollowActions)·함께한 시간의 다음 기념일 칸·
// 「팔로우하고 선물 보내기」(FollowThenSend)가 모두 이 부품을 쓴다(모양을 한 곳에서).

/** 선물 상자 아이콘 — 꾸밈이라 읽지 않는다. 뚜껑(리본 포함)과 몸통을 나눠 그린다. 마우스를 올리면 뚜껑만 2px 열린다(follow-button.module.css .lid) */
export function GiftIcon() {
  return (
    <svg data-icon="line" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <g className={s.lid}>
        <path d="M3 9h18v4H3z" />
        <path d="M12 9c-2-4-6-4-6-1s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z" />
      </g>
      <path d="M5 13v8h14v-8M12 9v12" />
    </svg>
  );
}

/** 칩 「준비 중」을 그 자리 버튼 바로 위 가운데에 — 칩과 버튼을 한 묶음으로 둬서 버튼 폭이 바뀌어도 칩이 따라간다. 버튼은 칩 id 로 설명을 붙인다 */
export function ReadyChipStack({ children }: { children: (chipId: string) => ReactNode }) {
  const chipId = useId();
  return (
    <span className={s.giftStack} data-gift-stack="">
      <span className={s.readyChip} id={chipId} data-send-chip="">
        준비 중
      </span>
      {children(chipId)}
    </span>
  );
}

/**
 * 팔로우 중인데 인증 전 — 인증 완료의 「선물 보내기」와 같은 자리·모양(선물 상자 아이콘 포함)을 옅게(누를 수 없음, 보내기 화면 링크 없음).
 * 초점은 받아 칩을 같이 읽어 준다. buttonRef 는 팔로우 직후 초점을 옮길 때, labelClassName 은 상태가 바뀐 뒤 글자가 나타나는 효과에 쓴다
 */
export function GiftSendWait({
  creatorName,
  className = "btn",
  labelClassName,
  buttonRef,
}: {
  creatorName: string;
  className?: string;
  labelClassName?: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <ReadyChipStack>
      {(chipId) => (
        <button ref={buttonRef} className={`${className} ${s.giftWait}`} type="button" aria-disabled="true" aria-label={`${creatorName}님 선물 보내기`} aria-describedby={chipId}>
          <GiftIcon />
          <span className={labelClassName}>선물 보내기</span>
        </button>
      )}
    </ReadyChipStack>
  );
}
