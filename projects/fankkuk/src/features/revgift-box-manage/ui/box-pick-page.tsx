"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { MyBox } from "@/entities/revgift-box/api/box-reads";
import { isExcluded, isFull, isReincludeLocked, repickLock } from "@/entities/revgift-box/model/box-status";
import { ConfirmDialog } from "@/shared/ui/step-dialog";
import { sendCancelBox, sendCloseBox, sendRepick, sendSetExcluded, type BoxOutcome } from "../api/box-requests";
import { splitApplications, splitForRepick } from "./box-manage-panel";
import s from "./box-manage.module.css";

// 보낼 팬 고르기 — 선물함 마감 1단계 (UX 명세 creator-revgifts-new 「2026-12-09 배치 다시 짜기」 · design-rules 61절 · revgift-box INV-GB5·GB7·GB8·GB9).
// 단계 표시 · 하늘 면 요약판 · 거르는 칩(전체 / 보낼 팬 / 보내지 않는 팬) + 닉네임 검색 · 「받을 인원 안」 칩 격자 + 「대기」 구역 · 아래 고정 줄.
// 체크 동작은 12-08 그대로: 신청 칩 해제 = 제외(그 자리에서 저장), 대기 칩 체크 = 마감 때 넣을 사람(저장 없음). 마감하면 같은 주소가 상자 고르기로 바뀐다.
// 마감한 선물함(`closed`)이면 상자 고르기의 「이전 단계」로 온 것이다(INV-GB8b ①) — 체크마다 저장(대기도), 정원 잠금 없음, 주소가 지워진 신청은 다시 넣지 못함.
// 판정(주인·상태·받을 인원·주소 사본)은 서버가 한다. 보이는 팬 정보는 닉네임·순번뿐이다(INV-GB9).

const FAILED = "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";
// 주소 지우는 때(INV-GB7 Q23 2026-12-09) — 사용자 「그냥 팬꾹에 선물이 도착하면 지워진다고 해라」(2026-12-09)
const ADDRESS_NOTE = "선택하지 않은 팬의 주소는 팬꾹에 선물이 도착하면 지웁니다.";
// 마감하면 끝나는 것은 새 신청뿐이다 — 보낼 팬은 「이전 단계」로 아직 바꿀 수 있다(INV-GB8b). 신청 받는 중에만 보인다(사용자 2026-12-09)
const CLOSE_NOTE = "마감하면 팬이 더 신청할 수 없습니다.";

type Filter = "all" | "on" | "off";

/** 단계 표시(표시만, 누르는 칸 아님) — 1 마감하기(사용자 2026-12-09 「팬고르기 -> 마감하기로」) ── 2 상자 고르기 (design-rules 61절 1) */
export function CloseSteps({ current }: { current: 1 | 2 }) {
  return (
    <ol className={s.cSteps} aria-label="진행 단계">
      <li aria-current={current === 1 ? "step" : undefined} className={current === 2 ? s.isDone : undefined}>
        <span className={s.stepNo} aria-hidden="true">
          {current === 2 ? (
            <svg viewBox="0 0 24 24">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          ) : (
            1
          )}
        </span>
        마감하기
      </li>
      <li className={s.line} aria-hidden="true" />
      <li aria-current={current === 2 ? "step" : undefined}>
        <span className={s.stepNo} aria-hidden="true">
          2
        </span>
        상자 고르기
      </li>
    </ol>
  );
}

