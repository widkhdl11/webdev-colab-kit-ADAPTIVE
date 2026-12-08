"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { MyBox } from "@/entities/revgift-box/api/box-reads";
import { isExcluded, isFull, isReincludeLocked, repickLock } from "@/entities/revgift-box/model/box-status";
import { formatMonthDayTimeKo } from "@/shared/lib/format/datetime";
import { ConfirmDialog } from "@/shared/ui/step-dialog";
import { sendCancelBox, sendCloseBox, sendRepick, sendSetExcluded, type BoxOutcome } from "../api/box-requests";
import { splitApplications, splitForRepick } from "./box-manage-panel";
import s from "./box-manage.module.css";

// 보낼 팬 정하기 — 신청 받는 중인 선물함의 페이지 본문 (UX 명세 creator-revgifts-new 「2026-12-08 바꿀 것」 · revgift-box INV-GB5·GB7·GB8·GB9).
// 목록의 모달은 확인만 하고, 고르기·마감·선물함 취소는 여기서 한다(사용자 2026-12-08).
//   현황+막대 · 닉네임 검색 · 「신청한 팬」 칩(신청 순서 번호 + 체크: 해제 = 제외, 그 자리에서 저장) · 「대기」 칩(대기 순번 + 체크: 마감 때 넣을 사람)
//   아래: 결과 줄 · 안내 두 줄 · 「선물함 취소」(왼쪽) · 「마감하고 상자 고르기」(오른쪽). 마감하면 같은 주소가 상자 선택으로 바뀐다.
// 마감한 선물함(`closed`)이면 상자 선택의 「이전 단계」로 온 것이다(INV-GB8b ①, 사용자 2026-12-08 「가」) — 마감한 채로 다시 고른다:
//   체크마다 그 자리에서 저장(대기도), 정원 잠금 없음, 주소가 이미 지워진 신청은 다시 넣지 못함. 아래 버튼은 「상자 고르기」(마감 없음).
// 판정(주인·상태·받을 인원·주소 사본)은 서버가 한다. 보이는 팬 정보는 닉네임·신청 시각·순번뿐이다(INV-GB9).

const FAILED = "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";

