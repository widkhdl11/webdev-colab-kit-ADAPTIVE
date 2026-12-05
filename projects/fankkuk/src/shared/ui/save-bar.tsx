"use client";

import { useEffect, useRef } from "react";
import panel from "./settings-panel.module.css";

// 저장 줄 — 설정·수정 화면(design-prompt 2-21의 4)·9-5의 4), 시안 profile-edit-20261205-v3 의 「시안과 다르게 하는 것」).
// 저장하지 않은 변경이 있을 때만 보인다(show). 줄에는 되돌리기·저장 둘만 — 「보조 → 주」 순서(2-22), 되돌리기는 밑줄 글자(1-3).
// 저장에 성공하면 줄이 닫히고 그 자리에 결과 한 줄 「저장되었습니다.」가 다음 변경 전까지 남는다(saved). 실패하면 줄과 오류가 그대로 보인다.
// 결과 한 줄의 알림 자리(role=status)는 늘 두고 안의 글자만 바꾼다 — 화면 낭독기가 결과를 읽는다.
// 저장에 성공해 줄이 사라지면 초점을 결과 한 줄로 옮긴다 — 누른 「저장」이 사라져 초점이 화면 맨 앞(body)으로 날아가지 않게(2026-12-06 ux 리뷰).

export const SAVED_TEXT = "저장되었습니다.";

export type SaveBarProps = {
  /** 알림 줄 id 앞부분 — 결과 한 줄은 `${id}-msg`, 오류는 `${id}-err` */
  id: string;
  show: boolean;
  saving: boolean;
  error: string | null;
  /** 막 저장한 값 그대로인가 — 결과 한 줄을 남긴다 */
  saved: boolean;
  onRevert: () => void;
  /** 저장 — 없으면 「저장」은 둘러싼 form 을 제출한다(엔터로도 저장) */
  onSave?: () => void;
};

export function SaveBar({ id, show, saving, error, saved, onRevert, onSave }: SaveBarProps) {
  const open = show || saving || error !== null;
  const msgRef = useRef<HTMLParagraphElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open && saved) msgRef.current?.focus();
    wasOpen.current = open;
  }, [open, saved]);
  return (
    <>
      {open ? (
        <div className={panel.bar} data-save-bar="">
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
