"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX, BOX_NAME_MAX } from "@/entities/revgift-box/model/box-rules";
import { charCount } from "@/shared/lib/validation/char-count";
import { ConfirmDialog, StepDialog } from "@/shared/ui/step-dialog";
import { sendCreateBox } from "../api/box-requests";
import {
  BOX_CAPACITY_QUICK,
  capacityDigits,
  clampCapacity,
  firstErrorField,
  isCapacityInRange,
  parseCapacity,
  stepCapacity,
  validateBoxCreateInput,
  type BoxCreateErrors,
  type BoxCreateField,
} from "../model/box-create-input";
import s from "./box-manage.module.css";

// 선물함 만들기 모달 (revgift-box INV-GB3 · UX 명세 creator-revgifts-new 「만들기 모달 — 상태표」 · design-prompt 17절).
// 한 화면 폼(2026-12-06 단계 셋에서 합침 — 입력 넷, 17-2 의 나눌 조건 없음): 요약 줄 → 이름 → 간단한 설명(선택) → 받을 인원 → 공개 범위 → 「선물함 만들기」.
// 오류 판정은 제출할 때, 안내는 그 칸 아래, 초점은 첫 오류 칸으로(17-3 4)). 입력하는 동안에는 글자 수와 요약 줄만 바뀐다.
// 입력이 있는데 닫기·Esc·바깥을 누르면 「입력한 내용을 지울까요?」. 만든 뒤 신청 관리로 갈지는 크리에이터가 고른다(바로 이동하지 않는다).

