"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { postOffice } from "@/entities/parcel/api/post-office-client";
import { charCount } from "@/shared/lib/validation/char-count";
import { formatDateTime } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import type { GiftBoxCurrentCarton } from "../model/gift-box-invoices";
import { INVOICE_REASON_MAX, type GiftBoxInvoiceWrite } from "../model/manage-gift-box-invoice";

// 결제 요청 취소 버튼 + 확인 창, 멈춘 선물함의 착불 고치기·다시 보내기 (revgift-box INV-GB29, docs/ux/pages/admin-gift-box-invoices.md).
// 대표에게만 그린다. 금액을 넣는 칸은 없다 — 취소·착불·다시 보내기 뒤 금액은 서버가 계산한다. 판정(대표·상태·결제 시작 여부)은 DB 가 한다.

const post = (w: GiftBoxInvoiceWrite) => postOffice("/api/admin/gift-box-invoices", w);
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

function ErrorLine({ id, message }: { id?: string; message: string | null }) {
  return (
    <div role="status">
      {message ? (
        <p className={a.errorLine} id={id}>
          <span className={a.errorMark} aria-hidden="true">
            !
          </span>
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function CancelInvoiceButton({ invoiceId, boxName, amountKrw }: { invoiceId: string; boxName: string; amountKrw: number }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // 거부된 뒤에는 창을 닫을 때 새로 고친다 — 바로 고치면 「승인 중」으로 바뀐 줄에서 이 버튼째 창이 사라져 이유를 못 읽는다
  const staleAfterError = useRef(false);
  const base = useId();
  const reasonId = `${base}-reason`;
  const count = charCount(reason.trim());

  function close() {
    if (busy) return;
    dialog.current?.close();
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const outcome = await post({ kind: "cancel", invoiceId, reason });
    setBusy(false);
    if (outcome.kind === "ok") {
      dialog.current?.close();
      setReason("");
      router.refresh();
      return;
    }
    setError(outcome.message);
    staleAfterError.current = true;
  }

  return (
    <>
      <div className={a.btnRow}>
        <button
          type="button"
          className={`${a.btn} ${a.btnSm} ${a.btnLine}`}
          onClick={() => {
            setError(null);
            dialog.current?.showModal();
          }}
        >
          결제 요청 취소
        </button>
      </div>
      <dialog
        ref={dialog}
        className={a.dialog}
        aria-labelledby={`${base}-title`}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          if (!staleAfterError.current) return;
          staleAfterError.current = false;
          router.refresh(); // 그 사이 결제가 시작됐으면 상태 칸이 바뀐다
        }}
      >
        <div className={a.dlgBody}>
          <h2 id={`${base}-title`}>결제 요청을 취소할까요?</h2>
          <dl className={a.kv}>
            <dt>선물함</dt>
            <dd>{boxName}</dd>
            <dt>결제 금액</dt>
            <dd className={a.mono}>{won(amountKrw)}</dd>
          </dl>
          <p className={a.hint}>취소하면 크리에이터의 결제 요청이 사라지고, 「결제 요청 다시 보내기」를 누르기 전까지 새 결제 요청이 나가지 않아요.</p>
          <div className={a.field}>
            <label htmlFor={reasonId}>취소 사유 (필수)</label>
            <textarea
              id={reasonId}
              className={a.textarea}
              style={{ minHeight: 80 }}
              aria-required="true"
              aria-describedby={`${reasonId}-count`}
              aria-invalid={count > INVOICE_REASON_MAX}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
            />
            <span className={a.count} id={`${reasonId}-count`}>
              {count} / {INVOICE_REASON_MAX}
            </span>
          </div>
          <ErrorLine message={error} />
        </div>
        <div className={a.dlgFoot}>
          <button type="button" className={`${a.btn} ${a.btnLine}`} onClick={close} aria-disabled={busy}>
            닫기
          </button>
          <button type="button" className={a.btn} onClick={confirm} aria-disabled={busy}>
            {busy ? "취소하는 중…" : "취소하기"}
          </button>
        </div>
      </dialog>
    </>
  );
}

function CodRow({ carton }: { carton: GiftBoxCurrentCarton }) {
  const router = useRouter();
  const [value, setValue] = useState(String(carton.codFeeKrw));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  async function save() {
    if (busy || value === "" || Number(value) === carton.codFeeKrw) return;
    setBusy(true);
    setError(null);
    const outcome = await post({ kind: "cod", cartonId: carton.id, codFeeKrw: Number(value) });
    setBusy(false);
    if (outcome.kind === "ok") {
      router.refresh();
      return;
    }
    setError(outcome.message);
  }
  return (
    <tr>
      <td className={`${a.mono} ${a.nowrap}`}>{formatDateTime(carton.receivedAt)}</td>
      <td className={`${a.mono} ${a.nowrap}`}>{carton.waybillNo ?? "—"}</td>
      <td>
        <label htmlFor={inputId} className="sr-only">
          착불 금액(원)
        </label>
        <input
          id={inputId}
          className={`${a.input} ${a.mono}`}
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.replace(/[^0-9]/g, ""));
            setError(null);
          }}
          style={{ maxWidth: 140 }}
        />
        <ErrorLine message={error} />
      </td>
      <td className={a.nowrap}>
        <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnLine}`} onClick={save} aria-disabled={busy || value === "" || Number(value) === carton.codFeeKrw}>
          {busy ? "저장하는 중…" : "저장"}
        </button>
      </td>
    </tr>
  );
}

export function PausedInvoiceTools({ boxId, cartons }: { boxId: string; cartons: GiftBoxCurrentCarton[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function resume() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const outcome = await post({ kind: "resume", boxId });
    setBusy(false);
    if (outcome.kind === "ok") {
      router.refresh();
      return;
    }
    setError(outcome.message);
    router.refresh();
  }
  return (
    <div className={a.stack}>
      <table className={a.tbl}>
        <caption className={a.sectionH}>지금 큰 상자 착불 금액</caption>
        <thead>
          <tr>
            <th scope="col">받은 때</th>
            <th scope="col">원 송장번호</th>
            <th scope="col">착불 금액(원)</th>
            <th scope="col">
              <span className="sr-only">저장</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {cartons.length === 0 ? (
            <tr>
              <td colSpan={4} className={a.sub}>
                받은 큰 상자가 없어요.
              </td>
            </tr>
          ) : (
            cartons.map((c) => <CodRow key={c.id} carton={c} />)
          )}
        </tbody>
      </table>
      <p className={a.hint}>실측을 고칠 선물은 선물함 입고·실측 화면에서 6자리로 불러와 다시 재 주세요.</p>
      <div className={a.btnRow}>
        <button type="button" className={a.btn} onClick={resume} aria-disabled={busy}>
          {busy ? "보내는 중…" : "결제 요청 다시 보내기"}
        </button>
      </div>
      <ErrorLine message={error} />
    </div>
  );
}
