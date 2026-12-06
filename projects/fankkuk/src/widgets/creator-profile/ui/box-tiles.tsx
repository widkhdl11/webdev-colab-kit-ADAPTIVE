"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import s from "./creator-profile.module.css";

// 진행 중인 선물함 — 줄(그림 칸 + 이름·내 신청 뱃지 + 오른쪽 버튼 이름) 격자. 줄 전체가 버튼 하나이고, 누르면 상세 창(휴대폰은 아래에서 올라오는 시트 — 사이트 공용 BottomSheet).
// 칸 수(2026-12-06 재배치): 1개면 카드 폭 한 줄, 2개면 2칸, 3개 이상이면 3칸 — 오른쪽만 비는 줄이 없게(design-prompt 14-10). 좁은 칸은 한 칸(CSS).
// 창 = 그림·이름 → 내 상태 → 설명(있을 때) → 버튼 하나. 닫기 ✕·Esc·바깥 누르기. 신청 입력과 판정은 신청 화면(/gift-boxes/[id])과 서버가 한다.
// 뱃지·버튼은 서버 쪽에서 entities 의 boxEntryOf 로 정해 넘긴다 — 여기서는 그리기만 한다.

export type BoxTileView = { id: string; name: string; description: string | null; badge: string | null; actionLabel: string; href: string };

/** 줄 격자 칸 수 — 마지막 줄이 덜 차지 않게: 1개 1칸 · 2·4개 2칸 · 3·6개 3칸. 5·7개처럼 어느 쪽으로도 맞지 않으면 3칸(마지막 줄에 빈칸이 남는다) */
export function boxColumns(n: number): 1 | 2 | 3 {
  if (n <= 1) return 1;
  if (n % 3 === 0) return 3;
  if (n % 2 === 0) return 2;
  return 3;
}

const BOX_PICTURE = "/images/home/gift-box-small-clear.png";

export function BoxTiles({ boxes }: { boxes: readonly BoxTileView[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = boxes.find((b) => b.id === openId) ?? null;
  return (
    <>
      <ul className={s.gtiles} data-n={boxColumns(boxes.length)}>
        {boxes.map((b) => (
          <li key={b.id}>
            <button type="button" className={s.gtile} aria-haspopup="dialog" onClick={() => setOpenId(b.id)}>
              <span className={s.gtpic}>
                <img src={BOX_PICTURE} alt="" width={428} height={339} />
              </span>
              <span className={s.gtwho}>
                <span className={s.gtname}>{b.name}</span>
                {b.badge ? <span className={s.gstate}>{b.badge}</span> : null}
              </span>
              {/* 창 안 버튼과 같은 이름(신청 · 신청 보기 · 신청 관리) — 누르면 무엇이 열리는지 줄에서 보인다 */}
              <span className={s.gact}>
                {b.actionLabel}
                <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <BottomSheet
        open={current !== null}
        onClose={() => setOpenId(null)}
        title={
          <span className={s.dlgTitle}>
            <span className={s.dpic} aria-hidden="true">
              <img src={BOX_PICTURE} alt="" width={428} height={339} />
            </span>
            <span className={s.dname}>{current?.name}</span>
          </span>
        }
        meta={current?.badge ? <span className={s.gstate}>{current.badge}</span> : undefined}
      >
        {current ? (
          <div className={s.dlgBody}>
            {current.description ? <p className={s.ddesc}>{current.description}</p> : null}
            <Link className={`btn ${s.dlgAct}`} href={current.href} aria-label={`${current.name} ${current.actionLabel}`}>
              {current.actionLabel}
            </Link>
          </div>
        ) : null}
      </BottomSheet>
    </>
  );
}
