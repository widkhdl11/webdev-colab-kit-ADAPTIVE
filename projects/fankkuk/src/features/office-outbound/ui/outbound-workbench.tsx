"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { StagePage, StageRow } from "@/entities/parcel/model/stage-list";
import { AdvanceDialog } from "@/entities/parcel/ui/advance-dialog";
import { StageCountLine, StageListTable } from "@/entities/parcel/ui/stage-list-table";
import { needsReload } from "@/entities/parcel/model/office-error";
import { DIFFERENCE_DEADLINE_DAYS } from "@/entities/payment/config/difference-deadline";
import { KIND_LABEL, NEXT_STEP_TEXT, STATE_LABEL, TIER_LABEL } from "@/entities/parcel/model/office-labels";
import { parcelFromLookupBody, type NextStep, type ParcelDetail } from "@/entities/parcel/model/office-parcel";
import { readScan } from "@/entities/parcel/model/scan-code";
import { formatWaybill, parseWaybillInput } from "@/entities/parcel/model/waybill-no";
import { INVOICE_OUTPUT_MODE } from "@/shared/config/courier";
import { formatStamp } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { ScanInput, type ScanInputHandle } from "@/shared/ui/scan-input";
import w from "@/shared/ui/work.module.css";
import { postOutbound } from "../api/post-outbound-client";
import { charCount } from "@/shared/lib/validation/char-count";
import { canReprintLabel } from "../model/label-print-access";
import { POLICE_MEMO_MAX } from "../model/police-memo";
import { printedReplyFromBody, returnPrintedReplyFromBody, type PrintedLabel } from "../model/outbound-reply";

// 출고 작업 화면 (office-workflow INV-W1·W3·W8, design-rules 8-1, 시안 admin/work-outbound.html).
// 라벨 QR 을 스캔하면 그 상자가 지금 할 수 있는 일만 나온다(다음 단계는 DB 가 정한 값). 봉투나 주문을 고르는 칸은 없다.
// 「송장 출력」「반송 송장 출력」은 방금 스캔한 그 상자에만 걸리는 버튼이다 — 다른 상자를 고를 수 없고, 출고·반송 확정은
// 출력된 송장 바코드를 스캔해야만 된다. 송장 출력은 대표만(직원에게는 버튼 대신 안내).
// 택배사 API·라벨 프린터가 아직 없어 송장번호는 서버가 만든 개발용 번호를 화면에 크게 보이고 화면 인쇄로 대신한다.
// 팬 선물은 송장 출력 함수가 연 받는 사람 주소(라벨 칸)를 응답으로 받아 인쇄에만 찍는다 — 화면에는 보이지 않고, 저장하지 않으며,
// 다른 상자를 스캔하거나 확정하면 버린다(address-protection INV-P4·P10). 주문에 이어진 상자의 반송 송장도 같다 — 보낸 사람이 확인한 주소(INV-P18).
// 처분 대상 상자는 「처분 기록」(INV-W15), 신고 보관 상자는 메모와 함께 「경찰 인계 기록」(INV-W14) — 둘 다 봉투 파쇄 기록이 같이 남는다.

type Done = { kind: "shipped" | "returned" | "disposed" | "handed"; envelopeNo: string; at: string };
const DONE_TEXT: Record<Done["kind"], { tag: string; title: string; what: string }> = {
  shipped: { tag: "출고함", title: "출고됐어요", what: "출고와 함께 파쇄 기록이 남았어요." },
  returned: { tag: "반송함", title: "반송됐어요", what: "반송과 함께 파쇄 기록이 남았어요." },
  disposed: { tag: "처분", title: "처분을 기록했어요", what: "처분 기록과 함께 파쇄 기록이 남았어요." },
  handed: { tag: "경찰 인계", title: "경찰 인계를 기록했어요", what: "경찰 인계 기록과 함께 파쇄 기록이 남았어요." },
};
type RecordWrite = { kind: "record_disposal" } | { kind: "record_police_handover"; memo: string };
/** 방금 연 라벨 — 그 상자(qr)의 인쇄에만 쓴다. 수동 입력(INV-P21 ③)이면 운송장 번호 없이 화면에 보이고, 번호를 저장하거나 다른 상자를 스캔하면 버린다 */
type OpenedLabel = { qr: string; waybill: string | null; fields: PrintedLabel };
const MANUAL = INVOICE_OUTPUT_MODE === "manual";

function PrintLabel({ orderNo, opened }: { orderNo: string; opened: OpenedLabel }) {
  const f = opened.fields;
  return (
    <div className="print-only">
      <strong>받는 사람 {f.recipientName}</strong>
      <span>{f.phone}</span>
      <span>
        ({f.zipCode}) {f.address1} {f.address2}
      </span>
      <span>
        {opened.waybill ? `송장번호 ${opened.waybill} · ` : ""}주문번호 {orderNo}
      </span>
    </div>
  );
}

