"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useBackdropPress } from "./backdrop-press";
import b from "./bottom-sheet.module.css";

// 확인 창. 767px 이하는 화면 아래에서 올라오고, 768px 이상은 가운데 뜬다(시안 v4 creator-requests·creator-settings).
// 브라우저 기본 <dialog> 의 모달 모드를 써서 포커스가 창 안에 머물고 Esc 로 닫힌다.
// busy(서버에 보내는 중)이면 Esc·덮개·닫기 버튼으로 닫지 않는다 — 결과를 놓치지 않게. 브라우저가 그래도 닫으면(두 번째 Esc 등)
// close 이벤트로 onClose 가 불려 부르는 쪽 상태도 닫힘이 된다(열림으로 남지 않는다).
// 닫기 버튼·덮개는 창을 닫기만 하고(dialog.close()), onClose 는 close 이벤트로만 부른다. 닫히면 — 부르는 쪽이 open 을 내리거나 창을 통째로 지워도 —
// 창을 열 때 포커스가 있던 요소(연 버튼)로 포커스를 돌린다. 지운 창 안에 있던 포커스가 문서 맨 처음으로 사라지지 않게.
export function BottomSheet({
  open,
  title,
  meta,
  busy = false,
  centered = false,
  wide = false,
  onClose,
  children,
}: {
  open: boolean;
  title: ReactNode;
  /** 제목 아래 작은 글씨 한 줄(시안 .dlg-h .meta) — 없으면 그리지 않는다 */
  meta?: ReactNode;
  /** 처리 중 — 이 동안 Esc·덮개·닫기 버튼으로 닫지 않는다 */
  busy?: boolean;
  /** 짧은 확인 창·결과 하나만 남은 창(design-prompt 2-17) — 제목과 본문 글자를 가운데로. 버튼 줄은 부르는 쪽이 폭 전체로 둔다(2-21 의 6·8) */
  centered?: boolean;
  /** 그림을 크게 보여 주는 창 — 768px 이상에서 폭을 넓힌다(기본 480). 767px 이하는 그대로 화면 폭 */
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  /** 창을 열 때 포커스가 있던 요소 — 닫히면 여기로 돌린다 */
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const active = dialog.ownerDocument.activeElement;
      openerRef.current = active instanceof HTMLElement && active !== dialog.ownerDocument.body ? active : null;
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // 부르는 쪽이 창을 통째로 지울 때(열림 상태로 조건부 렌더) — 창이 문서에서 빠진 뒤 포커스를 돌린다.
  // 여기서 dialog.close() 를 부르지 않는다: 개발 모드의 두 번 실행(마운트 → 정리 → 다시 마운트)에서 close 이벤트가 onClose 를 불러 막 연 창이 닫힌다.
  // 문서에 그대로 붙어 있으면(두 번 실행의 정리) 아무것도 하지 않는다.
  useEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog && !dialog.isConnected) restoreFocus(openerRef);
    };
  }, []);

  const closeSheet = () => ref.current?.close();
  // 덮개를 누르면 닫는다 — 안에서 끌다 덮개 위에서 뗀 것은 빼고(backdrop-press)
  const backdrop = useBackdropPress<HTMLDialogElement>(() => {
    if (!busy) closeSheet();
  });

  return (
    <dialog
      ref={ref}
      className={[b.sheet, centered ? b.centered : "", wide ? b.wide : ""].filter(Boolean).join(" ")}
      aria-labelledby={titleId}
      onClose={(e) => {
        // 창 안에 겹쳐 연 다른 창(주소 검색 등)이 닫힐 때의 이벤트도 React 가 여기로 올려 보낸다 — 이 창 자신이 닫힐 때만 처리한다(2026-11-14)
        if (e.target !== e.currentTarget) return;
        restoreFocus(openerRef);
        onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // 안에 겹쳐 연 창의 Esc 는 그 창의 일이다
        if (busy) e.preventDefault(); // 처리 중 Esc 는 닫지 않는다
      }}
      {...backdrop}
    >
      <div className={b.body}>
        <span className={b.grip} aria-hidden="true" />
        <div className={b.head}>
          <div>
            <h2 id={titleId} className={b.title}>
              {title}
            </h2>
            {meta ? <p className={`t-meta ${b.meta}`}>{meta}</p> : null}
          </div>
          <button className={b.close} type="button" aria-label="닫기" disabled={busy} onClick={closeSheet}>
            <svg data-icon="line" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="m4 4 12 12M16 4 4 16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function restoreFocus(opener: { current: HTMLElement | null }): void {
  const el = opener.current;
  opener.current = null;
  if (el && el.isConnected) el.focus();
}
