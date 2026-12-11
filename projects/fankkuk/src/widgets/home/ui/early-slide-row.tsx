"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { foldCell, foldColumns, slidePages } from "../model/early-board";
import s from "./early-creator-board.module.css";

// 초기 크리에이터 판의 카드 줄 — 옆으로 넘기는 한 줄(2026-12-10 사용자 「초기크리용 카드 재디자인, 슬라이드 추가」, 시안 home-redesign-20261210 1안).
// · 이전·다음 단추는 한 화면(보이는 장수)씩 옮기고, 가운데 「현재 / 전체」 쪽 수. 끝에 닿은 쪽 단추는 누를 수 없음(aria-disabled)
// · 「펼치기」를 누르면 한 쪽에 4줄인 격자로 펴지고, 같은 이전·다음 단추로 쪽을 넘긴다(2026-12-11 사용자 「펼치기할땐 4행, 화살표로 페이지 넘기는 식 — 50명이 한 쪽에 다 나오면 너무 길다」)
// · 한 화면에 다 들어가면 넘김 단추·펼치기 없음
// 카드(li)는 서버가 그린 그대로 받는다.

function reduceMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Chevron({ dir }: { dir: "prev" | "next" }) {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={dir === "prev" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

export function EarlySlideRow({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null);
  const [all, setAll] = useState(false);
  const [page, setPage] = useState({ cur: 1, tot: 1, step: 0 });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const items = Array.from(el.children) as HTMLElement[];
    const cs = getComputedStyle(el);
    // 펼친 격자의 한 줄 칸 수는 CSS(--per)가 정한다 — 읽지 못하면 2
    const per = Math.max(1, parseInt(cs.getPropertyValue?.("--per") ?? "", 10) || 2);
    items.forEach((li, i) => {
      const cell = all ? foldCell(i, per) : null;
      li.style.gridRow = cell ? String(cell.row) : "";
      li.style.gridColumn = cell ? String(cell.col) : "";
    });
    const first = items[0];
    const gap = parseFloat(cs.columnGap) || 0;
    const view = el.clientWidth;
    const next = slidePages({
      count: all ? foldColumns(items.length, per) : items.length,
      // 펼친 격자의 칸 폭은 잰 값이 아니라 한 줄 칸 수에서 구한다 — 한 쪽이 정확히 per 칸이다
      cardWidth: all ? (view - gap * (per - 1)) / per : first ? first.getBoundingClientRect().width : 0,
      gap,
      viewWidth: view,
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
    });
    setPage((prev) => (prev.cur === next.cur && prev.tot === next.tot && prev.step === next.step ? prev : next));
  }, [all]);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    measure();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro?.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure]);

  const go = (dir: -1 | 1) => {
    const el = row.current;
    if (!el) return;
    if ((dir < 0 && page.cur <= 1) || (dir > 0 && page.cur >= page.tot)) return;
    el.scrollBy({ left: dir * page.step, behavior: reduceMotion() ? "auto" : "smooth" });
  };

  const toggle = () => {
    const el = row.current;
    el?.scrollTo({ left: 0, top: 0, behavior: "auto" });
    setAll((v) => !v);
  };

  const many = page.tot > 1;
  return (
    <>
      <ul ref={row} id={id} className={s.row} aria-label={label} data-all={all ? "" : undefined}>
        {children}
      </ul>
      {many || all ? (
        <div className={s.foot}>
          {many ? (
            <div className={s.nav} data-early-nav="">
              <button type="button" className={s.arrow} aria-label="이전 초기 크리에이터" aria-controls={id} aria-disabled={page.cur <= 1} onClick={() => go(-1)}>
                <Chevron dir="prev" />
              </button>
              <span className={s.pager} aria-live="polite">
                <b>{page.cur}</b> / {page.tot}
              </span>
              <button type="button" className={s.arrow} aria-label="다음 초기 크리에이터" aria-controls={id} aria-disabled={page.cur >= page.tot} onClick={() => go(1)}>
                <Chevron dir="next" />
              </button>
            </div>
          ) : null}
          <button type="button" className={s.fold} aria-controls={id} aria-expanded={all} onClick={toggle}>
            {all ? "접기" : "펼치기"}
          </button>
        </div>
      ) : null}
    </>
  );
}