// 출고 안 되는 상자 중 「기다리는 중」 세 갈래의 제목과 안내. 차액 미납은 승인과 따로 안내한다 — 승인은 끝났는데
// 「승인을 기다려요」라고 하면 운영자가 크리에이터 쪽을 확인하러 간다.
type WaitStep = Extract<NextStep, "wait_approval" | "wait_difference" | "wait_accept">;
const WAIT_HEADING: Record<WaitStep, string> = {
  wait_approval: "크리에이터 승인을 기다리고 있어요",
  wait_difference: "팬의 차액 결제를 기다리고 있어요",
  wait_accept: "팬이 받기를 누르기 전이에요",
};
const WAIT_GUIDE: Record<WaitStep, string> = {
  wait_approval: "상자를 그대로 두세요. 승인이 나면 이 상자는 출고할 수 있게 돼요. 송장 출력 버튼은 나오지 않아요.",
  wait_difference: `상자를 그대로 두세요. 승인은 끝났고, 실측이 신고보다 커서 요청한 차액을 팬이 아직 내지 않았어요. 내면 출고할 수 있고, ${DIFFERENCE_DEADLINE_DAYS}일 안에 내지 않으면 반송 대기로 바뀌어요.`,
  wait_accept: "상자를 그대로 두세요. 팬이 받기를 하면 출고할 수 있어요. 기한 안에 받지 않으면 반송 대기로 바뀌어요.",
};

function InfoIcon() {
  return (
    <svg data-icon="line" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle data-duo="" cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </svg>
  );
}

function Facts({ parcel }: { parcel: ParcelDetail }) {
  return (
    <dl className={a.kv}>
      <dt>종류</dt>
      <dd>
        {parcel.kind === "gift" ? KIND_LABEL.gift : `${KIND_LABEL.revgift} (크리에이터 → 팬)`} · {TIER_LABEL[parcel.tier]}
      </dd>
      <dt>보내는 사람</dt>
      <dd>{parcel.senderNickname}</dd>
      <dt>{parcel.kind === "gift" ? "받는 크리에이터" : "받는 팬"}</dt>
      <dd>{parcel.receiverName}</dd>
      <dt>상태</dt>
      <dd>{STATE_LABEL[parcel.state].text}</dd>
    </dl>
  );
}

function WaybillBox({ label, waybill }: { label: string; waybill: string }) {
  return (
    <div className={`${w.qnum} ${w.qnumSm}`}>
      <span>
        <small>{label}</small>
        {waybill}
      </span>
    </div>
  );
}

type Props = { access: "staff" | "owner"; operatorNickname: string; ready: StagePage | null; waiting: StagePage | null };

