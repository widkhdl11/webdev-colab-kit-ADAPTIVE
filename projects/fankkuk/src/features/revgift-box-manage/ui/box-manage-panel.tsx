"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type RefObject } from "react";
import type { BoxApplication, MyBox } from "@/entities/revgift-box/api/box-reads";
import { BOX_STATUS_NAME, isClosedEmpty, isExcluded, isFull, isWaitlisted } from "@/entities/revgift-box/model/box-status";
import { formatDateTime, formatMonthDayTimeKo } from "@/shared/lib/format/datetime";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import d from "@/shared/ui/dialog-parts.module.css";
import { StepDialog } from "@/shared/ui/step-dialog";
import { sendCancelBox, sendRenewInvite } from "../api/box-requests";
import s from "./box-manage.module.css";

// 신청 관리 (revgift-box INV-GB5·GB7·GB8·GB9 · UX 명세 creator-revgifts-new 「2026-11-10 시안 승인」·「2026-12-08 바꿀 것」 · design-rules 43절).
// BoxManageDialog — 신청 받는 중인 선물함의 확인용 모달. 목록 위에 뜨고 주소는 바뀌지 않는다(2026-12-08 사용자 「모달은 간단하게 확인」).
//   머리(고정): 이름 · 링크 복사(0명이면 채움) · 닫기 / 꼬리표. 본문(스크롤): 현황+막대 · (비공개면) 링크 다시 만들기 · 신청한 팬(신청 순서 번호) · 대기(순번) — 체크 없음.
//   아래: 「보낼 팬 정하기」 하나 → 같은 선물함 주소의 페이지(box-pick-page)에서 제외·다시 넣기·대기 넣기·마감·선물함 취소를 한다.
// BoxManagePanel — 신청 받는 중이 아닌 선물함(마감 뒤 단계 화면이 없는 상태)의 읽기 전용 목록 + 선물함 취소.
// 보이는 팬 정보는 닉네임·신청 시각·순번뿐이다(INV-GB9 — 읽기 함수가 그 칸만 준다). 제외·마감·취소의 판정(주인·상태·받을 인원)은 서버가 한다.

/** 신청 시각 순, 같으면 신청 id 순 — DB 대기 순번 함수(revgift_box_waitlist_no 의 (applied_at, id))와 같은 기준이다. 신청 순서 번호는 이 순서의 1부터(2026-12-08 사용자 「신청 순서대로, 순서를 볼 수 있게」).
 *  비교는 글자 코드 순 — 지역 설정에 따라 순서가 바뀌는 localeCompare 를 쓰지 않는다 */
const codeOrder = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const byAppliedAt = (a: BoxApplication, b: BoxApplication) => codeOrder(a.appliedAt, b.appliedAt) || codeOrder(a.id, b.id);

/** 신청 관리에 보이는 신청 — 신청(제외 포함, 신청 시각 순)과 대기(순번 순)로 나눈다. 신청 취소·마감 뒤 단계의 줄은 여기 오지 않는다 */
export function splitApplications(box: Pick<MyBox, "status" | "applications">): { applicants: BoxApplication[]; waitlist: BoxApplication[] } {
  const applicants = box.applications.filter((a) => a.status === "applied" || a.status === "excluded").sort(byAppliedAt);
  const waitlist = box.applications
    .filter((a) => isWaitlisted(a.status, box.status))
    .sort((a, b) => (a.waitlistNo ?? 0) - (b.waitlistNo ?? 0));
  return { applicants, waitlist };
}

/** 「이전 단계」로 돌아간 보낼 팬 정하기(마감한 채, INV-GB8b ①) — 보낼 팬·제외는 위 묶음(신청 시각 순), 고르지 않은 대기는 아래 묶음(신청 시각 순).
 *  마감 때 고른 대기 신청은 보낼 팬이 돼 위 묶음에 온다. DB 대기 순번은 신청 받는 중에만 있어서 아래 묶음의 번호는 이 순서의 1부터다 */
export function splitForRepick(applications: readonly BoxApplication[]): { applicants: BoxApplication[]; waitlist: BoxApplication[] } {
  return {
    applicants: applications.filter((a) => a.status === "selected" || a.status === "excluded").sort(byAppliedAt),
    waitlist: applications.filter((a) => a.status === "waitlisted").sort(byAppliedAt),
  };
}

