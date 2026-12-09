"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MyBox, PriceTable } from "@/entities/revgift-box/api/box-reads";
import { CHOSEN_TIERS, estimateParts, TIER_NAME, TIER_RULE, type ChosenTier } from "@/entities/revgift-box/model/box-tiers";
import { sendSubmitTiers } from "../api/box-requests";
import { CloseSteps } from "./box-pick-page";
import s from "./box-manage.module.css";

// 상자 고르기 — 선물함 마감 2단계 (revgift-box INV-GB1·GB12·GB13 · UX 명세 creator-revgifts-new 「2026-12-09 배치 다시 짜기」 · design-rules 61절 6·7).
// 「상자 한 번에 고르기」 라디오 카드 넷(누르면 모든 팬이 그 크기) · 요금 점 목록 · 「팬마다 다르게 정하기」(전체 / 따로 정한 팬, 검색, 접기, 팬마다 네 칸) · 아래 고정 줄.
// 예상 금액은 표시일 뿐이다 — 명세서는 실측 뒤 서버가 실측 구간으로 계산한다(INV-GB13).
// 「다음」은 모든 팬의 크기를 골랐을 때만 누를 수 있고, 판정은 서버가 다시 한다(구간 없는 신청이 있으면 거부, INV-GB1 S1c).

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const NEED_ALL = "모든 팬의 상자를 골라야 합니다.";

type Filter = "all" | "differ";

