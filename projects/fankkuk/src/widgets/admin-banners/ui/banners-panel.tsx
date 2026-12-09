"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BANNER_FRAME, BANNER_SLOT_LABEL, BANNER_SLOTS, BANNER_STATE_LABEL, type AdminBanner, type BannerSlot, type BannerState } from "@/entities/banner/model/banner";
import { postBannerOrder } from "@/features/admin-banner-edit/api/banner-client";
import { BannerForm, type BannerDraft } from "@/features/admin-banner-edit/ui/banner-form";
import a from "@/shared/ui/admin.module.css";
import p from "./banners-panel.module.css";

// 운영자 「광고 배너」 화면 (docs/specs/banners.md INV-Y1·Y2·Y7·Y8·Y11, 2026-12-08 자리별 그림 배너로 고침). 운영자(대표·직원) 누구나.
// 왼쪽: 자리마다 표 하나 — 「큰 배너」(메인·팬 홈·크리에이터 홈·크리에이터 찾기) · 「옆 세로 배너」(메인 오른쪽, 넓은 화면).
//   순서(↑↓, 그 자리 안에서) · 그림 · 누르면 가는 곳(「광고」 표시) · 기간 · 상태(DB 가 계산한 보이는 중·예정·끝남) · 고치기.
// 오른쪽: 올리기·고치기 양식(자리는 만들 때만 고른다, 미리보기 포함). 내리기는 고칠 때 양식 아래 — 페이지 안 확인 창.
// 배너에는 제목이 없다(INV-Y6) — 화면에서는 「큰 배너 2번」처럼 자리와 표 순번으로 부른다.
// 순서를 바꾸면 그 자리의 지금 표 순서 전체를 보낸다(DB 가 그 자리 안에서 1, 2, 3 … 으로 다시 매긴다).

const STATE_CLASS: Record<BannerState, string> = { live: `${a.tag} ${a.tagBrand}`, scheduled: a.tag, ended: a.faint };

/** 2026-10-14 → 10-14 */
const monthDay = (date: string) => date.slice(5);

const labelOf = (slot: BannerSlot, index: number) => `${BANNER_SLOT_LABEL[slot]} ${index + 1}번`;

const WHERE: Record<BannerSlot, string> = {
  main: "메인·팬 홈·크리에이터 홈·크리에이터 찾기의 넘김 칸. 소개 그림 다음에 이 순서로 보여요.",
  side: "메인 오른쪽에 떠 있는 세로 배너(넓은 화면). 보이는 배너가 없으면 칸이 나오지 않아요.",
};

type TableProps = {
  slot: BannerSlot;
  rows: readonly AdminBanner[];
  imageUrls: Readonly<Record<string, string>>;
  editingId: string | null;
  moving: boolean;
  onMove: (slot: BannerSlot, index: number, by: -1 | 1) => void;
  onEdit: (b: AdminBanner, label: string) => void;
};

