"use client";

import { useEffect, useRef, useState } from "react";
import panel from "./settings-panel.module.css";

// 저장 줄 — 설정·수정 화면(design-prompt 2-21의 4)·9-5의 4), 시안 profile-edit-20261205-v3 의 「시안과 다르게 하는 것」).
// 저장하지 않은 변경이 있을 때만 보인다(show). 줄에는 되돌리기·저장 둘만 — 「보조 → 주」 순서(2-22), 되돌리기는 밑줄 글자(1-3).
// 저장에 성공하면 줄이 닫히고 그 자리에 결과 한 줄 「저장되었습니다.」가 다음 변경 전까지 남는다(saved). 실패하면 줄과 오류가 그대로 보인다.
// 결과 한 줄의 알림 자리(role=status)는 늘 두고 안의 글자만 바꾼다 — 화면 낭독기가 결과를 읽는다.
// 저장에 성공해 줄이 사라지면 초점을 결과 한 줄로 옮긴다 — 누른 「저장」이 사라져 초점이 화면 맨 앞(body)으로 날아가지 않게(2026-12-06 ux 리뷰).
// 「되돌리기」를 눌러 줄이 사라질 때도 그 버튼과 함께 초점을 잃으므로 같은 자리(결과 줄 자리)로 옮긴다. 값을 손으로 원래대로 돌려 줄이 닫히면
// 초점은 치던 칸에 그대로 둔다 — 옮기면 그 뒤 치는 글자가 칸에 들어가지 않는다(2026-12-06 팬 계정 설정 code·ux 리뷰).
// 줄이 화면 아래에 붙어 있을 때 초점이 간 칸이 줄에 가려지면 그 칸이 줄 위로 보이게 화면을 올린다 — 스위치를 눌러 줄이 나타나면
// 방금 누른 줄을 줄이 덮었다(2026-12-06 실측, 1440 「이메일 알림」). 제자리에 있는 줄은 다른 칸과 겹치지 않아 아무 일도 없다.
// 줄이 화면 아래에 붙어 있는 동안 data-stuck 을 단다 — 회색 바탕 화면은 붙었을 때만 그림자로 층을 나눈다(design-prompt 16-2의 5)).
// 제자리에서는 흰 면만으로 바탕과 갈리므로 그림자까지 겹치지 않는다(2026-12-06 ui 리뷰).

/** 가려진 칸을 올릴 때 칸 아래와 저장 줄 사이에 남기는 간격 — --space-4 */
const CLEAR_GAP = 16;

export const SAVED_TEXT = "저장되었습니다.";

export type SaveBarProps = {
  /** 알림 줄 id 앞부분 — 결과 한 줄은 `${id}-msg`, 오류는 `${id}-err` */
  id: string;
  show: boolean;
  saving: boolean;
  error: string | null;
  /** 저장에 성공한 뒤 아직 한 번도 바꾸지 않았는가 — 결과 한 줄을 남긴다(useSaveLine 의 saved) */
  saved: boolean;
  onRevert: () => void;
  /** 저장 — 없으면 「저장」은 둘러싼 form 을 제출한다(엔터로도 저장) */
  onSave?: () => void;
};

export function SaveBar({ id, show, saving, error, saved, onRevert, onSave }: SaveBarProps) {
  const open = show || saving || error !== null;
  const msgRef = useRef<HTMLParagraphElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) {
      const lost = document.activeElement === null || document.activeElement === document.body;
      if (saved || lost) msgRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open, saved]);
  useEffect(() => {
    if (!open) return;
    const keepClear = () => {
      const bar = barRef.current;
      const el = document.activeElement;
      if (!bar || !(el instanceof HTMLElement) || bar.contains(el)) return;
      const b = bar.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      // 같은 세로 칸(옆 메뉴 등은 빼고)에서 칸이 줄과 실제로 겹칠 때만 — 제자리의 줄과 겹치는 칸은 없다
      const overlaps = r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom;
      if (overlaps) window.scrollBy(0, r.bottom - b.top + CLEAR_GAP);
    };
    // 탭으로 옮길 때는 브라우저가 초점 간 칸을 화면 안으로 옮긴 뒤에 잰다
    const onFocus = () => requestAnimationFrame(keepClear);
    keepClear();
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, [open]);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const bar = barRef.current;
      if (!bar) return;
      // 붙은 줄의 아래 끝은 화면 아래에서 sticky 의 bottom 만큼 위에 멈춰 있다. 제자리에 있으면 그보다 위다
      const offset = parseFloat(getComputedStyle(bar).bottom) || 0;
      setStuck(bar.getBoundingClientRect().bottom >= window.innerHeight - offset - 1);
    };
    const onMove = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onMove);
      window.removeEventListener("resize", onMove);
      setStuck(false);
    };
  }, [open]);
  return (
    <>
      {open ? (
        <div className={panel.bar} data-save-bar="" data-stuck={stuck ? "" : undefined} ref={barRef}>
          {error ? (
            <p className={`${panel.msg} ${panel.bad}`} role="alert" id={`${id}-err`}>
              {error}
            </p>
          ) : null}
          <div className={panel.barBtns}>
            <button className="btn btn--text" type="button" aria-disabled={saving} onClick={saving ? undefined : onRevert}>
              되돌리기
            </button>
            <button className="btn" type={onSave ? "button" : "submit"} aria-disabled={saving} aria-busy={saving} onClick={onSave && !saving ? onSave : undefined}>
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      ) : null}
      <p className={`${panel.msg} ${panel.ok} ${panel.saved}`} role="status" id={`${id}-msg`} ref={msgRef} tabIndex={-1}>
        {saved && !open ? SAVED_TEXT : null}
      </p>
    </>
  );
}