export function BoxPickPage({ box }: { box: MyBox }) {
  const router = useRouter();
  const [rows, setRows] = useState(box.applications);
  // 서버에서 다시 읽은 신청이 오면 목록만 바꿔 끼운다 — 페이지를 새로 그리면(key) 방금 띄운 거부 문구가 사라진다(화면 확인 12-08)
  const [seen, setSeen] = useState(box.applications);
  if (seen !== box.applications) {
    setSeen(box.applications);
    setRows(box.applications);
  }
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelAsk, setCancelAsk] = useState(false);

  const repick = box.status === "closed";
  const { applicants, waitlist } = useMemo(
    () => (repick ? splitForRepick(rows) : splitApplications({ status: box.status, applications: rows })),
    [rows, box.status, repick],
  );
  const applyNo = useMemo(() => new Map(applicants.map((a, i) => [a.id, i + 1])), [applicants]);
  // 대기 순번 — 신청 받는 중이면 DB 순번, 이전 단계면 고르지 않은 대기의 신청 시각 순(DB 순번은 open 에만 있다)
  const waitNo = (r: (typeof waitlist)[number], i: number) => (repick ? i + 1 : r.waitlistNo);
  const isOff = (status: (typeof rows)[number]["status"]) => (repick ? status !== "selected" : isExcluded(status));
  const active = applicants.filter((a) => !isOff(a.status)).length;
  const chosenWait = repick ? 0 : waitlist.filter((w) => picked.has(w.id)).length;
  const total = active + chosenWait;
  const full = !repick && isFull(active, box.capacity);
  const q = query.trim();
  const shownApplicants = q ? applicants.filter((a) => a.nickname.includes(q)) : applicants;
  const shownWait = q ? waitlist.filter((a) => a.nickname.includes(q)) : waitlist;
  const nobody = applicants.length === 0 && waitlist.length === 0;

  const refusal = (o: BoxOutcome<unknown>): string | null => {
    if (o.kind === "ok") return null;
    if (o.kind === "login") {
      router.push(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${box.id}`)}`);
      return null;
    }
    return o.kind === "refused" ? o.message : FAILED;
  };

  // 신청 칩 — 체크 해제가 제외, 다시 체크가 다시 넣기(그 자리에서 저장, INV-GB7). 이전 단계면 대기 칩도 여기로 — 넣기만 있고 저장하면 위 묶음으로 간다(INV-GB8b)
  const toggle = async (id: string, excluded: boolean) => {
    if (busyRow || busy) return;
    setBusyRow(id);
    setError(null);
    const o = repick ? await sendRepick(box.id, id, excluded ? "excluded" : "selected") : await sendSetExcluded(box.id, id, excluded);
    setBusyRow(null);
    if (o.kind === "ok") {
      setRows((all) => all.map((r) => (r.id === id ? { ...r, status: o.data } : r)));
      return;
    }
    setError(refusal(o));
    // 거부되면 그 사이 서버 값이 바뀐 것일 수 있다(다른 신청으로 자리가 참 등) — 현황·잠금을 서버 값으로 다시 그린다(code 리뷰 12-08)
    if (o.kind === "refused") router.refresh();
  };

  // 마감 한 번이 확정 — 고른 대기 신청만 싣는다(INV-GB8). 같은 주소를 다시 읽으면 상자 선택(보낼 팬이 있을 때) 또는 「마감」이 나온다
  // 칩 저장이 끝나기 전에는 마감하지 않는다 — 빼려던 팬이 마감에 먼저 담겨 확정될 수 있다(code 리뷰 12-08)
  const close = async () => {
    if (busy || busyRow) return;
    setBusy(true);
    setError(null);
    const o = await sendCloseBox(box.id, waitlist.filter((w) => picked.has(w.id)).map((w) => w.id));
    setBusy(false);
    if (o.kind === "ok") return router.refresh();
    setError(refusal(o));
  };

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const o = await sendCancelBox(box.id);
    setBusy(false);
    setCancelAsk(false);
    if (o.kind === "ok") return router.refresh();
    setError(refusal(o));
  };

  return (
    <div className={s.stack}>
      <section className={s.mgTop} aria-label="신청 현황">
        <div className={s.mgSt}>
          <p className={s.rNum}>
            <b>{repick ? `보낼 팬 ${active}명` : `신청 ${active}명`}</b>
            <span>{` / ${box.capacity}명${waitlist.length > 0 ? ` · 대기 ${waitlist.length}명` : ""}`}</span>
          </p>
          <div
            className={s.bar}
            role="progressbar"
            aria-label={`${repick ? "보낼 팬" : "신청"} ${active}명 / ${box.capacity}명`}
            aria-valuemin={0}
            aria-valuemax={box.capacity}
            aria-valuenow={Math.min(active, box.capacity)}
          >
            <i style={{ width: `${Math.min(100, Math.round((active / Math.max(1, box.capacity)) * 100))}%` }} />
          </div>
        </div>
        {nobody ? null : (
          <div className={s.pickSearch}>
            <label className="sr-only" htmlFor={`pk-search-${box.id}`}>
              닉네임 검색
            </label>
            <input
              id={`pk-search-${box.id}`}
              className="input"
              type="search"
              placeholder="닉네임 검색"
              value={query}
              maxLength={20}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
      </section>

      {nobody ? (
        <p className={s.none}>아직 신청한 팬이 없습니다.</p>
      ) : shownApplicants.length === 0 && shownWait.length === 0 ? (
        <p className={s.none}>검색 결과가 없습니다.</p>
      ) : (
        <>
          {/* 검색 중이면 결과가 있는 묶음만, 제목 숫자도 찾은 수(전체는 위 현황 줄) — ux 리뷰 12-08 */}
          {shownApplicants.length > 0 ? (
            <section aria-labelledby={`pk-a-${box.id}`}>
              <h2 className={s.pkH} id={`pk-a-${box.id}`}>
                신청한 팬 <span className={s.count}>{`${shownApplicants.length}명`}</span>
              </h2>
              <ul className={`${s.pgrid} ${s.pgridPage}`}>
                {shownApplicants.map((r) => {
                  const off = isOff(r.status);
                  // 다시 넣기는 정원 안에서만(INV-GB5·GB7) · 이전 단계면 주소가 남은 신청만(INV-GB8b)
                  // 이전 단계 — 주소가 지워진 신청·마지막 보낼 팬은 누르기 전에 막고 이유를 보인다(INV-GB8b, ux 리뷰 12-08)
                  const why = repick ? repickLock(r.status, r.addressKept, active) : null;
                  const gone = why === "gone";
                  const lastOne = why === "last";
                  const locked = repick ? gone || lastOne : isReincludeLocked(r.status, full);
                  const no = applyNo.get(r.id);
                  return (
                    <li key={r.id}>
                      <label className={lastOne ? `${s.pchip} ${s.isHeld}` : locked ? `${s.pchip} ${s.isOff} ${s.isLocked}` : off ? `${s.pchip} ${s.isOff}` : s.pchip}>
                        <span className={s.mNo} aria-hidden="true">
                          {no}
                        </span>
                        <span className={s.pcT}>
                          <span className={s.cmN} title={r.nickname}>
                            {r.nickname}
                          </span>
                          <span className={s.cmW} title={off ? `제외됨 · ${formatMonthDayTimeKo(r.appliedAt)}` : formatMonthDayTimeKo(r.appliedAt)}>
                            {off ? `제외됨 · ${formatMonthDayTimeKo(r.appliedAt)}` : formatMonthDayTimeKo(r.appliedAt)}
                          </span>
                          {locked ? (
                            <span className={`${s.cmW} ${s.cmWrap}`} id={`pk-full-${r.id}`}>
                              {gone ? "주소가 지워져 다시 넣을 수 없습니다" : lastOne ? "보낼 팬이 한 명은 있어야 합니다" : "받을 인원이 다 찼습니다"}
                            </span>
                          ) : null}
                        </span>
                        <input
                          type="checkbox"
                          checked={!off}
                          aria-disabled={locked || undefined}
                          aria-describedby={locked ? `pk-full-${r.id}` : undefined}
                          aria-label={`${no}번 ${r.nickname} 보낼 팬에 넣기`}
                          aria-busy={busyRow === r.id || undefined}
                          // 막힌 칩은 초점은 받되(이유 줄을 읽게) 누름은 무시한다 — design-rules 「못 하는 행동」(ui 리뷰 12-08)
                          onChange={(e) => (locked ? undefined : void toggle(r.id, !e.target.checked))}
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          {shownWait.length > 0 ? (
            <section aria-labelledby={`pk-w-${box.id}`}>
              <h2 className={s.pkH} id={`pk-w-${box.id}`}>
                대기 <span className={s.count}>{`${shownWait.length}명`}</span>
              </h2>
              <ul className={`${s.pgrid} ${s.pgridWait}`}>
                {shownWait.map((r) => {
                  const on = !repick && picked.has(r.id);
                  const gone = repick && repickLock(r.status, r.addressKept, active) === "gone";
                  const no = waitNo(r, waitlist.indexOf(r));
                  return (
                    <li key={r.id}>
                      <label className={gone ? `${s.pchip} ${s.isOff} ${s.isLocked}` : on ? s.pchip : `${s.pchip} ${s.isOff}`}>
                        <span className={s.mNo} aria-hidden="true">
                          {no}
                        </span>
                        <span className={s.pcT}>
                          <span className={s.cmN} title={r.nickname}>
                            {r.nickname}
                          </span>
                          <span className={s.cmW} title={`대기 ${no}번 · ${formatMonthDayTimeKo(r.appliedAt)}`}>{`대기 ${no}번 · ${formatMonthDayTimeKo(r.appliedAt)}`}</span>
                          {gone ? (
                            <span className={`${s.cmW} ${s.cmWrap}`} id={`pk-gone-${r.id}`}>
                              주소가 지워져 다시 넣을 수 없습니다
                            </span>
                          ) : null}
                        </span>
                        <input
                          type="checkbox"
                          checked={on}
                          aria-disabled={gone || undefined}
                          aria-describedby={gone ? `pk-gone-${r.id}` : undefined}
                          aria-label={`${r.nickname} 대기 ${no}번 보낼 팬에 넣기`}
                          aria-busy={busyRow === r.id || undefined}
                          onChange={(e) =>
                            gone
                              ? undefined
                              : repick
                              ? void toggle(r.id, false)
                              : setPicked((cur) => {
                                  const next = new Set(cur);
                                  if (e.target.checked) next.add(r.id);
                                  else next.delete(r.id);
                                  return next;
                                })
                          }
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <section className={s.pickFoot} aria-label={repick ? "상자 고르기" : "마감"}>
        {nobody ? null : (
          <p className={s.pickres}>
            <b>{waitlist.length > 0 && !repick ? `보낼 팬 ${active}명 + 대기 ${chosenWait}명 = ${total}명` : `보낼 팬 ${active}명`}</b>
            <span>{`받을 인원 ${box.capacity}명`}</span>
          </p>
        )}
        <div className={s.pnotes}>
          {repick ? (
            // 이전 단계 — 보낼 팬은 늘 한 명 이상이다(마지막 한 명은 뺄 수 없다). 사본은 「다음」에서 지운다(INV-GB7 2026-12-08)
            <p>선택하지 않은 팬의 주소는 상자 선택에서 「다음」을 누를 때 지웁니다.</p>
          ) : total === 0 ? (
            // 신청 0명과 「신청은 있지만 모두 제외」는 사실이 다르다 — 앞은 신청이 없고, 뒤는 보낼 팬이 없다(ux 리뷰 12-08)
            <p>{nobody ? "신청한 팬이 없습니다. 마감하면 이 선물함은 끝납니다." : "보낼 팬이 없습니다. 마감하면 이 선물함은 끝납니다."}</p>
          ) : (
            <>
              <p>마감하면 새 신청을 받지 않습니다.</p>
              <p>선택하지 않은 팬의 주소는 상자 선택에서 「다음」을 누를 때 지웁니다.</p>
            </>
          )}
        </div>
        <div role="alert">{error ? <p className="err">{error}</p> : null}</div>
        <div className={s.stepBar}>
          <button className="btn btn--line" type="button" disabled={busy} onClick={() => setCancelAsk(true)}>
            선물함 취소
          </button>
          {repick ? (
            // 마감은 이미 했다 — 체크마다 저장했으니 상자 선택 주소로 돌아가기만 한다(저장 중이면 기다린다)
            <button
              className="btn"
              type="button"
              aria-disabled={busyRow !== null || undefined}
              onClick={() => {
                if (busyRow) return;
                router.push(`/creator/revgift-boxes/${box.id}`);
                router.refresh();
              }}
            >
              상자 고르기
            </button>
          ) : (
            <button className="btn" type="button" onClick={() => void close()} aria-busy={busy || undefined} aria-disabled={busy || busyRow !== null || undefined}>
              {busy ? "마감하는 중…" : total > 0 ? "마감하고 상자 고르기" : "마감하기"}
            </button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={cancelAsk}
        centered
        title="선물함을 취소할까요?"
        description="신청한 팬의 주소는 바로 삭제되고, 이 선물함으로는 선물을 보낼 수 없습니다."
        onCancel={() => setCancelAsk(false)}
      >
        <button className="btn btn--line" type="button" disabled={busy} onClick={() => setCancelAsk(false)}>
          닫기
        </button>
        <button className="btn" type="button" onClick={() => void cancel()} aria-busy={busy || undefined} aria-disabled={busy || undefined}>
          선물함 취소
        </button>
      </ConfirmDialog>
    </div>
  );
}