export function OutboundWorkbench({ access, operatorNickname, ready, waiting }: Props) {
  const router = useRouter();
  const scan = useRef<ScanInputHandle>(null);
  const [busy, setBusy] = useState(false);
  const [parcel, setParcel] = useState<ParcelDetail | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [opened, setOpened] = useState<OpenedLabel | null>(null);
  const [error, setError] = useState<{ title: string; message: string; unknown?: true } | null>(null); // unknown: 서버는 반영했을 수 있는데 응답을 못 읽음
  // 스캔 없이 출고 확정 확인창(office-workflow INV-W18 S18d) — 대표만. 열린 상자의 QR
  const [shipping, setShipping] = useState<string | null>(null);
  const isOwner = access === "owner";

  /** quiet: 처리 뒤 다시 읽기 — 실패해도 거부 카드를 띄우지 않는다(앞 처리는 이미 됐다). 카드만 내린다. */
  async function lookup(qr: string, quiet = false): Promise<ParcelDetail | null> {
    const found = await postOutbound({ kind: "lookup", qr });
    if (found.kind === "failed") {
      if (!quiet) setError({ title: "상자를 불러오지 못했어요", message: found.message });
      return null;
    }
    const next = parcelFromLookupBody(found.body);
    if (!next && !quiet) setError({ title: "상자를 불러오지 못했어요", message: "잠시 뒤 다시 스캔해 주세요." });
    return next;
  }

  async function onScan(raw: string) {
    const code = readScan(raw);
    if (code.kind === "invalid") {
      setError({ title: "스캔한 값을 읽지 못했어요", message: "라벨 QR(Q-여섯 자리)이나 출력한 송장 바코드(숫자)를 다시 스캔해 주세요." });
      return;
    }
    setError(null);

    if (code.kind === "qr") {
      setBusy(true);
      const next = await lookup(code.value);
      setBusy(false);
      scan.current?.focus();
      setParcel(next);
      setDone(null);
      setOpened(null);
      return;
    }

    // 송장 바코드: 지금 불러온 상자가 확정을 기다릴 때만 그 상자의 확정으로 보낸다(INV-W1 — 송장번호가 이 상자 것인지는 DB 가 본다)
    if (!parcel || (parcel.nextStep !== "confirm_shipment" && parcel.nextStep !== "confirm_return")) {
      setError({ title: "먼저 라벨 QR 을 스캔해 주세요", message: "송장 바코드는 송장을 출력한 상자를 불러온 뒤에 읽혀요." });
      return;
    }
    const shipping = parcel.nextStep === "confirm_shipment";
    setBusy(true);
    const outcome = await postOutbound({ kind: shipping ? "confirm_shipment" : "confirm_return", qr: parcel.qr, waybill: code.value });
    setBusy(false);
    scan.current?.focus();
    if (outcome.kind === "failed") {
      setError({ title: outcome.reason === "wrong_code" ? "이 상자의 송장이 아니에요" : "반영되지 않았어요", message: outcome.message });
      if (needsReload(outcome)) {
        setParcel(await lookup(parcel.qr, true));
        router.refresh();
      }
      return;
    }
    setOpened(null);
    setDone({ kind: shipping ? "shipped" : "returned", envelopeNo: parcel.envelopeNo, at: new Date().toISOString() });
    setParcel(await lookup(parcel.qr, true));
    // 목록(INV-W18)에서 이 상자가 빠지게 다시 읽는다
    router.refresh();
  }

  async function print(kind: "print_label" | "print_return") {
    if (!parcel || busy) return;
    setBusy(true);
    setError(null);
    const outcome = await postOutbound({ kind, qr: parcel.qr });
    if (outcome.kind === "failed") {
      setError({ title: "출력하지 못했어요", message: outcome.message });
      if (needsReload(outcome)) {
        setParcel(await lookup(parcel.qr, true));
        router.refresh();
      }
      setBusy(false);
      return;
    }
    // 반송 송장도 주문에 이어진 상자면 라벨 칸이 온다(INV-P18) — 인쇄에만 쓴다
    const printed = kind === "print_label" ? printedReplyFromBody(outcome.body) : returnPrintedReplyFromBody(outcome.body);
    if (!printed) setError({ title: "출력 결과를 읽지 못했어요", message: "반영됐을 수 있어요. QR 을 다시 스캔해 상자 상태를 확인해 주세요.", unknown: true });
    setOpened(printed?.label ? { qr: parcel.qr, waybill: printed.waybill, fields: printed.label } : null);
    // 출력 뒤 상태는 DB 에서 다시 읽는다 — 화면이 상태를 짐작해 바꾸지 않는다
    setParcel(await lookup(parcel.qr, true));
    setBusy(false);
    scan.current?.focus();
  }

  /** 수동 입력의 운송장 번호 저장(INV-P21 ③) — 저장되면 연 주소를 화면에서 지우고 상자를 다시 읽는다(다음은 출고 확정 스캔) */
  async function saveWaybill(waybill: string) {
    if (!parcel || busy) return;
    setBusy(true);
    setError(null);
    const outcome = await postOutbound({ kind: "set_waybill", qr: parcel.qr, waybill });
    if (outcome.kind === "failed") {
      setError({ title: "운송장 번호를 저장하지 못했어요", message: outcome.message });
      if (needsReload(outcome)) {
        setParcel(await lookup(parcel.qr, true));
        router.refresh();
      }
      setBusy(false);
      return;
    }
    setOpened(null);
    setParcel(await lookup(parcel.qr, true));
    setBusy(false);
    scan.current?.focus();
  }

  /** 목록 줄에서 상자를 연다 — 스캔한 것과 같은 카드(INV-W18). thenShip: 열고 나서 출고 확정 확인창까지 */
  async function openFromList(qr: string, thenShip: boolean) {
    if (busy) return;
    setError(null);
    setBusy(true);
    const next = await lookup(qr);
    setBusy(false);
    setParcel(next);
    setDone(null);
    setOpened(null);
    if (next && thenShip && next.nextStep === "confirm_shipment") setShipping(next.qr);
  }

  /** 확인창의 「출고 확정」 — 다시 넣은 운송장 번호가 이 상자 것인지는 DB 가 본다(P0043). 실패면 창에 보일 한 줄 */
  async function shipWithoutScan(qr: string, waybill: string): Promise<string | null> {
    if (!parcel || parcel.qr !== qr) return "상자를 다시 불러와 주세요.";
    const outcome = await postOutbound({ kind: "ship_without_scan", qr, waybill });
    if (outcome.kind === "failed") {
      if (needsReload(outcome)) {
        setParcel(await lookup(qr, true));
        router.refresh();
      }
      return outcome.message;
    }
    setShipping(null);
    setOpened(null);
    setDone({ kind: "shipped", envelopeNo: parcel.envelopeNo, at: new Date().toISOString() });
    setParcel(await lookup(qr, true));
    router.refresh();
    return null;
  }

  /** 나갈 수 있는 상자 줄의 버튼(대표만). 송장 출력한 상자 = 출고 확정, 그 밖 = 출고(카드 열기) */
  function rowAction(row: StageRow) {
    const qr = row.qr;
    if (!qr) return null;
    const ship = row.nextStep === "confirm_shipment";
    return (
      <button type="button" className={`${a.btn} ${a.btnLine} ${a.btnSm}`} onClick={() => void openFromList(qr, ship)} aria-disabled={busy} aria-label={`${row.orderNo} ${ship ? "출고 확정" : "출고"}`}>
        {ship ? "출고 확정" : "출고"}
      </button>
    );
  }

  function backToList() {
    setParcel(null);
    setDone(null);
    setOpened(null);
    setError(null);
    // 스캔으로 처리한 상자도 목록에서 빠지게 다시 읽는다
    router.refresh();
  }

  /** 처분 기록(INV-W15) · 경찰 인계 기록(INV-W14). 끝나면 봉투 파쇄를 안내하고 상자를 다시 읽는다 */
  async function record(write: RecordWrite) {
    if (!parcel || busy) return;
    setBusy(true);
    setError(null);
    const outcome = await postOutbound({ ...write, qr: parcel.qr });
    if (outcome.kind === "failed") {
      setError({ title: "반영되지 않았어요", message: outcome.message });
      if (needsReload(outcome)) {
        setParcel(await lookup(parcel.qr, true));
        router.refresh();
      }
      setBusy(false);
      return;
    }
    setOpened(null);
    setDone({ kind: write.kind === "record_disposal" ? "disposed" : "handed", envelopeNo: parcel.envelopeNo, at: new Date().toISOString() });
    setParcel(await lookup(parcel.qr, true));
    router.refresh();
    setBusy(false);
    scan.current?.focus();
  }

  return (
    <div className={w.work}>
      <ScanInput
        ref={scan}
        id="outbound-scan"
        label="내부 라벨 QR 스캔"
        placeholder="상자에 붙인 라벨 QR 을 읽혀 주세요"
        hint="QR 을 읽으면 그 상자가 지금 할 수 있는 일만 나와요. 송장을 붙인 뒤에는 출력된 송장 바코드를 여기에 읽혀요. 봉투나 주문을 고르는 칸은 없어요."
        busy={busy}
        onScan={onScan}
      />
      <StageCountLine
        items={[
          { label: "나갈 수 있는 상자", page: ready },
          { label: "지금 못 나가는 상자", page: waiting },
        ]}
      />

      <p className="sr-only" role="status">
        {error ? `${error.unknown ? "확인 필요" : "거절"}: ${error.title}` : done ? DONE_TEXT[done.kind].title : parcel ? `${parcel.orderNo} ${NEXT_STEP_TEXT[parcel.nextStep] || STATE_LABEL[parcel.state].text}` : ""}
      </p>
      <div className={w.work} style={{ maxWidth: "none" }}>
        {error && (
          <div className={`${w.result} ${w.resultNo} ${w.resultHeadSm}`}>
            <div className={w.resultHead}>
              <span className={`${a.tag} ${a.tagInk}`}>{error.unknown ? "확인 필요" : "거절"}</span>
              <h2>{error.title}</h2>
            </div>
            <p>
              {error.message}
              {error.unknown ? "" : " 상자 상태는 그대로예요."}
            </p>
          </div>
        )}

        {done && (
          <div className={`${w.result} ${w.resultOk}`}>
            <div className={`${w.resultHead} ${w.resultHeadSm}`}>
              <span className={`${a.tag} ${a.tagBrand}`}>{DONE_TEXT[done.kind].tag}</span>
              <h2>{DONE_TEXT[done.kind].title}</h2>
              <span className={a.faint}>
                {formatStamp(done.at)} · {operatorNickname}
              </span>
            </div>
            <p className={w.bigNote}>
              봉투 <span className={a.mono}>{done.envelopeNo}</span> 파쇄 기록됨 — 봉투를 파쇄해 주세요
            </p>
            <p className={a.hint}>{DONE_TEXT[done.kind].what} 봉투 안의 원래 송장을 파쇄하면 돼요.</p>
          </div>
        )}

        {parcel && !done && (
          <ParcelCard
            parcel={parcel}
            access={access}
            busy={busy}
            onPrint={print}
            onRecord={record}
            onSaveWaybill={saveWaybill}
            onShip={() => setShipping(parcel.qr)}
            opened={opened?.qr === parcel.qr ? opened : null}
          />
        )}

        {(parcel || done) && (
          <div className={a.btnRow}>
            <button type="button" className={`${a.btn} ${a.btnLine} ${a.btnSm}`} onClick={backToList}>
              목록으로
            </button>
          </div>
        )}
      </div>

      {/* 상자를 열어도 목록은 아래에 남는다 — 끝나면 다음 줄을 바로 고른다(일 설계 c·e) */}
      <StageListTable stage="outbound_ready" title="나갈 수 있는 상자" initial={ready} empty="출고할 상자가 없어요." columns="work" action={isOwner ? rowAction : undefined} />
      {/* 못 읽었으면(null) 표 자리에 안내가 보이게 그린다 — 0건과 구분 */}
      {(waiting === null || waiting.total > 0) && (
        <StageListTable stage="outbound_waiting" title="지금 못 나가는 상자" initial={waiting} empty="" columns="work" showReason />
      )}

      {isOwner && (
        <AdvanceDialog
          qr={shipping}
          briefUrl="/api/admin/work/outbound"
          title="스캔 없이 출고 확정할까요?"
          target="출고함으로 넘어가요."
          confirmLabel="출고 확정"
          busyLabel="확정하는 중…"
          withWaybill
          onConfirm={(qr, waybill) => shipWithoutScan(qr, waybill)}
          onClose={() => setShipping(null)}
        />
      )}
    </div>
  );
}

