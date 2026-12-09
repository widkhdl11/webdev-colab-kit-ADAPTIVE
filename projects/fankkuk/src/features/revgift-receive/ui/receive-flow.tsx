"use client";

import { statusTagClass } from "@/shared/ui/status-tone";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SealedAddressSendOutcome } from "@/shared/ui/sealed-address-form";
import type { Envelope } from "@/shared/lib/envelope/envelope";
import { TODO_FRAGMENT } from "@/entities/action-item/model/action-items";
import type { ReceivedStage } from "@/entities/revgift/model/received-stage";
import { settledStageCopy } from "@/entities/revgift/ui/received-status";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { acceptRevgift, declineRevgift } from "../api/reply-requests";
import { PROMISE } from "@/shared/config/site-copy";
import s from "./receive-flow.module.css";

// 받은 역조공 하나 — 받기·받지 않기. 시안: docs/design/mockups/site/v18/revgift-receive.html (가운데 한 기둥에 판을 세로로 쌓음)
// 받기를 누르면 받을 주소를 입력하는 판이 열린다(reverse-gift INV-R4·R5, address-protection INV-P17 — 2026-11-08 팬 주소 등록을 없앴다):
//   받는 분 이름·휴대폰 번호·주소를 입력하고 「받기」를 누르면 이 브라우저에서 봉인한 값을 받기 요청에 실어 보낸다 — 서버가 그 봉인을 이 선물에 저장한다.
// 주소 입력 칸은 위젯이 조립해 넘긴다(봉인 공개키·계정 식별값은 위젯이 안다). 보내는 일(받기 요청)은 이 기능이 정해 칸에 넘긴다.
// 2026-10-21(action-center INV-J12·J13): 받은 역조공 상세는 선물 상세 하나(`/gifts/RG-…`)이고, 받기·받지 않기·주소 입력은
//   맨 위 칸(#todo) 안에서만 한다. 칸은 그 몫이 처리할 일 읽기 결과에 있을 때만(todo) — 이 화면이 따로 「받을 수 있는가」를 계산하지 않는다.
// 모양은 시안 v35-part1/revgift-detail.html(design-rules 22절): 보낸 크리에이터·상자 머리가 있는 하늘 판 하나에 받을지 정하는 칸만 크게,
//   「받기」를 누르면 같은 판이 주소 확인으로 바뀐다. 선물 정보·내 주소 열람 기록은 판 아래 접은 칸. 할 일이 없으면 판은 흰 면.

/** 받기 판의 주소 칸 — 위젯이 넘긴다. */
export type ReceiveAddressStep = {
  /** 주소 입력 칸을 그릴 수 있는가(봉인 공개키가 있다). 없으면 입력 대신 안내만 보인다 */
  canEnter: boolean;
  /** 주소 입력 칸 — send 는 봉인된 주소로 받기를 보낸다. 성공하면 onDone */
  renderForm: (p: { send: (envelope: Envelope) => Promise<SealedAddressSendOutcome>; onDone: () => void; onCancel: () => void }) => ReactNode;
  /** canEnter 가 아닐 때 입력 칸 자리에 보이는 안내 */
  missingKeyText: string;
};

export type ReceiveFlowProps = {
  orderNo: string;
  creatorName: string;
  tierName: string;
  tierRule: string;
  stage: ReceivedStage;
  /** 기다리는 중일 때만 쓴다 — 「5일 남음」 */
  daysLeftText: string;
  /** 기다리는 중일 때만 쓴다 — 「10월 8일 오후 3:00까지 정해 주세요」 */
  deadlineText: string;
  address: ReceiveAddressStep;
  /** 이 몫이 처리할 일 읽기 결과에 있다(action-center INV-J13) — 그때만 「지금 할 일」 칸(받기·받지 않기·주소 입력)이 보인다 */
  todo: boolean;
  /** 받기 판들 아래에 붙는 칸(내 주소 열람 기록 — 위젯이 넣는다). */
  children?: ReactNode;
};

