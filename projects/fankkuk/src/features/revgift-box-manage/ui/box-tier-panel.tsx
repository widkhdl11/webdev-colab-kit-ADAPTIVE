"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MyBox, PriceTable } from "@/entities/revgift-box/api/box-reads";
import { CHOSEN_TIERS, estimateKrw, TIER_NAME, TIER_RULE, type ChosenTier } from "@/entities/revgift-box/model/box-tiers";
import { sendSubmitTiers } from "../api/box-requests";
import s from "./box-manage.module.css";

// 2페이지 — 상자 선택 (revgift-box INV-GB1·GB12·GB13 · UX 명세 creator-revgifts-new.md 「2페이지」 tier_empty·tier_partial·tier_full).
// 담길 팬마다 구간을 고르고 「다음」. 예상 금액은 표시일 뿐이다 — 명세서는 실측 뒤 서버가 실측 구간으로 계산한다(INV-GB13).
// 「다음」은 모든 팬의 구간을 골랐을 때만 누를 수 있고, 판정은 서버가 다시 한다(구간 없는 신청이 있으면 거부, INV-GB1 S1c).

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export function BoxTierPanel({ box, price }: { box: MyBox; price: PriceTable }) {
  const router = useRouter();
  const selected = box.applications.filter((a) => a.status === "selected");
  const [tiers, setTiers] = useState<Record<string, ChosenTier | null>>(() => Object.fromEntries(selected.map((a) => [a.id, a.chosenTier])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = selected.map((a) => tiers[a.id] ?? null);
  const done = chosen.every((t) => t !== null);
  const estimate = estimateKrw(chosen, price);
  const setAll = (t: ChosenTier) => setTiers(Object.fromEntries(selected.map((a) => [a.id, t])));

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
    <div className={s.stack}>
      <section aria-labelledby="tier-fees">
        <h2 className={s.secH} id="tier-fees">
          상자 크기별 택배비
        </h2>
        <ul className={s.fees}>
          {CHOSEN_TIERS.map((t) => (
            <li key={t} className={s.fee}>
              <img
                className={`${s.feeImg} ${s[`feeImg_${t}`] ?? ""}`}
                src={t === "medium" ? "/images/home/gift-box-medium.png" : t === "large" ? "/images/home/gift-box-large.png" : "/images/home/gift-box-small.png"}
                alt=""
                aria-hidden="true"
                width={96}
                height={96}
              />
              <span className={s.feeName}>{TIER_NAME[t]}</span>
              <span className={s.feeRule}>
                세 변 합 {TIER_RULE[t].sizeCm}cm · {TIER_RULE[t].weightKg}kg
              </span>
              <span className={s.feeKrw}>{won(price.fees[t])}</span>
            </li>
          ))}
        </ul>
        <ul className={s.notes}>
          <li>크기와 무게 중 큰 쪽으로 정합니다.</li>
          <li>세 변 합 140cm 또는 15kg을 넘는 선물은 개인접수로 바뀌어 우체국 실비로 청구합니다.</li>
          <li>팬마다 서비스료 {won(price.serviceFeeKrw)}이 더해집니다.</li>
        </ul>
      </section>

      <section aria-labelledby="tier-list">
        <div className={s.listHead}>
          <h2 className={s.secH} id="tier-list">
            상자 선택<span className={s.count}>{selected.length}명</span>
          </h2>
          <div className={s.linkBtns}>
            {/* 구간 넷 모두 일괄(2026-12-08 사용자 「전부 중형, 전부 대형도」) */}
            {CHOSEN_TIERS.map((t) => (
              <button key={t} type="button" className="btn btn--line btn--sm" onClick={() => setAll(t)}>
                {`전부 ${TIER_NAME[t]}`}
              </button>
            ))}
          </div>
        </div>
        <ul className={s.rows}>
          {selected.map((a) => (
            <li key={a.id} className={`${s.row} ${s.tierRow}`}>
              <span className={s.nick} title={a.nickname}>
                {a.nickname}
              </span>
              <select
                className={`input ${s.tierSelect}`}
                aria-label={`${a.nickname} 상자 크기`}
                value={tiers[a.id] ?? ""}
                onChange={(e) => setTiers((all) => ({ ...all, [a.id]: (e.target.value || null) as ChosenTier | null }))}
              >
                <option value="">선택</option>
                {CHOSEN_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {TIER_NAME[t]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>

      <div className={s.estimate} aria-live="polite">
        <span>예상 금액</span>
        <strong>{won(estimate)}</strong>
        <span className={s.estimateNote}>사무실 도착 후 실측해 확정됩니다</span>
      </div>
      <div role="alert">{error ? <p className="err">{error}</p> : null}</div>
      {/* 「이전 단계」는 왼쪽(보낼 팬 정하기 — 마감한 채로 다시 고른다, INV-GB8b ①), 「다음」은 오른쪽 끝, 휴대폰은 폭 전체(design-prompt 2-21의 3)·2)) */}
      <div className={s.stepBar}>
        <Link className="btn btn--line" href={`/creator/revgift-boxes/${box.id}?step=pick`}>
          이전 단계
        </Link>
        <button type="button" className="btn" disabled={!done || busy} onClick={submit}>
          {busy ? "저장 중…" : "다음"}
        </button>
      </div>
    </div>
  );
}