type CardProps = {
  parcel: ParcelDetail;
  access: "staff" | "owner";
  busy: boolean;
  onPrint: (kind: "print_label" | "print_return") => void;
  onRecord: (write: RecordWrite) => void;
  onSaveWaybill: (waybill: string) => void;
  /** 대표의 스캔 없이 출고 확정(INV-W18) — 확인창을 연다 */
  onShip: () => void;
  opened: OpenedLabel | null;
};

/** 수동 입력으로 연 주소(INV-P21 ③) — 대표가 택배 접수 화면에 옮겨 적도록 화면에 보인다. 저장하지 않고, 번호를 저장하거나 다른 상자를 스캔하면 사라진다 */
function OpenedAddress({ fields }: { fields: PrintedLabel }) {
  return (
    <dl className={a.kv} id="out-address">
      <dt>받는 사람</dt>
      <dd>{fields.recipientName}</dd>
      <dt>전화번호</dt>
      <dd className={a.mono}>{fields.phone}</dd>
      <dt>우편번호</dt>
      <dd className={a.mono}>{fields.zipCode}</dd>
      <dt>주소</dt>
      <dd style={{ overflowWrap: "anywhere" }}>
        {fields.address1} {fields.address2}
      </dd>
    </dl>
  );
}

/** 운송장 번호 입력(INV-P21) — 대표만. 꼴(숫자 10~14자리)은 보내기 전에 보고, 대표 여부·상자마다 하나는 서버(DB)가 본다 */
function WaybillForm({ busy, onSave }: { busy: boolean; onSave: (waybill: string) => void }) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <form
      className={a.stack}
      style={{ gap: 8 }}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = parseWaybillInput(value);
        if (!parsed.ok) {
          setMessage(parsed.message);
          inputRef.current?.focus();
          return;
        }
        onSave(parsed.value);
      }}
    >
      <div className={a.field}>
        <label htmlFor="outbound-waybill">운송장 번호</label>
        <input
          ref={inputRef}
          id="outbound-waybill"
          className={`${a.input} ${a.mono}`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="예: 6401 2345 7788"
          aria-describedby={message ? "outbound-waybill-hint outbound-waybill-error" : "outbound-waybill-hint"}
          aria-invalid={message !== null}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setMessage(null);
          }}
        />
        <p className={a.hint} id="outbound-waybill-hint">
          택배 접수 화면에서 받은 번호예요. 상자마다 한 번만 넣을 수 있어요.
        </p>
      </div>
      <div role="alert">
        {message && (
          <p className={a.errorLine} id="outbound-waybill-error">
            <span className={a.errorMark} aria-hidden="true">
              !
            </span>
            {message}
          </p>
        )}
      </div>
      <div className={a.btnRow}>
        <button className={`${a.btn} ${a.btnLg}`} type="submit" aria-disabled={busy}>
          {busy ? "저장하는 중…" : "운송장 번호 저장"}
        </button>
      </div>
    </form>
  );
}

