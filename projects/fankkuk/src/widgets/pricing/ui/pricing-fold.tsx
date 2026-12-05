"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import s from "./pricing.module.css";

// 요금 안내의 「크리에이터 요금 안내」 펼치기 — 시안 pricing-editorial-20261205/page.js 를 옮겼다.
// 처음에는 접혀 있고(기본 화면은 크리에이터에게 보내는 팬 요금), 버튼을 누르면 팬 요금 아래에 펼치고 제목으로 초점을 옮긴다.
// 닫기 버튼이나 Escape 로 닫으면 초점을 원래 버튼으로 돌린다. 계산기·결제 기능은 없다.

type Props = { opening: ReactNode; fanBody: ReactNode; creatorBody: ReactNode };

export function PricingFold({ opening, fanBody, creatorBody }: Props) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const show = () => {
    setOpen(true);
    // 펼친 판이 그려진 다음 프레임에 초점·스크롤을 옮긴다
    requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
      panelRef.current?.scrollIntoView({ block: "start" });
    });
  };
  const hide = () => {
    setOpen(false);
    toggleRef.current?.focus({ preventScroll: true });
    toggleRef.current?.scrollIntoView({ block: "center" });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    hide();
  };

  return (
    <>
      <section className={s.fan} aria-labelledby="pricing-title">
        {opening}
        <div className={s.sectionHead}>
          <div>
            <h2>크리에이터에게 보내기</h2>
            <p>상자 1개 기준</p>
          </div>
          <button
            ref={toggleRef}
            type="button"
            className={`btn btn--line btn--sm ${s.foldToggle}`}
            aria-expanded={open}
            aria-controls="creator-pricing"
            onClick={() => (open ? hide() : show())}
          >
            크리에이터 요금 안내
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </button>
        </div>
        {fanBody}
      </section>

      <section ref={panelRef} id="creator-pricing" className={s.creator} aria-labelledby="creator-title" hidden={!open} onKeyDown={onKeyDown}>
        <div className={s.creatorHead}>
          <div>
            <p className={s.eyebrow}>크리에이터 요금 안내</p>
            <h2 id="creator-title" ref={titleRef} tabIndex={-1}>
              팬에게 보내기
            </h2>
            <p>
              선물함으로 신청을 받고,
              <br />
              팬마다 나눠 보내는 비용입니다.
            </p>
          </div>
          <img src="/images/fan-send/packed-parcels.svg" width={360} height={280} alt="작은 선물 여러 개를 큰 상자에 모아 담은 모습" />
          <button type="button" className={s.close} aria-label="크리에이터 요금 안내 닫기" onClick={hide}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {creatorBody}
      </section>
    </>
  );
}