/** 「1~K번」 — 하나면 「K번」 */
const range = (from: number | null | undefined, to: number | null | undefined) => (from === to ? `${from}번` : `${from}~${to}번`);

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
  const [filter, setFilter] = useState<Filter>("all");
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
  const everyone = applicants.length + waitlist.length;
  const full = !repick && isFull(active, box.capacity);
  const nobody = everyone === 0;

  // 거르기 — 검색어와 칩을 함께 건다. 「보낼 팬」 = 체크된 칩(신청 칩은 제외 아님, 대기 칩은 고름)
  const q = query.trim();
  const sending = (id: string, status: (typeof rows)[number]["status"], wait: boolean) => (wait ? !repick && picked.has(id) : !isOff(status));
  const keep = (r: (typeof rows)[number], wait: boolean) =>
    (!q || r.nickname.includes(q)) && (filter === "all" || (filter === "on") === sending(r.id, r.status, wait));
  const shownApplicants = applicants.filter((r) => keep(r, false));
  const shownWait = waitlist.filter((r) => keep(r, true));
  const narrowed = q !== "" || filter !== "all";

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

  // 마감 한 번이 확정 — 고른 대기 신청만 싣는다(INV-GB8). 같은 주소를 다시 읽으면 상자 고르기(보낼 팬이 있을 때) 또는 「마감」이 나온다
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

  const over = total - box.capacity;
  const chips: readonly { key: Filter; label: string }[] = [
    { key: "all", label: `전체 ${everyone}` },
    { key: "on", label: `보낼 팬 ${total}` },
    { key: "off", label: `보내지 않는 팬 ${everyone - total}` },
  ];

  return (
    <>
      <div className={s.flowCol}>
        <CloseSteps current={1} />

        <section className={s.cSum} aria-labelledby={`pk-sum-${box.id}`}>
          <div className={s.cSumTop}>
            <div className={s.cSumL}>
              <span className={s.cSumK} id={`pk-sum-${box.id}`}>
                보낼 팬
              </span>
              <p className={s.cSumBig}>
                <b>
                  {total}
                  <span>명</span>
                </b>
                <span className={s.cSumCap}>{`/ 받을 인원 ${box.capacity}명`}</span>
                {/* 받을 인원보다 많이 고르는 것은 막지 않는다 — 대기 넣기는 정원과 무관(INV-GB8). 표시만 */}
                {over > 0 ? <span className="tag tag--warn">{`받을 인원보다 ${over}명 많습니다`}</span> : null}
              </p>
            </div>
            <p className={s.cSumMeta}>{`신청 ${everyone}명 · 대기 ${waitlist.length}명`}</p>
          </div>
          <div
            className={s.bar}
            role="progressbar"
            aria-label={`보낼 팬 ${total}명 / 받을 인원 ${box.capacity}명`}
            aria-valuemin={0}
            aria-valuemax={box.capacity}
            aria-valuenow={Math.min(total, box.capacity)}
          >
            <i style={{ width: `${Math.min(100, Math.round((total / Math.max(1, box.capacity)) * 100))}%` }} />
          </div>
        </section>

        {nobody ? (
          <p className={s.none}>아직 신청한 팬이 없습니다.</p>
        ) : (
          <>
            <div className={s.cBar}>
              <div className={s.quick} role="group" aria-label="거르기">
                {chips.map((c) => (
                  <button key={c.key} className="chip" type="button" aria-pressed={filter === c.key} onClick={() => setFilter(c.key)}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className={s.pickSearch}>
                <label className="sr-only" htmlFor={`pk-search-${box.id}`}>
                  닉네임 검색
                </label>
                <input
                  id={`pk-search-${box.id}`}
                  className="field"
                  type="search"
                  placeholder="닉네임 검색"
                  value={query}
                  maxLength={20}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            {shownApplicants.length === 0 && shownWait.length === 0 ? (
              <p className={s.none}>{q ? "검색 결과가 없습니다." : "해당하는 팬이 없습니다."}</p>
            ) : null}

            {/* 거르는 중이면 결과가 있는 구역만, 구역 이름 옆 숫자도 찾은 수(전체는 위 요약판) — ux 리뷰 12-08 */}
            {shownApplicants.length > 0 ? (
              <section aria-labelledby={`pk-a-${box.id}`}>
                <p className={s.cZone} id={`pk-a-${box.id}`}>
                  <b>{repick ? "신청한 팬" : "받을 인원 안"}</b>{" "}
                  {narrowed ? `${shownApplicants.length}명` : `신청 순서 ${range(1, applicants.length)}`}
                </p>
                <ul className={`${s.pgrid} ${s.cGrid}`}>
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
                            aria-label={`신청 ${no}번 ${r.nickname} 보낼 팬에 넣기`}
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
                <p className={s.cZone} id={`pk-w-${box.id}`}>
                  <b>대기</b> {narrowed ? `${shownWait.length}명` : `대기 ${range(waitNo(waitlist[0], 0), waitNo(waitlist[waitlist.length - 1], waitlist.length - 1))}`}
                </p>
                <ul className={`${s.pgrid} ${s.cGrid}`}>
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
                            aria-label={`대기 ${no}번 ${r.nickname} 보낼 팬에 넣기`}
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
      </div>

      {/* 아래 고정 줄 — 보낼 팬 수와 주 버튼이 스크롤해도 늘 보인다(명세 일 설계 e · design-rules 61절 5) */}
      <section className={s.cDock} aria-label={repick ? "상자 고르기" : "마감"}>
        <div role="alert" className={s.cDockErr}>
          {error ? <p className="err">{error}</p> : null}
        </div>
        <div className={s.cDockRow}>
          <button className="btn btn--line" type="button" disabled={busy} onClick={() => setCancelAsk(true)}>
            선물함 취소
          </button>
          <p className={s.cDockSum}>
            <span className={s.cDockL}>
              보낼 팬 <b>{`${total}명`}</b>
            </span>
            {/* 신청 0명과 「신청은 있지만 모두 제외」는 사실이 다르다 — 앞은 신청이 없고, 뒤는 보낼 팬이 없다(ux 리뷰 12-08). 이전 단계는 보낼 팬이 늘 한 명 이상 */}
            <small>
              {!repick && total === 0
                ? nobody
                  ? "신청한 팬이 없습니다. 마감하면 이 선물함은 끝납니다."
                  : "보낼 팬이 없습니다. 마감하면 이 선물함은 끝납니다."
                : repick
                  ? ADDRESS_NOTE
                  : `${CLOSE_NOTE} ${ADDRESS_NOTE}`}
            </small>
          </p>
          {repick ? (
            // 마감은 이미 했다 — 체크마다 저장했으니 상자 고르기 주소로 돌아가기만 한다(저장 중이면 기다린다)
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
    </>
  );
}