export function BoxCreateDialog({
  open,
  onClose,
  onCreated,
  linkFor,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  /** 저장됐다 — 부르는 쪽이 목록을 다시 읽는다 */
  onCreated: (boxId: string) => void;
  /** 만든 선물함의 신청 링크 — 목록을 다시 읽기 전이면 null */
  linkFor: (boxId: string) => string | null;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [capacity, setCapacity] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [errors, setErrors] = useState<BoxCreateErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [copyMsg, setCopyMsg] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLInputElement>(null);
  const capRef = useRef<HTMLInputElement>(null);
  const saveErrRef = useRef<HTMLParagraphElement>(null);
  const sendingRef = useRef(false);
  const fieldRef: Record<BoxCreateField, RefObject<HTMLInputElement | null>> = { name: nameRef, description: descRef, capacity: capRef };

  const reset = () => {
    setName("");
    setDescription("");
    setCapacity("");
    setIsPublic(true);
    setErrors({});
    setSaveError(null);
    setDiscard(false);
    setCreatedId(null);
    setCopyMsg("");
  };
  const close = () => {
    reset();
    onClose();
  };
  const requestClose = () => {
    if (busy) return;
    // 공개 범위를 바꾼 것도 입력이다(기본값 공개)
    if (createdId === null && (name.trim() !== "" || description.trim() !== "" || capacity.trim() !== "" || !isPublic)) setDiscard(true);
    else close();
  };

  // 칸 하나를 고치면 그 칸의 안내만 지운다 — 다른 칸의 안내는 다시 제출할 때까지 남는다
  const clearError = (f: BoxCreateField) => setErrors((e) => (e[f] ? { ...e, [f]: undefined } : e));
  const setCap = (v: string) => {
    setCapacity(v);
    clearError("capacity");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // 같은 틈에 두 번 눌러도 한 번만 보낸다 — 상태(busy)는 다음 그리기 전까지 옛 값이라 ref 로 막는다
    if (sendingRef.current) return;
    setSaveError(null); // 다시 누르면 옛 저장 실패 문구는 지운다 — 칸 안내와 섞이지 않게
    const checked = validateBoxCreateInput({ name, description, capacity });
    if (!checked.ok) {
      setErrors(checked.errors);
      const first = firstErrorField(checked.errors);
      if (first) fieldRef[first].current?.focus();
      return;
    }
    setErrors({});
    sendingRef.current = true;
    setBusy(true);
    const o = await sendCreateBox({ ...checked.payload, isPublic });
    sendingRef.current = false;
    setBusy(false);
    if (o.kind === "ok") {
      setCreatedId(o.data);
      onCreated(o.data);
      return;
    }
    if (o.kind === "login") {
      router.push(`/login?next=${encodeURIComponent("/creator/revgift-boxes/new")}`);
      return;
    }
    setSaveError(o.kind === "refused" ? o.message : "선물함을 만들지 못했습니다. 입력한 내용은 그대로 있습니다.");
    // 휴대폰에서는 본문이 넘어가 있을 수 있다 — 버튼 바로 위 안내가 보이게
    requestAnimationFrame(() => saveErrRef.current?.scrollIntoView?.({ block: "nearest" }));
  };

  const link = createdId ? linkFor(createdId) : null;
  const capNumber = parseCapacity(capacity);

  const errorLine = (id: string, text: string | undefined) =>
    text ? (
      <p className={s.ferr} id={id}>
        <ErrorIcon />
        <span>{text}</span>
      </p>
    ) : null;

  let body: ReactNode;
  let footer: ReactNode;
  if (createdId !== null) {
    body = (
      <>
        <div className={s.made}>
          <p className={s.madeName}>{name.trim()}</p>
          <span className="tag tag--dot tag--info">신청 받는 중</span>
        </div>
        <div className={s.linkbox}>
          <p className={s.lkLabel} id="bc-link-l">
            신청 링크
          </p>
          <div className={s.lkRow}>
            <p className={s.lk} aria-labelledby="bc-link-l">
              {link ?? "링크를 불러오는 중입니다."}
            </p>
            <button
              className="btn btn--line"
              type="button"
              disabled={!link}
              onClick={() => {
                if (!link) return;
                if (typeof navigator === "undefined" || !navigator.clipboard) {
                  setCopyMsg("복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요.");
                  return;
                }
                navigator.clipboard.writeText(link).then(
                  () => setCopyMsg("링크를 복사했습니다."),
                  () => setCopyMsg("복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요."),
                );
              }}
            >
              링크 복사
            </button>
          </div>
          <p className="hint" role="status">
            {copyMsg}
          </p>
        </div>
      </>
    );
    // 만든 뒤에는 「완료」 하나 — 신청 관리는 내 선물함 목록에서 연다(2026-11-11 사용자 「만들고 난 뒤 선물 관리 들어가는게 불필요」)
    footer = (
      <button className="btn" type="button" onClick={close}>
        완료
      </button>
    );
  } else {
    const nameShown = name.trim();
    const meta = [isCapacityInRange(capNumber) ? `${capNumber}명` : null, isPublic ? "공개" : "비공개"]
      .filter(Boolean)
      .join(" · ");
    body = (
      <form id="bc-form" className={s.createForm} onSubmit={submit} noValidate>
        {/* 만들어질 선물함 요약 — 입력에 따라 바로 바뀐다(17-3 2)). 옅은 채움 하나, 테두리 없음(16-2 2)·16-4).
            이름 전에는 흐린 「새 선물함」 — 아래 칸 이름(「선물함 이름」)과 글자가 달라 입력된 값으로 읽히지 않고, 줄 높이가 그대로다(2026-12-06 사용자 「추천대로」 안 1).
            낭독기에는 칸을 지날 때 같은 값을 이미 들으므로 숨긴다 */}
        <div className={s.preview} aria-hidden="true">
          <span className={s.previewIco}>
            <GiftIcon />
          </span>
          <span className={s.previewText}>
            <span className={nameShown ? s.previewName : `${s.previewName} ${s.previewEmpty}`}>{nameShown || "새 선물함"}</span>
            <span className={s.previewMeta}>{meta}</span>
          </span>
        </div>

        <div>
          <div className={s.fieldHead}>
            <label htmlFor="bc-name">선물함 이름</label>
            <CharCount id="bc-name-count" value={name} max={BOX_NAME_MAX} />
          </div>
          <input
            ref={nameRef}
            id="bc-name"
            className={errors.name ? `input ${s.inputErr}` : "input"}
            type="text"
            autoComplete="off"
            maxLength={BOX_NAME_MAX}
            value={name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "bc-name-err bc-name-count" : "bc-name-count"}
            onChange={(e) => {
              setName(e.target.value);
              clearError("name");
            }}
          />
          {errorLine("bc-name-err", errors.name)}
        </div>

        <div>
          <div className={s.fieldHead}>
            <label htmlFor="bc-desc">
              간단한 설명 <span className={s.optional}>(선택)</span>
            </label>
            <CharCount id="bc-desc-count" value={description} max={BOX_DESCRIPTION_MAX} />
          </div>
          <input
            ref={descRef}
            id="bc-desc"
            className={errors.description ? `input ${s.inputErr}` : "input"}
            type="text"
            autoComplete="off"
            maxLength={BOX_DESCRIPTION_MAX}
            value={description}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? "bc-desc-err bc-desc-count" : "bc-desc-count"}
            onChange={(e) => {
              setDescription(e.target.value);
              clearError("description");
            }}
          />
          {errorLine("bc-desc-err", errors.description)}
        </div>

        <div>
          <div className={s.fieldHead}>
            <label htmlFor="bc-count">
              받을 인원<span className={s.range}>{`1~${BOX_CAPACITY_MAX}명`}</span>
            </label>
          </div>
          {/* 숫자 칸(− / +)과 빠른 선택 칩이 한 줄 — 안 들어가면 칩이 아래 줄로(17-5 2)) */}
          <div className={s.capRow}>
            <div className={errors.capacity ? `${s.stepper} ${s.stepperErr}` : s.stepper}>
              <button type="button" className={s.stepBtn} aria-label="1명 줄이기" onClick={() => setCap(stepCapacity(capacity, -1))}>
                <MinusIcon />
              </button>
              <input
                ref={capRef}
                id="bc-count"
                className={s.stepInput}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={capacity}
                aria-invalid={errors.capacity ? true : undefined}
                aria-describedby={errors.capacity ? "bc-count-err" : undefined}
                onChange={(e) => setCap(capacityDigits(e.target.value))}
                onBlur={() => setCapacity((v) => clampCapacity(v))}
              />
              <span className={s.stepUnit} aria-hidden="true">
                명
              </span>
              <button type="button" className={s.stepBtn} aria-label="1명 늘리기" onClick={() => setCap(stepCapacity(capacity, 1))}>
                <PlusIcon />
              </button>
            </div>
            <div className={s.quick} role="group" aria-label="받을 인원 빠른 선택">
              {BOX_CAPACITY_QUICK.map((n) => (
                <button key={n} type="button" className="chip" aria-pressed={capNumber === n} onClick={() => setCap(String(n))}>
                  {capNumber === n ? <CheckIcon /> : null}
                  {`${n}명`}
                </button>
              ))}
            </div>
          </div>
          {errorLine("bc-count-err", errors.capacity)}
        </div>

        {/* 공개 범위 — 고르는 카드 둘, 카드마다 고르면 어떻게 되는지 한 줄(17-5 3)). 고른 카드는 하늘 면 + 진한 테두리 + 채운 점(16-3 5)) */}
        <fieldset className={s.scope}>
          <legend>공개 범위</legend>
          <div className={s.scopeGrid}>
            <label className={s.scopeOpt}>
              <input type="radio" name="bc-scope" checked={isPublic} onChange={() => setIsPublic(true)} />
              <span>
                <b>공개</b>
                <small>내 팬꾹에 보이고, 팬이 거기서 신청합니다.</small>
              </span>
            </label>
            <label className={s.scopeOpt}>
              <input type="radio" name="bc-scope" checked={!isPublic} onChange={() => setIsPublic(false)} />
              <span>
                <b>비공개</b>
                <small>내 팬꾹에 보이지 않고, 신청 링크로만 신청합니다.</small>
              </span>
            </label>
          </div>
        </fieldset>

        {/* 저장 실패 — 서버는 어느 칸 때문인지 알려 주지 않으므로 칸 아래가 아니라 주 버튼 바로 위(2026-12-06 사용자 「추천대로」) */}
        {saveError ? (
          <p ref={saveErrRef} className={`${s.ferr} ${s.ferrBox}`} role="alert">
            <ErrorIcon />
            <span>{saveError}</span>
          </p>
        ) : null}
      </form>
    );
    // 주 버튼 하나, 폭 전체, 비활성으로 두지 않는다(17-3 3)·5)). 보내는 중에만 aria-disabled
    footer = (
      <button className={`btn ${s.submitFull}`} type="submit" form="bc-form" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
        {busy ? "만드는 중…" : saveError ? "다시 만들기" : "선물함 만들기"}
      </button>
    );
  }

  return (
    <>
      <StepDialog
        open={open}
        title={
          createdId !== null ? (
            <span className={s.doneTitle}>
              <DoneIcon />
              <span>선물함을 만들었습니다</span>
            </span>
          ) : (
            "선물함 만들기"
          )
        }
        footer={footer}
        footerAlign="end"
        busy={busy}
        onRequestClose={requestClose}
        returnFocusRef={returnFocusRef}
      >
        {body}
      </StepDialog>
      <ConfirmDialog
        open={discard}
        title="입력한 내용을 지울까요?"
        description={name.trim() ? `선물함 이름 · ${name.trim()}` : undefined}
        onCancel={() => setDiscard(false)}
      >
        <button className="btn btn--line" type="button" onClick={close}>
          지우기
        </button>
        <button className="btn" type="button" onClick={() => setDiscard(false)}>
          계속 만들기
        </button>
      </ConfirmDialog>
    </>
  );
}

/**
 * 입력칸 글자 수 「n / 최대자」 — 한도에서 입력이 멈출 때 왜 멈췄는지 보이게(백로그 2026-11-11, 사용자 2026-11-18 「응」).
 * 선물 보내기 입력칸(gift-register .char-count)과 같은 모양 · 자리(라벨 줄 오른쪽). 낭독기는 입력칸 설명(aria-describedby)으로 칸에 들어갈 때 한 번 읽는다 —
 * 글자마다 읽히지 않게 aria-live 는 두지 않는다.
 */
function CharCount({ id, value, max }: { id: string; value: string; max: number }) {
  const n = charCount(value);
  return (
    <span className={s.charCount} id={id} data-full={n >= max ? "" : undefined}>
      {n} / {max}자
    </span>
  );
}

export function ErrorIcon() {
  return (
    <svg data-icon="line" className="ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle data-duo="" cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

function DoneIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <circle data-duo="" cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.8 2.8L16 10" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3.5" y="8" width="17" height="4" rx="1" />
      <path d="M5 12v7.5h14V12M12 8v11.5M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 12h14M12 5v14" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