/** 경찰 인계 기록(INV-W14) — 메모 1~200자. 실명·주소·전화번호는 적지 않는다(INV-W7) */
function PoliceHandoverCard({ parcel, busy, onRecord }: { parcel: ParcelDetail; busy: boolean; onRecord: CardProps["onRecord"] }) {
  const [memo, setMemo] = useState("");
  const [memoError, setMemoError] = useState(false);
  const memoRef = useRef<HTMLInputElement>(null);
  const count = charCount(memo.trim());
  return (
    <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-police">
      <div className={w.resultHead}>
        <span className={`${a.tag} ${a.tagWarn}`}>{STATE_LABEL.report_held.text}</span>
        <h2 id="out-police" className={a.mono}>
          {parcel.orderNo}
        </h2>
      </div>
      <Facts parcel={parcel} />
      <form
        className={a.stack}
        style={{ gap: 8 }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (count < 1 || count > POLICE_MEMO_MAX) {
            setMemoError(true);
            // 고칠 자리로 바로 — 오류 줄은 입력 칸의 설명으로도 읽힌다
            memoRef.current?.focus();
            return;
          }
          onRecord({ kind: "record_police_handover", memo: memo.trim() });
        }}
      >
        <div className={a.field}>
          <label htmlFor="police-memo">경찰 인계 메모</label>
          <input
            ref={memoRef}
            id="police-memo"
            className={a.input}
            type="text"
            autoComplete="off"
            placeholder="예: ○○경찰서 인계"
            aria-describedby={memoError ? "police-memo-hint police-memo-count police-memo-error" : "police-memo-hint police-memo-count"}
            aria-invalid={memoError || count > POLICE_MEMO_MAX}
            value={memo}
            onChange={(e) => {
              setMemo(e.target.value);
              setMemoError(false);
            }}
          />
          <span className={a.count} id="police-memo-count">
            {count} / {POLICE_MEMO_MAX}
          </span>
          <p className={a.hint} id="police-memo-hint">
            실명·주소·전화번호는 적지 않아요.
          </p>
        </div>
        <div role="alert">
          {memoError && (
            <p className={a.errorLine} id="police-memo-error">
              <span className={a.errorMark} aria-hidden="true">
                !
              </span>
              메모를 1~{POLICE_MEMO_MAX}자로 적어 주세요.
            </p>
          )}
        </div>
        <div className={a.btnRow}>
          <button className={`${a.btn} ${a.btnLg}`} type="submit" aria-disabled={busy}>
            {busy ? "기록하는 중…" : "경찰 인계 기록"}
          </button>
        </div>
      </form>
    </section>
  );
}

