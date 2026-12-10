"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import a from "./admin.module.css";

// 운영자 화면의 페이지 안 확인 창 — 제목 · 본문 · 오류 한 줄 · 「취소」와 실행 버튼. 브라우저 확인 창은 쓰지 않는다.
// 배너 「내리기」 창과 같은 모양(admin.module.css 의 dialog·dlgBody·dlgFoot). open 이 참이면 모달로 열고, 거짓이면 닫는다.
// 처리하는 중(busy)에는 Esc·「취소」로 닫히지 않는다 — 결과를 놓치지 않게. confirmDisabled 면 실행 버튼을 누를 수 없다(입력이 덜 찼을 때).

type Props = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  confirmDisabled?: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ open, title, children, confirmLabel, busyLabel, busy, confirmDisabled = false, error, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const blocked = busy || confirmDisabled;

  return (
    <dialog
      ref={dialog}
      className={a.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) onConfirm();
        }}
      >
        <div className={a.dlgBody}>
          <h2 id={titleId}>{title}</h2>
          {children}
          <div role="status">
            {error && (
              <p className={a.errorLine}>
                <span className={a.errorMark} aria-hidden="true">
                  !
                </span>
                {error}
              </p>
            )}
          </div>
        </div>
        <div className={a.dlgFoot}>
          <button type="button" className={`${a.btn} ${a.btnLine}`} onClick={() => !busy && onClose()} aria-disabled={busy}>
            취소
          </button>
          <button type="submit" className={`${a.btn} ${a.btnInk}`} aria-disabled={blocked}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