export function BoxManageDialog({
  box,
  applyUrl,
  open,
  onClose,
  returnFocusRef,
}: {
  box: MyBox;
  applyUrl: string;
  open: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const [link, setLink] = useState(applyUrl);
  const [linkMsg, setLinkMsg] = useState("");

  const { applicants, waitlist } = useMemo(() => splitApplications(box), [box]);
  const active = applicants.filter((a) => !isExcluded(a.status)).length;
  const full = isFull(active, box.capacity);
  const nobody = applicants.length === 0 && waitlist.length === 0;
  const pickHref = `/creator/revgift-boxes/${box.id}`;

  const copy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      setLinkMsg("복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요.");
      return;
    }
    navigator.clipboard.writeText(link).then(
      () => setLinkMsg("링크를 복사했습니다."),
      () => setLinkMsg("복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요."),
    );
  };

  const renew = async () => {
    setLinkMsg("");
    const o = await sendRenewInvite(box.id);
    if (o.kind === "ok") {
      const url = new URL(link);
      url.searchParams.set("invite", o.data);
      setLink(url.toString());
      setLinkMsg("새 링크를 만들었습니다. 이전 링크로는 신청할 수 없습니다.");
      return;
    }
    if (o.kind === "login") {
      router.push(`/login?next=${encodeURIComponent(pickHref)}`);
      return;
    }
    setLinkMsg(o.kind === "refused" ? o.message : "링크를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
  };

  return (
    <StepDialog
      open={open}
      tall={!nobody}
      title={box.name}
      headExtra={
        <button className={nobody ? "btn btn--sm" : "btn btn--sm btn--line"} type="button" onClick={copy}>
          <LinkIcon />
          링크 복사
        </button>
      }
      tags={
        <>
          {box.description ? <p className={s.boxDesc}>{box.description}</p> : null}
          <span className="tag tag--dot tag--info">{BOX_STATUS_NAME.open}</span>
          {full ? <span className={`tag tag--line ${s.tLine}`}>인원 마감</span> : null}
          <span className={`tag tag--line ${s.tLine}`}>{box.isPublic ? "공개" : "비공개"}</span>
          <p className={s.linkMsg} role="status">
            {linkMsg}
          </p>
        </>
      }
      bodyLabel={nobody ? undefined : "신청한 팬"}
      onRequestClose={onClose}
      returnFocusRef={returnFocusRef}
      footer={
        <Link className="btn" href={pickHref} onClick={onClose}>
          보낼 팬 정하기
        </Link>
      }
    >
      <div className={s.mgTop}>
        <div className={s.mgSt}>
          <p className={s.rNum}>
            <b>{`신청 ${active}명`}</b>
            <span>{` / ${box.capacity}명${waitlist.length > 0 ? ` · 대기 ${waitlist.length}명` : ""}`}</span>
          </p>
          <div
            className={s.bar}
            role="progressbar"
            aria-label={`신청 ${active}명 / ${box.capacity}명`}
            aria-valuemin={0}
            aria-valuemax={box.capacity}
            aria-valuenow={Math.min(active, box.capacity)}
          >
            <i style={{ width: `${Math.min(100, Math.round((active / Math.max(1, box.capacity)) * 100))}%` }} />
          </div>
        </div>
        {box.isPublic ? null : (
          <div className={s.renew}>
            <button className="btn btn--line btn--sm" type="button" onClick={() => void renew()}>
              링크 다시 만들기
            </button>
          </div>
        )}
      </div>
      {nobody ? (
        <p className={s.none}>아직 신청한 팬이 없습니다.</p>
      ) : (
        <>
          {applicants.length > 0 ? (
            <section aria-labelledby={`mg-a-${box.id}`}>
              <h3 className={s.pkH} id={`mg-a-${box.id}`}>
                신청한 팬 <span className={s.count}>{`${applicants.length}명`}</span>
              </h3>
              <ol className={s.pgrid}>
                {applicants.map((r, i) => {
                  const off = isExcluded(r.status);
                  return (
                    <li key={r.id} className={off ? `${s.pchip} ${s.isOff} ${s.vchip}` : `${s.pchip} ${s.vchip}`}>
                      <span className={s.mNo}>{i + 1}</span>
                      <span className={s.pcT}>
                        <span className={s.cmN} title={r.nickname}>
                          {r.nickname}
                        </span>
                        <span className={s.cmW} title={off ? `제외됨 · ${formatMonthDayTimeKo(r.appliedAt)}` : formatMonthDayTimeKo(r.appliedAt)}>
                          {off ? `제외됨 · ${formatMonthDayTimeKo(r.appliedAt)}` : formatMonthDayTimeKo(r.appliedAt)}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
          {waitlist.length > 0 ? (
            <section aria-labelledby={`mg-w-${box.id}`}>
              <h3 className={s.pkH} id={`mg-w-${box.id}`}>
                대기 <span className={s.count}>{`${waitlist.length}명`}</span>
              </h3>
              <ol className={`${s.pgrid} ${s.pgridWait}`}>
                {waitlist.map((r) => (
                  <li key={r.id} className={`${s.pchip} ${s.isOff} ${s.vchip}`}>
                    <span className={s.mNo}>{r.waitlistNo}</span>
                    <span className={s.pcT}>
                      <span className={s.cmN} title={r.nickname}>
                        {r.nickname}
                      </span>
                      <span className={s.cmW} title={`대기 ${r.waitlistNo}번 · ${formatMonthDayTimeKo(r.appliedAt)}`}>{`대기 ${r.waitlistNo}번 · ${formatMonthDayTimeKo(r.appliedAt)}`}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      )}
    </StepDialog>
  );
}

function LinkIcon() {
  return (
    <svg data-icon="line" className={s.ico} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}

type Sheet = "cancel" | null;

/** 신청 받는 중이 아닌 선물함 — 읽기 전용 신청 목록 + (마감·팬꾹으로 배송하기 동안) 선물함 취소 */
export function BoxManagePanel({ box }: { box: MyBox }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const rows = box.applications;

  const confirm = async () => {
    if (busy || !sheet) return;
    setBusy(true);
    setSheetError(null);
    const o = await sendCancelBox(box.id);
    setBusy(false);
    if (o.kind === "ok") {
      setSheet(null);
      router.refresh();
      return;
    }
    if (o.kind === "login") {
      router.push(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${box.id}`)}`);
      return;
    }
    setSheetError(o.kind === "refused" ? o.message : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  };

  return (
    <div className={s.stack}>
      <section aria-labelledby="box-fans-h">
        <h2 id="box-fans-h" className={s.secH}>
          신청한 팬 <span className={s.count}>{`${rows.filter((r) => !isExcluded(r.status)).length}명 / ${box.capacity}명`}</span>
        </h2>
        {rows.length === 0 ? (
          <p className={s.none}>신청한 팬이 없습니다.</p>
        ) : (
          <ul className={s.rows}>
            {rows.map((r) => (
              <li key={r.id} className={isExcluded(r.status) ? `${s.row} ${s.off}` : s.row}>
                <span className={s.nick} title={r.nickname}>
                  {r.nickname}
                </span>
                <span className={s.when}>{formatDateTime(r.appliedAt)}</span>
                {isExcluded(r.status) ? <span className="tag">제외</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {["closed", "awaiting_box"].includes(box.status) && !isClosedEmpty(box) ? (
        <div className={s.actions}>
          <button className="btn btn--line" type="button" onClick={() => setSheet("cancel")}>
            선물함 취소
          </button>
        </div>
      ) : null}

      <BottomSheet
        open={sheet !== null}
        centered
        title="선물함을 취소할까요?"
        busy={busy}
        onClose={() => {
          setSheet(null);
          setSheetError(null);
        }}
      >
        <div className={d.stack}>
          <p className={d.note}>신청한 팬의 주소는 바로 삭제되고, 이 선물함으로는 선물을 보낼 수 없습니다.</p>
          <div role="alert">{sheetError ? <p className="err">{sheetError}</p> : null}</div>
          <div className={`${d.btns} ${d.two}`}>
            <button className="btn btn--line" type="button" onClick={() => setSheet(null)} disabled={busy}>
              닫기
            </button>
            <button className="btn" type="button" onClick={() => void confirm()} aria-busy={busy || undefined} aria-disabled={busy || undefined}>
              선물함 취소
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