function ParcelCard({ parcel, access, busy, onPrint, onRecord, onSaveWaybill, onShip, opened }: CardProps) {
  switch (parcel.nextStep) {
    case "print_label":
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-ready">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagBrand}`}>출고 조건 충족</span>
            <h2 id="out-ready" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          <ul className={a.checks}>
            {(parcel.kind === "gift" ? ["크리에이터 승인 있음", "검수 완료", "차액 미납 없음"] : ["팬이 받기를 함", "검수 완료"]).map((t) => (
              <li key={t}>
                <span className={a.mk} aria-hidden="true">
                  ✓
                </span>
                {t}
              </li>
            ))}
          </ul>
          {access === "owner" ? (
            <div>
              <div className={a.btnRow}>
                <button className={`${a.btn} ${a.btnLg}`} type="button" onClick={() => onPrint("print_label")} aria-disabled={busy}>
                  {busy ? (MANUAL ? "여는 중…" : "출력하는 중…") : MANUAL ? "주소 열기" : "송장 출력"}
                </button>
              </div>
              <p className={a.hint} style={{ marginTop: 6 }}>
                {MANUAL
                  ? "주소를 열면 이 화면에 보여요. 택배 접수 화면에 옮겨 적은 뒤 받은 운송장 번호를 넣어 주세요. 주소를 열 때마다 열람 기록에 남아요(이 상자는 다시 열기 포함 최대 3번)."
                  : "받는 사람의 주소는 화면에 보이지 않고 송장에만 찍혀요. 주소는 송장을 출력할 때만 열려요(이 상자는 다시 출력 포함 최대 3번)."}
              </p>
            </div>
          ) : (
            <div className={`${a.note} ${w.noteWarn}`}>
              <InfoIcon />
              <p>
                <strong>송장 출력은 대표만 할 수 있어요.</strong> 이 상자를 대표에게 넘겨 주세요. 상자 상태는 그대로예요.
              </p>
            </div>
          )}
        </section>
      );

    case "enter_waybill":
      // 수동 입력(address-protection INV-P21 ③): 주소를 열었고 운송장 번호를 넣기 전. 번호를 넣어야 출고 확정 스캔을 한다
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-enter-waybill">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagBrand}`}>운송장 번호 입력 전</span>
            <h2 id="out-enter-waybill" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          {access === "owner" ? (
            <div className={w.nextStep}>
              <h3>택배 접수 뒤 운송장 번호를 넣어 주세요</h3>
              {opened ? (
                <>
                  <OpenedAddress fields={opened.fields} />
                  <p className={a.hint}>이 주소는 저장되지 않아요. 운송장 번호를 저장하거나 다른 상자를 스캔하면 사라져요.</p>
                </>
              ) : (
                <>
                  <div className={a.btnRow}>
                    <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => onPrint("print_label")} aria-disabled={busy}>
                      {busy ? "여는 중…" : "주소 다시 열기"}
                    </button>
                  </div>
                  <p className={a.hint}>주소를 다시 열면 열람 기록에 남아요(처음 포함 최대 3번).</p>
                </>
              )}
              <WaybillForm busy={busy} onSave={onSaveWaybill} />
            </div>
          ) : (
            <div className={`${a.note} ${w.noteWarn}`}>
              <InfoIcon />
              <p>
                <strong>운송장 번호는 대표만 넣을 수 있어요.</strong> 이 상자를 대표에게 넘겨 주세요. 상자 상태는 그대로예요.
              </p>
            </div>
          )}
        </section>
      );

    case "confirm_shipment":
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-printed">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagBrand}`}>송장 출력함</span>
            <h2 id="out-printed" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          {parcel.outboundWaybillNo && (
            <WaybillBox label={MANUAL ? "운송장 번호" : "출력한 송장번호 (개발용 — 택배사 연동 전)"} waybill={MANUAL ? formatWaybill(parcel.outboundWaybillNo) : parcel.outboundWaybillNo} />
          )}
          <div className={w.nextStep}>
            <h3>{MANUAL ? "운송장 번호를 넣었어요" : "송장이 출력됐어요"}</h3>
            <p>
              상자에 송장을 붙인 뒤, <strong>{MANUAL ? "택배 송장의 바코드" : "출력된 송장의 바코드"}</strong>를 스캔하면 출고가 확정돼요. 위 스캔 칸을 쓰세요.
            </p>
            {access === "owner" && (
              <div className={a.btnRow}>
                <button type="button" className={`${a.btn} ${a.btnLine} ${a.btnSm}`} onClick={onShip} aria-disabled={busy}>
                  출고 확정
                </button>
              </div>
            )}
            {opened ? (
              <>
                <PrintLabel orderNo={parcel.orderNo} opened={opened} />
                <div className={a.btnRow}>
                  <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => window.print()}>
                    송장 인쇄
                  </button>
                </div>
                <p className={a.hint}>받는 사람 주소는 화면에 보이지 않고 인쇄에만 찍혀요. 다른 상자를 스캔하면 지워져요.</p>
              </>
            ) : (
              <div className={a.btnRow}>
                <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => window.print()}>
                  화면 인쇄
                </button>
                {canReprintLabel(access) && (
                  <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => onPrint("print_label")} aria-disabled={busy}>
                    {busy ? "출력하는 중…" : "송장 다시 출력"}
                  </button>
                )}
              </div>
            )}
            {!opened && canReprintLabel(access) && (
              <p className={a.hint}>프린터가 걸렸거나 라벨이 망가졌을 때만 다시 출력해요. 다시 출력하면 주소를 한 번 더 열고 열람 기록에 남아요(첫 출력 포함 최대 3번).</p>
            )}
          </div>
        </section>
      );

    case "print_return":
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-return">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagWarn}`}>반송 대기</span>
            <h2 id="out-return" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          <p className={a.hint}>{parcel.kind === "gift" ? "보낸 팬에게 반송해요. 택배비는 팬꾹이 먼저 내요(선불) — 환불에서 빠져요." : "보낸 크리에이터 쪽으로 반송해요."}</p>
          <div className={a.btnRow}>
            <button className={`${a.btn} ${a.btnLg}`} type="button" onClick={() => onPrint("print_return")} aria-disabled={busy}>
              {busy ? "출력하는 중…" : "반송 송장 출력"}
            </button>
          </div>
        </section>
      );

    case "confirm_return":
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-return-printed">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagWarn}`}>반송 송장 출력함</span>
            <h2 id="out-return-printed" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <div className={w.qnum}>
            <span>
              <small>이 상자의 원래 송장 봉투 번호</small>
              {parcel.envelopeNo}
            </span>
          </div>
          {parcel.returnWaybillNo && <WaybillBox label="반송 송장번호 (개발용 — 택배사 연동 전)" waybill={parcel.returnWaybillNo} />}
          <div className={w.nextStep}>
            <h3>이렇게 하세요</h3>
            <p>
              화면에 뜬 번호의 봉투에서 원래 송장을 꺼내 반송 송장을 붙여요. 봉투 번호는 이 상자 것만 나와요. 붙인 뒤 <strong>반송 송장의 바코드</strong>를 스캔하면 반송이 확정돼요.
            </p>
            {opened ? (
              <>
                <PrintLabel orderNo={parcel.orderNo} opened={opened} />
                <div className={a.btnRow}>
                  <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => window.print()}>
                    송장 인쇄
                  </button>
                </div>
                <p className={a.hint}>받는 사람 주소는 화면에 보이지 않고 인쇄에만 찍혀요. 다른 상자를 스캔하면 지워져요.</p>
              </>
            ) : (
              <div className={a.btnRow}>
                <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => window.print()}>
                  화면 인쇄
                </button>
              </div>
            )}
          </div>
        </section>
      );

    case "record_disposal":
      return (
        <section className={`${w.result} ${w.resultOk}`} aria-labelledby="out-dispose">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagWarn}`}>{STATE_LABEL.dispose_due.text}</span>
            <h2 id="out-dispose" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          <div className={a.btnRow}>
            <button className={`${a.btn} ${a.btnLg}`} type="button" onClick={() => onRecord({ kind: "record_disposal" })} aria-disabled={busy}>
              {busy ? "기록하는 중…" : "처분 기록"}
            </button>
          </div>
        </section>
      );

    case "report_held":
      return <PoliceHandoverCard parcel={parcel} busy={busy} onRecord={onRecord} />;

    case "wait_expiry":
      return (
        <section className={`${w.result} ${w.resultNo}`} aria-labelledby="out-expiry">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagInk}`}>출고 안 됨</span>
            <h2 id="out-expiry">자동 처리 대기(반송 예정)</h2>
          </div>
          <dl className={a.kv}>
            <dt>주문번호</dt>
            <dd className={a.mono}>{parcel.orderNo}</dd>
            <dt>상태</dt>
            <dd>{STATE_LABEL[parcel.state].text}</dd>
          </dl>
          <div className={w.nextStep}>
            <h3>이렇게 하세요</h3>
            <p>상자를 그대로 두세요. 거절·반려됐거나 받지 않은 상자예요. 자동 처리가 돌면 반송 대기로 바뀌고, 그때 QR 을 스캔하면 반송 송장이 나와요.</p>
          </div>
        </section>
      );

    case "wait_approval":
    case "wait_difference":
    case "wait_accept":
      return (
        <section className={`${w.result} ${w.resultNo}`} aria-labelledby="out-wait">
          <div className={w.resultHead}>
            <span className={`${a.tag} ${a.tagInk}`}>출고 안 됨</span>
            <h2 id="out-wait">{WAIT_HEADING[parcel.nextStep]}</h2>
          </div>
          <dl className={a.kv}>
            <dt>주문번호</dt>
            <dd className={a.mono}>{parcel.orderNo}</dd>
            <dt>{parcel.kind === "gift" ? "받는 크리에이터" : "받는 팬"}</dt>
            <dd>{parcel.receiverName}</dd>
            <dt>상태</dt>
            <dd>{STATE_LABEL[parcel.state].text}</dd>
          </dl>
          <div className={w.nextStep}>
            <h3>이렇게 하세요</h3>
            <p>
              {WAIT_GUIDE[parcel.nextStep]}
            </p>
          </div>
        </section>
      );

    default:
      // 확정 뒤 다시 출력 — 택배 기사가 가져가기 전 라벨이 망가졌을 때. 대표만, 상자마다 첫 출력 포함 3번(address-protection INV-P5).
      // 팬 선물 출고 상자는 2026-10-10 부터, 역조공 출고·반송 상자는 2026-10-23 카드 d120 부터 — 이 둘은 확정 + 72시간까지만(reverse-gift INV-R9 · INV-P18).
      // 기한·남은 횟수는 서버(송장 출력 함수 → DB)가 판정한다. 화면은 단추를 보일지만 정한다.
      {
        const reprint = parcel.state === "shipped" ? "print_label" : parcel.state === "returned" ? "print_return" : null;
        if (reprint && canReprintLabel(access)) {
          const shipped = reprint === "print_label";
          const waybill = shipped ? parcel.outboundWaybillNo : parcel.returnWaybillNo;
          const windowed = !(shipped && parcel.kind === "gift");
          return (
            <section className={w.result} aria-labelledby="out-closed">
              <div className={w.resultHead}>
                <span className={`${a.tag} ${a.tagBrand}`}>{shipped ? "출고함" : "반송함"}</span>
                <h2 id="out-closed" className={a.mono}>
                  {parcel.orderNo}
                </h2>
              </div>
              <Facts parcel={parcel} />
              {waybill && <WaybillBox label={`${shipped ? "출력한 송장번호" : "반송 송장번호"} (개발용 — 택배사 연동 전)`} waybill={waybill} />}
              <div className={w.nextStep}>
                {opened ? (
                  <>
                    <PrintLabel orderNo={parcel.orderNo} opened={opened} />
                    <div className={a.btnRow}>
                      <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => window.print()}>
                        송장 인쇄
                      </button>
                    </div>
                    <p className={a.hint}>받는 사람 주소는 화면에 보이지 않고 인쇄에만 찍혀요. 송장번호는 처음 것과 같아요.</p>
                  </>
                ) : (
                  <>
                    <h3>{shipped ? "출고된 상자예요" : "반송된 상자예요"}</h3>
                    <p>
                      택배 기사가 가져가기 전에 송장이 젖거나 망가졌을 때만 다시 출력해요{windowed ? `(${shipped ? "출고" : "반송"}하고 3일 안)` : ""}. 송장번호는 처음 것
                      그대로예요.
                    </p>
                    <div className={a.btnRow}>
                      <button className={`${a.btn} ${a.btnLine} ${a.btnSm}`} type="button" onClick={() => onPrint(reprint)} aria-disabled={busy}>
                        {busy ? "출력하는 중…" : "송장 다시 출력"}
                      </button>
                    </div>
                    <p className={a.hint}>다시 출력하면 주소를 한 번 더 열고 열람 기록에 남아요(첫 출력 포함 최대 3번).</p>
                  </>
                )}
              </div>
            </section>
          );
        }
      }
      return (
        <section className={w.result} aria-labelledby="out-other">
          <div className={w.resultHead}>
            <span className={a.tag}>{STATE_LABEL[parcel.state].text}</span>
            <h2 id="out-other" className={a.mono}>
              {parcel.orderNo}
            </h2>
          </div>
          <Facts parcel={parcel} />
          <div className={a.note}>
            <InfoIcon />
            <p>
              <strong>출고 화면에서 할 일이 없어요.</strong> {NEXT_STEP_TEXT[parcel.nextStep] || "이미 끝난 상자예요."}
            </p>
          </div>
        </section>
      );
  }
}
