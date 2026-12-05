"use client";

import type { ReactNode } from "react";
import panel from "./settings-panel.module.css";

// 접힌 줄 — 설정·수정 화면에서 가끔 쓰는 칸(design-prompt 9-5의 2)·9-8, 시안 profile-edit-20261205-v3 .sum).
// 항목 이름 · 지금 값(접혀 있어도 늘 보인다) · 밑줄 글자 버튼(값이 없으면 추가·업로드·인증하기, 있으면 변경 — 1-3). 열리면 버튼 글자가 「닫기」.
// 여닫는 상태는 부르는 쪽이 들고 있다(주소의 #칸으로 펼친 채 열기 · 저장 성공 뒤 닫기를 부르는 쪽이 정한다).

export type FoldRowProps = {
  /** 펼친 칸의 id 앞부분 — 펼친 칸은 `${id}-body` */
  id: string;
  /** 항목 이름. 없으면 지금 값만(묶음 제목이 곧 항목 이름일 때) */
  name?: string;
  /** 지금 값 — 접혀 있어도 보인다 */
  value: ReactNode;
  /** 접혀 있을 때 버튼 글자 */
  action: string;
  open: boolean;
  onToggle: () => void;
  /** 펼쳤을 때 줄 아래에 보이는 칸 */
  children: ReactNode;
  /** 사람이 버튼으로 펼쳤는가 — 그때만 펼친 칸이 짧게 나타난다(12-7, 처음 열 때는 움직이지 않는다) */
  animate?: boolean;
};

export function FoldRow({ id, name, value, action, open, onToggle, children, animate = false }: FoldRowProps) {
  const nameId = `${id}-name`;
  const bodyId = `${id}-body`;
  return (
    <div className={panel.fold} data-fold={id}>
      <div className={`${panel.sum} ${name ? "" : panel.nameless}`}>
        {name ? (
          <span className={panel.sumName} id={nameId}>
            {name}
          </span>
        ) : null}
        <span className={panel.sumVal}>{value}</span>
        <button
          className="btn btn--text btn--sm"
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          aria-describedby={name ? nameId : undefined}
          onClick={onToggle}
        >
          {open ? "닫기" : action}
        </button>
      </div>
      {open ? (
        <div className={panel.foldBody} id={bodyId} data-anim={animate ? "" : undefined}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
