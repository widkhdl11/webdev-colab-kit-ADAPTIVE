"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import a from "@/shared/ui/admin.module.css";
import { postWithdraw } from "../api/post-withdraw-client";

// 회원 상세의 「회원 탈퇴 처리」 버튼 + 확인 창 (member-admin INV-MA5 · my-account INV-A15). 대표 화면에만 그린다(부르는 쪽이 고른다 — 최종 판정은 DB).
// 1:1 문의 화면의 탈퇴 칸과 같은 요청(/api/admin/accounts/withdraw)을 그 회원의 아이디로 보낸다 — 같은 판정·같은 거부 조건·같은 기록.
// 처리되면 그 회원의 상세는 더 열리지 않으므로(INV-MA4) 회원 목록의 「탈퇴」 탭으로 간다.

type Props = { loginId: string; name: string };

export function WithdrawMemberButton({ loginId, name }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = `withdraw-${loginId}-title`;
  const errorId = `withdraw-${loginId}-error`;

  function open() {
    setError(null);
    dialog.current?.showModal();
  }

  function close() {
    if (busy) return;
    dialog.current?.close();
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    const outcome = await postWithdraw({ loginId });
    setBusy(false);
    if (outcome.kind === "failed") {
      setError(outcome.message);
      return;
    }
    dialog.current?.close();
    router.replace("/admin/members?view=withdrawn");
  }

  return (
    <>
      <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnLine}`} onClick={open}>
        회원 탈퇴 처리
      </button>
      <dialog ref={dialog} className={a.dialog} aria-labelledby={titleId} aria-describedby={error ? errorId : undefined} onCancel={(e) => busy && e.preventDefault()}>
        <div className={a.dlgBody}>
          <h2 id={titleId}>
            {name}({loginId}) 계정을 탈퇴 처리할까요?
          </h2>
          <p>되돌릴 수 없어요.</p>
          {error && (
            <p className={a.errorLine} id={errorId} role="alert">
              <span className={a.errorMark} aria-hidden="true">
                !
              </span>
              {error}
            </p>
          )}
        </div>
        <div className={a.dlgFoot}>
          <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnLine}`} aria-disabled={busy} onClick={close}>
            취소
          </button>
          <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnInk}`} aria-disabled={busy} onClick={confirm}>
            {busy ? "처리하는 중…" : "탈퇴 처리"}
          </button>
        </div>
      </dialog>
    </>
  );
}
