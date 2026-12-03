"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SUSPENSION_GROUND_LABEL, SUSPENSION_GROUNDS, SUSPENSION_REASON_MAX, type SuspensionGround } from "@/entities/member/model/suspension";
import { isStaleFailure } from "@/shared/lib/http/post-json-client";
import { charCount } from "@/shared/lib/validation/char-count";
import a from "@/shared/ui/admin.module.css";
import { postSuspend, postUnsuspend } from "../api/post-suspend-client";

// 회원 상세의 「이용 정지」·「정지 해제」 버튼 + 확인 창 (member-suspension INV-MS1·MS7·MS10). 대표 화면에만 그린다(부르는 쪽이 고른다 — 최종 판정은 DB).
// 모양은 채널 확인 반려 창(admin-creator-verify DecisionDialog)과 같다. 정지는 약관 제16조 세 사유 중 하나 + 사유 글(필수), 해제는 사유 글(필수).
// 사유 글은 정지된 회원이 로그인할 때 그대로 보인다(INV-MS8). 처리 중에는 창을 닫을 수 없다.

type Props = { memberId: string; name: string; mode: "suspend" | "unsuspend"; returnFocusId: string; onDone: (text: string) => void };

export function SuspensionDialog({ memberId, name, mode, returnFocusId, onDone }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [ground, setGround] = useState<SuspensionGround | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idBase = `${mode}-${memberId}`;
  const titleId = `${idBase}-title`;
  const reasonId = `${idBase}-reason`;
  const errorId = `${idBase}-error`;
  const count = charCount(reason.trim());
  const tooLong = count > SUSPENSION_REASON_MAX;
  const suspend = mode === "suspend";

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
    if (suspend && ground === null) {
      setError("정지 사유를 하나 골라 주세요.");
      return;
    }
    if (count === 0 || tooLong) {
      setError(`사유를 1~${SUSPENSION_REASON_MAX}자로 써 주세요.`);
      return;
    }
    setBusy(true);
    setError(null);
    const outcome = suspend && ground !== null ? await postSuspend({ memberId, ground, reason }) : await postUnsuspend({ memberId, reason });
    setBusy(false);
    if (outcome.kind === "ok") {
      dialog.current?.close();
      setGround(null);
      setReason("");
      onDone(suspend ? `${name}님을 이용 정지했어요.` : `${name}님의 이용 정지를 해제했어요.`);
      document.getElementById(returnFocusId)?.focus();
      router.refresh();
      return;
    }
    setError(outcome.message);
    if (isStaleFailure(outcome)) router.refresh();
  }

  return (
    <>
      <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnLine}`} onClick={open}>
        {suspend ? "이용 정지" : "정지 해제"}
      </button>
      <dialog ref={dialog} className={a.dialog} aria-labelledby={titleId} onCancel={(e) => busy && e.preventDefault()}>
        <form style={{ display: "contents" }} noValidate onSubmit={(e) => e.preventDefault()}>
          <div className={a.dlgBody}>
            <h2 id={titleId}>{suspend ? `${name}님을 이용 정지할까요?` : `${name}님의 이용 정지를 해제할까요?`}</h2>
            {suspend && <p>로그인이 막히고, 지금 로그인돼 있어도 끊겨요. 진행 중인 선물은 그대로예요.</p>}
            {suspend && (
              <fieldset className={a.field} style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className={a.fieldLabel}>정지 사유 (약관 제16조)</legend>
                {SUSPENSION_GROUNDS.map((g) => (
                  <label key={g} className={a.check}>
                    <input type="radio" name={`${idBase}-ground`} value={g} checked={ground === g} onChange={() => setGround(g)} />
                    {SUSPENSION_GROUND_LABEL[g]}
                  </label>
                ))}
              </fieldset>
            )}
            <div className={a.field}>
              <label htmlFor={reasonId}>{suspend ? "사유 (회원이 로그인할 때 그대로 보여요)" : "해제 사유"}</label>
              <textarea
                id={reasonId}
                className={a.textarea}
                style={{ minHeight: 80 }}
                aria-describedby={error ? `${reasonId}-count ${errorId}` : `${reasonId}-count`}
                aria-invalid={tooLong}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError(null);
                }}
              />
              <span className={a.count} id={`${reasonId}-count`}>
                {count} / {SUSPENSION_REASON_MAX}
              </span>
            </div>
            <div role="status">
              {error && (
                <p className={a.errorLine} id={errorId}>
                  <span className={a.errorMark} aria-hidden="true">
                    !
                  </span>
                  {error}
                </p>
              )}
            </div>
          </div>
          <div className={a.dlgFoot}>
            <button type="button" className={`${a.btn} ${a.btnLine}`} onClick={close} aria-disabled={busy}>
              닫기
            </button>
            <button type="button" className={`${a.btn} ${a.btnInk}`} onClick={confirm} aria-disabled={busy}>
              {busy ? "처리하는 중…" : suspend ? "이용 정지" : "정지 해제"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