export function BoxTierPanel({ box, price }: { box: MyBox; price: PriceTable }) {
  const router = useRouter();
  const selected = box.applications.filter((a) => a.status === "selected");
  const [tiers, setTiers] = useState<Record<string, ChosenTier | null>>(() => Object.fromEntries(selected.map((a) => [a.id, a.chosenTier])));
  // 「한 번에 고르기」로 고른 크기 — 처음에는 모든 팬이 같은 크기로 채워져 있으면 그 크기(이전 단계에서 돌아온 경우)
  const [allTier, setAllTier] = useState<ChosenTier | null>(() => {
    const first = selected[0]?.chosenTier ?? null;
    return first && selected.every((a) => a.chosenTier === first) ? first : null;
  });
  // 「팬마다 다르게 정하기」 펼침 — null 은 아직 누르지 않은 처음 상태: PC 는 펼침, 휴대폰(767 이하)은 접힘을 CSS 가 정한다
  // (2026-12-09 사용자 승인 — 추천안). 서버 그림과 첫 화면이 같아 깜빡이거나 밀리지 않는다(ui 리뷰 12-09)
  const [open, setOpen] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = selected.map((a) => tiers[a.id] ?? null);
  const done = chosen.every((t) => t !== null);
  // 금액 나눔은 entities 가 계산한다 — 여기서는 표시만(초기 크리에이터 혜택 인원과 정가 인원을 나눠 적는다)
  const money = estimateParts(chosen, price);
  const picked = chosen.filter((t): t is ChosenTier => t !== null);
  const earlyOn = price.earlyFeeKrw < price.serviceFeeKrw && price.earlyLeft > 0;
  const byTier = CHOSEN_TIERS.map((t) => ({ t, n: picked.filter((x) => x === t).length })).filter((x) => x.n > 0);

  const setAll = (t: ChosenTier) => {
    setAllTier(t);
    setTiers(Object.fromEntries(selected.map((a) => [a.id, t])));
  };
  // 따로 정한 팬 — 한 번에 고른 크기와 다른 팬. 한 번에 고르기를 아직 안 했으면 크기가 정해진 팬(명세 「2026-12-09」)
  const differs = (id: string) => (allTier ? tiers[id] !== allTier : (tiers[id] ?? null) !== null);
  const differCount = selected.filter((a) => differs(a.id)).length;
  const q = query.trim();
  const rowsId = `tier-rows-${box.id}`;
  const shown = selected.filter((a) => (!q || a.nickname.includes(q)) && (filter === "all" || differs(a.id)));

  // 「다음」은 막혀도 초점은 받는다(aria-disabled, design-rules 「누를 수 없는 주 버튼」) — 누름은 여기서 거른다
  const submit = async () => {
    if (!done || busy) return;
    setBusy(true);
    setError(null);
    const o = await sendSubmitTiers(box.id, Object.fromEntries(selected.map((a) => [a.id, tiers[a.id] as ChosenTier])));
    setBusy(false);
    if (o.kind === "ok") return router.refresh();
    if (o.kind === "login") return router.push(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${box.id}`)}`);
    setError(o.kind === "refused" ? o.message : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  };

  return (
    <>
      <div className={s.flowCol}>
        <CloseSteps current={2} />

        <section aria-labelledby="tier-all">
          <h2 className={s.secH} id="tier-all">
            상자 한 번에 고르기
          </h2>
          <p className={s.cDesc}>{`누른 상자가 ${selected.length}명 모두에게 적용됩니다.`}</p>
          <ul className={`${s.fees} ${s.cFees}`} role="radiogroup" aria-labelledby="tier-all">
            {CHOSEN_TIERS.map((t) => {
              const n = picked.filter((x) => x === t).length;
              return (
                <li key={t}>
                  <label className={`${s.fee} ${s.feeOpt}`}>
                    <input type="radio" name={`tier-all-${box.id}`} value={t} checked={allTier === t} onChange={() => setAll(t)} />
                    <img
                      className={`${s.feeImg} ${t === "xsmall" ? s.feeImg_xsmall : ""}`}
                      src={t === "medium" ? "/images/home/gift-box-medium.png" : t === "large" ? "/images/home/gift-box-large.png" : "/images/home/gift-box-small.png"}
                      alt=""
                      aria-hidden="true"
                      width={56}
                      height={56}
                    />
                    <span className={s.feeName}>
                      {TIER_NAME[t]}
                      {allTier === t && n > 0 ? <span className={s.cnt}>{`${n}명`}</span> : null}
                    </span>
                    <span className={s.feeRule}>
                      세 변 합 {TIER_RULE[t].sizeCm}cm · {TIER_RULE[t].weightKg}kg
                    </span>
                    <span className={s.feeKrw}>{won(price.fees[t])}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <ul className={`${s.notes} ${s.cBoxNotes}`}>
            <li>크기와 무게 중 큰 쪽으로 정합니다.</li>
            <li>세 변 합 140cm 또는 15kg을 넘는 선물은 개인접수로 바뀌어 우체국 실비로 청구합니다.</li>
            <li>
              팬마다 서비스료 {won(price.serviceFeeKrw)}이 더해집니다.
              {earlyOn ? ` 초기 크리에이터 혜택으로 이번 달 ${price.earlyLeft}명까지는 ${won(price.earlyFeeKrw)}입니다.` : null}
            </li>
          </ul>
        </section>

        <section aria-labelledby="tier-each">
          <h2 className={`${s.secH} ${s.cEachH}`} id="tier-each">
            팬마다 다르게 정하기
          </h2>
          <div className={s.cEach}>
            <div className={s.cEachHead}>
              <div className={s.quick} role="group" aria-label="거르기">
                <button className="chip" type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                  {`전체 ${selected.length}`}
                </button>
                <button className="chip" type="button" aria-pressed={filter === "differ"} onClick={() => setFilter("differ")}>
                  {`따로 정한 팬 ${differCount}`}
                </button>
              </div>
              <div className={s.cEachTools}>
                <div className={s.pickSearch}>
                  <label className="sr-only" htmlFor={`tier-search-${box.id}`}>
                    닉네임 검색
                  </label>
                  <input
                    id={`tier-search-${box.id}`}
                    className="field"
                    type="search"
                    placeholder="닉네임 검색"
                    value={query}
                    maxLength={20}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                {open === null ? (
                  // 처음 상태 — 폭에 맞는 버튼 하나만 보인다(다른 하나는 CSS 로 숨겨 낭독기에도 없다). 누르면 그 뒤로는 한 버튼
                  <>
                    <FoldButton className={s.foldWide} expanded controls={rowsId} onClick={() => setOpen(false)} />
                    <FoldButton className={s.foldPhone} expanded={false} controls={rowsId} onClick={() => setOpen(true)} />
                  </>
                ) : (
                  <FoldButton expanded={open} controls={rowsId} onClick={() => setOpen(!open)} />
                )}
              </div>
            </div>
            <div id={rowsId} hidden={open === false} className={open === null ? s.rowsDefault : undefined}>
              {shown.length === 0 ? (
                <p className={s.none}>{q ? "검색 결과가 없습니다." : "해당하는 팬이 없습니다."}</p>
              ) : (
                <ul className={s.cRows}>
                  {shown.map((a) => (
                    <li key={a.id} className={s.cRow}>
                      <span className={s.nick} title={a.nickname}>
                        {a.nickname}
                      </span>
                      <span className={s.seg} role="group" aria-label={`${a.nickname} 상자`}>
                        {CHOSEN_TIERS.map((t) => (
                          <button key={t} type="button" aria-pressed={tiers[a.id] === t} onClick={() => setTiers((all) => ({ ...all, [a.id]: t }))}>
                            {TIER_NAME[t]}
                          </button>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 아래 고정 줄 — 예상 금액과 「다음」이 스크롤해도 늘 보인다(명세 일 설계 e · design-rules 61절 5). 「이전 단계」는 왼쪽(INV-GB8b ①) */}
      <section className={s.cDock} aria-label="예상 금액">
        <div role="alert" className={s.cDockErr}>
          {error ? <p className="err">{error}</p> : null}
        </div>
        <div className={s.cDockRow}>
          <Link className="btn btn--line" href={`/creator/revgift-boxes/${box.id}?step=pick`}>
            이전 단계
          </Link>
          <p className={s.cDockSum} aria-live="polite">
            {/* 아무 상자도 고르지 않았을 때 「0원」을 보이면 택배비가 없는 것처럼 읽힌다(사용자 2026-12-09 「왜 택배비는 0원이야」) — 금액 대신 고르라는 말만 */}
            {money.count > 0 ? (
              <>
                <span className={s.cDockL}>
                  예상 금액 <b>{won(money.total)}</b>
                  {byTier.length > 0 ? <em>{byTier.map((x) => `${TIER_NAME[x.t]} ${x.n}`).join(" · ")}</em> : null}
                </span>
                <small>{`택배비 ${won(money.shipping)} + 서비스료 ${won(money.service)}(${serviceParts(money, price)}) · 사무실 도착 후 실측해 확정됩니다`}</small>
              </>
            ) : (
              <span className={s.cDockL}>상자를 고르면 예상 금액이 나옵니다</span>
            )}
            {done ? null : (
              <small className={s.cDockWhy} id={`tier-need-${box.id}`}>
                {NEED_ALL}
              </small>
            )}
          </p>
          <button
            type="button"
            className="btn"
            aria-disabled={!done || busy || undefined}
            aria-busy={busy || undefined}
            aria-describedby={done ? undefined : `tier-need-${box.id}`}
            onClick={() => void submit()}
          >
            {busy ? "저장 중…" : "다음"}
          </button>
        </div>
      </section>
    </>
  );
}

/** 접기/펼치기 — aria-expanded 가 목록이 보이는지와 늘 같다 */
function FoldButton({ expanded, controls, onClick, className }: { expanded: boolean; controls: string; onClick: () => void; className?: string }) {
  return (
    <button className={`btn btn--line ${s.cFold} ${className ?? ""}`} type="button" aria-expanded={expanded} aria-controls={controls} onClick={onClick}>
      {expanded ? "접기" : "펼치기"}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 15 6-6 6 6" />
      </svg>
    </button>
  );
}

/** 서비스료 괄호 안 — 초기 크리에이터 혜택 인원과 정가 인원을 나눠 적는다(사용자 2026-12-09 「300으로 표시하고 혜택이 적용됐음을 표시」) */
function serviceParts(m: { early: number; regular: number }, price: { serviceFeeKrw: number; earlyFeeKrw: number }): string {
  const early = m.early > 0 ? `초기 크리에이터 혜택 ${won(price.earlyFeeKrw)} × ${m.early}명` : "";
  const regular = m.regular > 0 ? `${won(price.serviceFeeKrw)} × ${m.regular}명` : "";
  return [early, regular].filter(Boolean).join(" + ");
}
