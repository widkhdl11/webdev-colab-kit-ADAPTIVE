"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import s from "./creator-profile.module.css";

// 진행 중인 선물함 — 폭이 정해진 줄(그림 칸 + 이름·내 신청 뱃지 + 오른쪽 버튼 이름)을 가로로 넘긴다(2026-12-06 사용자 「선물함이 너무 길다 … 여러 개면 넘겨서 보게」).
// 넘김은 같은 페이지 「나에게 온 감사 카드」(my-reply-cards.tsx)와 같다: 줄 폭 288 · 칸 맞춤 · 자동으로 넘어가지 않음(design-prompt 10-4·12-3) · 이전·다음 버튼 44, 끝에서는 그쪽 버튼이 꺼짐 · 손·키보드로도 넘김.
// 넘길 것이 없으면(줄이 다 보이면) 버튼을 그리지 않는다. 줄 전체가 버튼 하나이고, 누르면 상세 창(휴대폰은 아래에서 올라오는 시트 — 사이트 공용 BottomSheet).
// 창 = 그림·이름 → 내 상태 → 설명(있을 때) → 버튼 하나. 닫기 ✕·Esc·바깥 누르기. 신청 입력과 판정은 신청 화면(/gift-boxes/[id])과 서버가 한다.
// 뱃지·버튼은 서버 쪽에서 entities 의 boxEntryOf 로 정해 넘긴다 — 여기서는 그리기만 한다.

export type BoxTileView = { id: string; name: string; description: string | null; badge: string | null; actionLabel: string; href: string };

function Arrow({ d }: { d: string }) {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const BOX_PICTURE = "/images/home/gift-box-small-clear.png";

/**
 * ownerAction — 페이지 주인에게만 빈 줄에 붙는 링크(선물함 목록). 0개일 때만 쓴다.
 */
export function BoxTiles({ boxes, ownerAction = null }: { boxes: readonly BoxTileView[]; ownerAction?: { href: string; label: string } | null }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = boxes.find((b) => b.id === openId) ?? null;
  const trackRef = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const tr = trackRef.current;
    if (!tr) return;
    setEdge({ start: tr.scrollLeft < 2, end: tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 2 });
  }, []);

  // 화면 폭이 바뀌면 다 보이던 줄이 넘치거나 그 반대가 된다 — 줄의 크기가 바뀔 때마다 다시 잰다
  useEffect(() => {
    const tr = trackRef.current;
    measure();
    if (!tr || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(tr);
    return () => ro.disconnect();
  }, [measure, boxes.length]);

  // 끝 쪽 버튼은 aria-disabled 로만 끈다 — disabled 로 끄면 눌러서 끝에 닿은 버튼에서 키보드 초점이 빠진다. 꺼진 쪽은 눌러도 아무 일이 없다
  const go = (dir: 1 | -1) => {
    const tr = trackRef.current;
    if (!tr || (dir === 1 ? edge.end : edge.start)) return;
    const row = tr.querySelector("li");
    const gap = parseFloat(getComputedStyle(tr).columnGap) || 0;
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tr.scrollBy({ left: dir * ((row?.getBoundingClientRect().width ?? tr.clientWidth) + gap), behavior: calm ? "auto" : "smooth" });
  };
  const scrollable = !(edge.start && edge.end);

  return (
    <>
      <div className={s.secHead}>
        <div className={s.boxesHead}>
          <h2 className={s.boxesTitle} id="boxes-h">
            진행 중인 선물함
          </h2>
          <p className={s.boxesNote}>크리에이터가 팬에게 보내는 선물이에요</p>
        </div>
        {scrollable ? (
          <div className={s.secTools}>
            <button type="button" className={s.oarrow} aria-label="이전 선물함" aria-controls="boxes-track" aria-disabled={edge.start} onClick={() => go(-1)}>
              <Arrow d="m15 6-6 6 6 6" />
            </button>
            <button type="button" className={s.oarrow} aria-label="다음 선물함" aria-controls="boxes-track" aria-disabled={edge.end} onClick={() => go(1)}>
              <Arrow d="m9 6 6 6-6 6" />
            </button>
          </div>
        ) : null}
      </div>
      {boxes.length === 0 ? (
        // 빈 줄 — 선물함 줄 하나와 같은 높이·모양(그림 칸 56 + 글)이지만 누르는 칸이 아니라 중립 면(--surface: 빈 목록)
        <div className={s.gempty}>
          <span className={s.gtpic} aria-hidden="true">
            <img src={BOX_PICTURE} alt="" width={428} height={339} />
          </span>
          <p className={s.gemptyText}>진행 중인 선물함이 없어요</p>
          {ownerAction ? (
            <Link className={`btn btn--line ${s.gemptyAct}`} href={ownerAction.href}>
              {ownerAction.label}
            </Link>
          ) : null}
        </div>
      ) : null}
      <ul className={s.gtiles} id="boxes-track" hidden={boxes.length === 0} ref={trackRef} tabIndex={scrollable ? 0 : undefined} aria-label="진행 중인 선물함 목록" onScroll={measure}>
        {boxes.map((b) => (
          <li key={b.id}>
            <button type="button" className={s.gtile} aria-haspopup="dialog" onClick={() => setOpenId(b.id)}>
              <span className={s.gtpic}>
                <img src={BOX_PICTURE} alt="" width={428} height={339} />
              </span>
              <span className={s.gtwho}>
                <span className={s.gtname}>{b.name}</span>
                {b.badge ? <span className={s.gstate}>{b.badge}</span> : null}
              </span>
              {/* 창 안 버튼과 같은 이름(신청 · 신청 보기 · 신청 관리) — 누르면 무엇이 열리는지 줄에서 보인다 */}
              <span className={s.gact}>
                {b.actionLabel}
                <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <BottomSheet
        open={current !== null}
        onClose={() => setOpenId(null)}
        title={
          <span className={s.dlgTitle}>
            <span className={s.dpic} aria-hidden="true">
              <img src={BOX_PICTURE} alt="" width={428} height={339} />
            </span>
            <span className={s.dname}>{current?.name}</span>
          </span>
        }
        meta={current?.badge ? <span className={s.gstate}>{current.badge}</span> : undefined}
      >
        {current ? (
          <div className={s.dlgBody}>
            {current.description ? <p className={s.ddesc}>{current.description}</p> : null}
            <Link className={`btn ${s.dlgAct}`} href={current.href} aria-label={`${current.name} ${current.actionLabel}`}>
              {current.actionLabel}
            </Link>
          </div>
        ) : null}
      </BottomSheet>
    </>
  );
}