function SlotTable({ slot, rows, imageUrls, editingId, moving, onMove, onEdit }: TableProps) {
  const headingId = `h-banners-${slot}`;
  const frame = BANNER_FRAME[slot];
  return (
    <section className={p.slot} aria-labelledby={headingId} data-banner-slot-table={slot}>
      <div className={a.sectionH}>
        <h2 id={headingId}>{BANNER_SLOT_LABEL[slot]}</h2>
        <span>{rows.length}개</span>
      </div>
      <p className={p.where}>{WHERE[slot]}</p>
      <div className={`${a.tblWrap} ${p.fit}`}>
        <table className={`${a.tbl} ${p.tbl}`}>
          <caption className="sr-only">{BANNER_SLOT_LABEL[slot]} 목록</caption>
          <colgroup>
            <col className={p.cOrder} />
            <col className={slot === "main" ? p.cImgMain : p.cImgSide} />
            <col />
            <col className={p.cPeriod} />
            <col className={p.cState} />
            <col className={p.cAct} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">순서</th>
              <th scope="col">그림</th>
              <th scope="col">누르면 가는 곳</th>
              <th scope="col">기간</th>
              <th scope="col">상태</th>
              <th scope="col">
                <span className="sr-only">관리</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className={a.empty}>
                  아직 올린 배너가 없어요.
                </td>
              </tr>
            ) : (
              rows.map((b, i) => {
                const label = labelOf(slot, i);
                const url = imageUrls[b.id];
                return (
                  <tr key={b.id}>
                    <td className={a.mono}>
                      {i + 1}
                      <span className={p.moves}>
                        <button type="button" className={p.move} aria-label={`${label} 위로 옮기기`} aria-disabled={i === 0 || moving} onClick={() => onMove(slot, i, -1)}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className={p.move}
                          aria-label={`${label} 아래로 옮기기`}
                          aria-disabled={i === rows.length - 1 || moving}
                          onClick={() => onMove(slot, i, 1)}
                        >
                          ↓
                        </button>
                      </span>
                    </td>
                    <td>
                      {url ? <img className={slot === "main" ? p.thumbMain : p.thumbSide} src={url} width={frame.width} height={frame.height} alt={label} /> : null}
                    </td>
                    <td className={p.link} title={b.link ?? undefined}>
                      {b.isAd ? <span className={`${a.tag} ${p.adTag}`}>광고</span> : null}
                      {b.link ? <span className={a.mono}>{b.link}</span> : <span className={a.faint}>링크 없음</span>}
                    </td>
                    <td className={`${a.mono} ${a.nowrap}`}>
                      {monthDay(b.startsOn)} ~ {b.endsOn ? monthDay(b.endsOn) : "계속"}
                    </td>
                    <td>
                      <span className={STATE_CLASS[b.state]}>{BANNER_STATE_LABEL[b.state]}</span>
                    </td>
                    <td className={a.act}>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnLine}`}
                        onClick={() => onEdit(b, label)}
                        aria-label={`${label} 고치기`}
                        aria-pressed={editingId === b.id}
                      >
                        고치기
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function BannersPanel({ banners, imageUrls }: { banners: readonly AdminBanner[]; imageUrls: Readonly<Record<string, string>> }) {
  const router = useRouter();
  const [editing, setEditing] = useState<BannerDraft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  // 순서를 바꾸면 새 목록이 올 때까지 순서 단추를 막아 둔다 — 낡은 표 순서로 한 번 더 누르지 않게
  useEffect(() => setMoving(false), [banners]);

  const bySlot = (slot: BannerSlot) => banners.filter((b) => b.slot === slot);

  function startEditing(b: AdminBanner, label: string) {
    setEditing({ id: b.id, slot: b.slot, altText: b.altText, link: b.link ?? "", isAd: b.isAd, startsOn: b.startsOn, endsOn: b.endsOn, imageUrl: imageUrls[b.id] ?? null, label });
    setNotice(null);
    requestAnimationFrame(() => document.getElementById("banner-link")?.focus());
  }

  async function move(slot: BannerSlot, index: number, by: -1 | 1) {
    const rows = bySlot(slot);
    const to = index + by;
    if (moving || to < 0 || to >= rows.length) return;
    const ids = rows.map((b) => b.id);
    [ids[index], ids[to]] = [ids[to]!, ids[index]!];
    setMoving(true);
    setNotice(null);
    const outcome = await postBannerOrder(slot, ids);
    if (outcome.kind !== "ok") setMoving(false); // 성공이면 새 목록이 올 때 풀린다
    setNotice(outcome.kind === "ok" ? "순서를 바꿨어요." : outcome.message);
    router.refresh();
  }

  return (
    <div className={p.panel}>
      <div className={a.pageHead}>
        <div>
          <h1>광고 배너</h1>
          <p>자리마다 순서대로 넘어가며 보여요. 글자는 그림 안에 넣어 올려 주세요. 기간이 끝나면 저절로 내려가요.</p>
        </div>
      </div>

      <div className={`${a.split} ${p.split}`}>
        <div className={p.tables}>
          {BANNER_SLOTS.map((slot) => (
            <SlotTable
              key={slot}
              slot={slot}
              rows={bySlot(slot)}
              imageUrls={imageUrls}
              editingId={editing?.id ?? null}
              moving={moving}
              onMove={move}
              onEdit={startEditing}
            />
          ))}
        </div>

        <section className={`${a.card} ${a.sideCard} ${p.side}`} aria-labelledby="h-banner-form">
          <div className={a.sectionH}>
            <h2 id="h-banner-form">{editing ? `${editing.label} 고치기` : "배너 올리기"}</h2>
          </div>
          <BannerForm key={editing?.id ?? "new"} editing={editing} onStopEditing={() => setEditing(null)} onSubmitStart={() => setNotice(null)} onSaved={setNotice} />
          <p role="status" className={a.doneLine} style={{ marginTop: 8 }}>
            {notice}
          </p>
        </section>
      </div>
    </div>
  );
}
