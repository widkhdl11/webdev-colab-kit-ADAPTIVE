"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { foldMetrics, type FoldMetrics } from "../model/early-board";
import s from "./early-creator-board.module.css";

// 초기 크리에이터 판의 카드 줄 — 옆으로 넘기지 않고 칸에 맞춰 줄을 바꿔 쌓는다(home.md 요소 5, 2026-12-07 댓글 「슬라이드 말고 펼치기로」).
// · 접힘: 첫 줄 + 둘째 줄 윗부분 56px, 아래 64px 흐림. 둘째 줄부터는 inert — 탭 키가 가려진 카드로 들어가지 않는다
// · 펼침: 두 줄 반(화면 높이 80% 이하) 안에서 세로 스크롤. 안쪽 끝까지 내리면 페이지가 이어서 내려간다(2026-12-09 — 시안의 「새지 않게 막기」는 접힌 판 위에서 페이지까지 멈춰서 뺐다). 맨 아래면 흐림 없음
// · 접기: 안쪽 스크롤을 맨 위로, 단추가 화면 위로 사라졌으면 판 머리로 돌아온다
// · 한 줄에 다 들어가면 단추·흐림 없음. 넘기는 줄이 아니라 「캐러셀」 표시는 달지 않는다
// 카드(li)는 서버가 그린 그대로 받는다 — 카드 부품은 다른 화면과 같다.

function reduceMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function EarlyFoldRow({ id, label, boardId, children }: { id: string; label: string; boardId: string; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [m, setM] = useState<FoldMetrics>({ fits: true });
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const items = Array.from(el.children) as HTMLElement[];
    setM(foldMetrics(items.map((li) => li.offsetTop), window.innerHeight));
    setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  // 접힘에서 둘째 줄부터 inert. 카드는 서버가 그린 자식이라 DOM 에 직접 건다(React 가 다시 그리지 않는 노드)
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    Array.from(el.children).forEach((li, i) => {
      li.toggleAttribute("inert", !m.fits && !open && i >= m.secondIndex);
    });
  }, [m, open]);

  const toggle = () => {
    const next = !open;
    const el = row.current;
    if (!next && el && !m.fits) {
      // 접으면 줄이 m.shut 까지 줄어 단추가 그만큼 올라간다. 높이는 0.4초에 걸쳐 줄어들어 다시 그린 뒤에 재면 아직 제자리라,
      // 줄어들 양으로 접힌 뒤 단추 자리를 미리 셈해 화면 위로 사라질 거면 판 머리로 돌아온다
      const shrink = el.getBoundingClientRect().height - m.shut;
      const top = btn.current?.getBoundingClientRect().top;
      if (top !== undefined && top - shrink < 0) document.getElementById(boardId)?.scrollIntoView({ block: "start", behavior: reduceMotion() ? "auto" : "smooth" });
      el.scrollTo({ top: 0, behavior: "auto" });
    }
    setOpen(next);
  };

  const height = m.fits ? undefined : open ? m.open : m.shut;
  return (
    <>
      <ul
        ref={row}
        id={id}
        className={s.row}
        aria-label={label}
        style={height === undefined ? undefined : { maxHeight: `${height}px` }}
        data-fold={m.fits ? undefined : open ? "open" : "shut"}
        data-end={atEnd ? "" : undefined}
      >
        {children}
      </ul>
      {m.fits ? null : (
        <button ref={btn} type="button" className={`btn btn--line ${s.fold}`} aria-controls={id} aria-expanded={open} onClick={toggle}>
          <span>{open ? "접기" : "펼치기"}</span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      )}
    </>
  );
}
