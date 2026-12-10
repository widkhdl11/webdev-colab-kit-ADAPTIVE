"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import a from "@/shared/ui/admin.module.css";
import { postOffice } from "../api/post-office-client";
import { KIND_LABEL } from "../model/office-labels";
import { parcelBriefFromBody, type ParcelBrief } from "../model/stage-list";
import s from "./stage-list-table.module.css";

// 대표의 스캔 없이 넘기기 확인창 (office-workflow INV-W18, 요청 결정 4·5·11). 상자 번호·크리에이터·물품을 서버에서 읽어 보인다.
// 출고 확정(withWaybill)이면 운송장 번호를 다시 넣어야 「출고 확정」이 눌리고, 그 번호가 이 상자 것인지는 DB 가 본다.
// 되돌리는 버튼은 없다. 결과 처리는 부르는 쪽(onConfirm)이 한다 — 오류 문구를 돌려주면 창에 한 줄로 보이고 창은 열린 채 남는다.

type Props = {
  /** 열 상자. null 이면 닫힘 */
  qr: string | null;
  /** 요약을 읽을 주소(검수·출고 작업 주소 — 각자 `{ kind: "brief", qr }` 를 받는다) */
  briefUrl: string;
  title: string;
  /** 넘어갈 단계 한 줄(예: 「검수 완료로 넘어가요」) */
  target: string;
  confirmLabel: string;
  busyLabel: string;
  withWaybill?: boolean;
  onConfirm: (qr: string, waybill: string) => Promise<string | null>;
  onClose: () => void;
};

export function AdvanceDialog({
  qr,
  briefUrl,
  title,
  target,
  confirmLabel,
  busyLabel,
  withWaybill = false,
  onConfirm,
  onClose,
}: Props) {
  const [brief, setBrief] = useState<ParcelBrief | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [waybill, setWaybill] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openedFor, setOpenedFor] = useState<string | null>(null);

  // 다른 상자로 열면 칸을 비운다
  if (qr !== openedFor) {
    setOpenedFor(qr);
    setBrief(null);
    setBriefError(null);
    setWaybill("");
    setError(null);
  }

  useEffect(() => {
    if (!qr) return;
    let live = true;
    void postOffice(briefUrl, { kind: "brief", qr }).then((outcome) => {
      if (!live) return;
      if (outcome.kind === "failed") {
        setBriefError(outcome.message);
        return;
      }
      const next = parcelBriefFromBody(outcome.body);
      if (next) setBrief(next);
      else setBriefError("상자 정보를 읽지 못했어요.");
    });
    return () => {
      live = false;
    };
  }, [qr, briefUrl]);

  async function confirm() {
    if (!qr || !brief) return;
    setBusy(true);
    setError(null);
    const failed = await onConfirm(qr, waybill);
    setBusy(false);
    if (failed) setError(failed);
  }

  const waybillId = "advance-waybill";

  return (
    <ConfirmDialog
      open={qr !== null}
      title={title}
      confirmLabel={confirmLabel}
      busyLabel={busyLabel}
      busy={busy}
      confirmDisabled={!brief || (withWaybill && waybill.trim() === "")}
      error={error}
      onConfirm={() => void confirm()}
      onClose={onClose}
    >
      {briefError && <p className={a.hint}>{briefError}</p>}
      {/* 읽는 동안에도 같은 네 줄 자리를 그려 둔다 — 정보가 와도 아래 버튼이 밀리지 않게 */}
      <dl className={a.kv} aria-busy={!brief && !briefError}>
        <dt>상자 번호</dt>
        <dd className={a.mono}>{brief ? `${brief.orderNo ?? "—"} · ${brief.qr}` : "\u00a0"}</dd>
        <dt>종류</dt>
        <dd>{brief ? KIND_LABEL[brief.kind] : "\u00a0"}</dd>
        <dt>{!brief || brief.kind === "gift" ? "크리에이터" : "받는 팬"}</dt>
        <dd className={s.anywhere}>{brief ? (brief.receiver ?? "—") : "\u00a0"}</dd>
        <dt>물품</dt>
        <dd className={s.anywhere}>{brief ? (brief.item ?? "—") : "\u00a0"}</dd>
      </dl>
      <p>
        <strong>{target}</strong>
      </p>
      {withWaybill && (
        <>
          <p>
            출고하면 되돌릴 수 없어요. 상자에 붙인 택배 송장의 운송장 번호를 한
            번 더 넣어 주세요.
          </p>
          <div className={a.field}>
            <label htmlFor={waybillId}>운송장 번호</label>
            <input
              id={waybillId}
              className={`${a.input} ${a.mono}`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={40}
              value={waybill}
              onChange={(e) => setWaybill(e.target.value)}
            />
          </div>
        </>
      )}
    </ConfirmDialog>
  );
}