/** 주소 판 머리 — 등록 전이면 입력, 바꾸는 중이면 새 주소, 등록돼 있으면 확인(승인 창과 같은 말) */
/** 「5일 남음」 → 큰 숫자 「5일」 + 작은 「남음」(시안 .big small). 띄어쓰기가 없으면 그대로 */
function splitDays(text: string): ReactNode {
  const at = text.lastIndexOf(" ");
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <small>{text.slice(at + 1)}</small>
    </>
  );
}

export function ReceiveFlow(props: ReceiveFlowProps) {
  const { orderNo, creatorName, tierName, tierRule, daysLeftText, deadlineText, address } = props;
  const router = useRouter();
  const [stage, setStage] = useState<ReceivedStage>(props.stage);
  const [stepOpen, setStepOpen] = useState(false);
  // 「받기」로 주소 칸을 한 번이라도 연 뒤 — 그때부터 바뀌는 칸(주소 입력 ↔ 고르는 칸)이 짧게 나타난다(design-prompt 12-7, 처음 열 때는 그대로)
  const [moved, setMoved] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);

  const stepTitle = useRef<HTMLHeadingElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<"step" | "result" | null>(null);

  // 화면이 바뀌면 누른 버튼이 사라진다 — 바뀐 부분의 제목으로 포커스를 옮겨 처음부터 읽게
  useEffect(() => {
    const target = focusNext.current === "step" ? stepTitle.current : focusNext.current === "result" ? resultTitle.current : null;
    focusNext.current = null;
    target?.focus();
  }, [stepOpen, stage]);

  const waiting = stage === "waiting";
  // 받으려면 그 자리에서 주소를 입력해야 한다 — 입력 칸을 그릴 수 없으면(봉인 공개키 없음) 받기 버튼을 두지 않는다
  const canReceive = address.canEnter;

  const openStep = () => {
    setSubmitError(null);
    focusNext.current = "step";
    setMoved(true);
    setStepOpen(true);
  };

  // 입력 칸이 봉인한 주소로 받기를 보낸다(INV-R4). 결과는 칸에 돌려준다 — 거부 문구는 칸이 보인다
  const accept = async (envelope: Envelope): Promise<SealedAddressSendOutcome> => {
    setSubmitError(null);
    const outcome = await acceptRevgift(orderNo, envelope);
    if (outcome.ok) return { kind: "ok" };
    if (outcome.status === 401) return { kind: "login" };
    // 이미 정해졌거나 기한이 지났으면 지금 상태를 다시 읽어 그 안내로 바꾼다
    if (outcome.status === 409) router.refresh();
    return { kind: "refused", message: outcome.message };
  };

  const decline = async () => {
    if (busy) return;
    setBusy(true);
    setDeclineError(null);
    const outcome = await declineRevgift(orderNo);
    setBusy(false);
    setSheetOpen(false);
    if (outcome.ok) {
      focusNext.current = "result";
      setStepOpen(false);
      setStage("declined");
      return;
    }
    if (stepOpen) setSubmitError(outcome.message);
    else setDeclineError(outcome.message);
    if (outcome.status === 409) router.refresh();
  };

  const settled = stage === "waiting" ? null : settledStageCopy(stage);

  const addressBody = () => {
    if (!address.canEnter) {
      return (
        <p className="err" role="status">
          {address.missingKeyText}
        </p>
      );
    }
    return (
      <>
        <p className={`t-lead t-desc ${s.desc}`}>
          주소는 입력한 기기에서 암호화해 전송합니다. 팬꾹은 송장 출력 시에만 주소를 확인하며, {creatorName}님에게는 공개하지 않습니다.
        </p>
        <div role="alert">{submitError ? <p className={`err ${s.alert}`}>{submitError}</p> : null}</div>
        {address.renderForm({
          send: accept,
          onDone: () => {
            focusNext.current = "result";
            setStepOpen(false);
            setStage("accepted");
          },
          onCancel: () => setStepOpen(false),
        })}
      </>
    );
  };

  // 받을지 정하는 칸 — 처리할 일 읽기 결과에 이 몫이 있고 아직 정하지 않았을 때만(INV-J13)
  const showTodo = waiting && props.todo;

  return (
    <>
      {/* 받을지 정하는 칸 하나만 크게(시안 v35-part1/revgift-detail.html .rvcard, design-rules 22절). 칸 id 는 링크 조각 #todo — 처리할 일 읽기 결과에 있을 때만 */}
      <section className={showTodo ? s.rvcard : `${s.rvcard} ${s.calm}`} id={showTodo ? TODO_FRAGMENT : undefined} aria-labelledby="rv-title" data-stepped={moved ? "" : undefined}>
        <img className={s.peek} src="/images/home/icon-gift.webp" alt="" aria-hidden="true" width={96} height={96} />
        <div className={s.who}>
          <span className={`face ${s.face}`} aria-hidden="true">
            {Array.from(creatorName)[0] ?? ""}
          </span>
          <div>
            <h1 className={s.name} id="rv-title">
              {creatorName}님이 보낸 선물
            </h1>
            <p className={s.sub}>
              {tierName} 상자 · 주문번호 {orderNo}
            </p>
          </div>
        </div>
        {showTodo && !stepOpen ? (
          <>
            <div className={s.ask}>
              <div>
                <h2 className={s.askTitle}>선물 수락 여부 선택</h2>
                <p className={s.askSub}>{deadlineText}</p>
              </div>
              <p className={`num-big ${s.days}`}>{splitDays(daysLeftText)}</p>
            </div>
            {canReceive ? null : (
              <p className={s.warn} role="status">
                {address.missingKeyText}
              </p>
            )}
            <div className={s.choice}>
              {canReceive ? (
                <button className="btn" type="button" onClick={openStep}>
                  받기
                </button>
              ) : null}
              <button className="btn btn--line" type="button" onClick={() => setSheetOpen(true)}>
                받지 않기
              </button>
            </div>
            <div role="alert">{declineError ? <p className={`err ${s.alert}`}>{declineError}</p> : null}</div>
            <p className={s.once}>기한 내 선택하지 않으면 자동으로 수락하지 않은 것으로 처리됩니다.</p>
          </>
        ) : null}
        {/* 「받기」를 누르면 같은 칸이 주소 확인으로 바뀐다(코드 흐름 그대로) */}
        {showTodo && stepOpen ? (
          <div className={s.addr}>
            <h2 className={`${s.askTitle} ${s.focusable}`} id="rv-step-title" ref={stepTitle} tabIndex={-1}>
              받을 주소 입력
            </h2>
            {addressBody()}
          </div>
        ) : null}
      </section>

      {stage !== "waiting" ? (
        // 수락 완료는 다음에 일어날 일(단계 줄)이 붙은 완료·결과형이라 왼쪽. 나머지 결과(거절·만료·배송 시작·반송·처분·취소)는 결과 하나와 버튼뿐인 결과 카드라
        // 글자·버튼을 한 가운데 축에 두고, 버튼 둘은 primary 를 오른쪽(휴대폰은 위)에 둔다(design-prompt 2-16 · 2-17 · 2-21 의 8)
        <section className={stage === "accepted" ? `part part--soft ${s.result}` : `part ${s.result} ${s.centered}`} aria-labelledby="rv-result-title">
          {stage === "accepted" ? (
            <>
              <h2 className={`t-title ${s.focusable}`} id="rv-result-title" ref={resultTitle} tabIndex={-1}>
                선물 수락 완료
              </h2>
              <p className={`t-lead t-desc ${s.desc}`}>{creatorName}님의 선물을 받을 주소가 확인되었습니다.</p>
              <ol className={`flow ${s.next}`}>
                <li>
                  <span className="n">1</span>
                  <p className="t-strong">팬꾹 도착 예정</p>
                  <p>{PROMISE.inspection}</p>
                </li>
                <li>
                  <span className="n">2</span>
                  <p className="t-strong">검수 후 배송 · 송장 출력 시에만 주소 확인</p>
                </li>
                <li>
                  <span className="n">3</span>
                  <p className="t-strong">‘받은 선물’에서 배송 시작 여부를 확인해 주세요. 배송이 시작되면 상태가 ‘출고됨’으로 변경됩니다.</p>
                </li>
              </ol>
            </>
          ) : (
            <>
              <h2 className={`t-title ${s.focusable}`} id="rv-result-title" ref={resultTitle} tabIndex={-1}>
                {RESULT_TITLE[stage]}
              </h2>
              {resultBody(stage, creatorName) !== null && <p className={`t-lead t-desc ${s.desc}`}>{resultBody(stage, creatorName)}</p>}
            </>
          )}
          {stage === "accepted" ? (
            // 수락 완료는 왼쪽 정렬 판이라 버튼 줄도 글과 같은 왼쪽 선(2-21 의 10), 순서는 보조 → primary(2-22)
            <div className={`btnrow ${s.links}`}>
              <Link className="btn btn--line" href={SIGNED_IN_HOME}>
                메인으로
              </Link>
              <Link className="btn" href="/me/revgifts">
                받은 선물 보기
              </Link>
            </div>
          ) : (
            <div className={`btnrow ${s.links}`}>
              <Link className="btn btn--line" href={SIGNED_IN_HOME}>
                메인으로
              </Link>
              <Link className="btn" href="/me/revgifts">
                받은 선물 보기
              </Link>
            </div>
          )}
        </section>
      ) : null}

      {/* 접은 칸 — 선물 정보(칸 안 한 줄로도 보임)·내 주소 열람 기록(위젯이 넣는다) */}
      <div className={s.folds}>
        <details className={s.fold}>
          <summary>
            <h2 className={s.foldTitle} id="rv-info-title">
              선물 정보
            </h2>
            <small>{tierName} 상자</small>
          </summary>
          <div className={s.in}>
            <dl className={s.kv}>
              <div>
                <dt>상자 크기</dt>
                <dd>
                  {tierName} 상자 · {tierRule}
                </dd>
              </div>
              <div>
                <dt>주문번호</dt>
                <dd>{orderNo}</dd>
              </div>
              {/* 받기 칸이 위에 있으면 같은 남은 날·기한을 다시 적지 않는다 */}
              {showTodo ? null : (
                <div>
                  <dt>상태</dt>
                  <dd>
                    {settled ? (
                      <span className={statusTagClass(settled.tone)}>{settled.tag}</span>
                    ) : (
                      <>
                        <span className={statusTagClass("warn")}>{daysLeftText}</span> <span className="t-meta">{deadlineText}</span>
                      </>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </details>
        {props.children}
      </div>

      <BottomSheet open={sheetOpen} centered title={`${creatorName}님의 선물을 거절할까요?`} onClose={() => setSheetOpen(false)}>
        <p className="t-desc">거절 사유는 {creatorName}님에게 공개되지 않습니다. 거절 후에는 다시 수락할 수 없습니다.</p>
        <div className={s["sheet-btns"]}>
          <button className="btn btn--line" type="button" onClick={() => setSheetOpen(false)}>
            돌아가기
          </button>
          <button className="btn" type="button" onClick={() => void decline()} aria-disabled={busy || undefined} aria-busy={busy || undefined}>
            받지 않기
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

const RESULT_TITLE: Record<Exclude<ReceivedStage, "waiting" | "accepted">, string> = {
  declined: "선물 수령 거절",
  expired: "수락 기한 만료",
  shipped: "배송 시작",
  returned: "반송 완료",
  disposed: "상자 처분 완료",
  cancelled: "선물 취소",
};

// 이 선물에 복사해 둔 주소는 출고·반송 때 지운다(reverse-gift INV-R9). 등록한 받을 주소는 그대로라 「주소를 지웠다」고 쓰지 않는다.
// 처분(office-workflow INV-W15)은 제목 한 줄로 끝난다 — 덧붙일 사실이 없다.
function resultBody(stage: Exclude<ReceivedStage, "waiting" | "accepted">, creatorName: string): string | null {
  if (stage === "disposed") return null;
  if (stage === "declined") return `거절 사유는 ${creatorName}님에게 공개되지 않습니다.`;
  if (stage === "expired") return `7일 이내 선택하지 않아 수락하지 않은 것으로 처리되었습니다. ${creatorName}님에게는 이유를 알리지 않습니다.`;
  if (stage === "shipped") return "선물이 발송되었습니다.";
  if (stage === "cancelled") return `${creatorName}님이 보낸 선물의 전달이 취소되었습니다.`;
  return `${creatorName}님에게 상자가 반송되었습니다.`;
}
