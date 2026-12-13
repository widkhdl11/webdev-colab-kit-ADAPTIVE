"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SlotSection } from "./front-slots";
import t from "./creator-tabs.module.css";

// 메인 크리에이터 구역(home.md 요소 4·6 — 로그인 후 팔로우가 있으면 제목 「크리에이터」 + 탭 팔로우·신규, 없으면 「신규 크리에이터」, 시안 home-main-carousel-20261206).
// 카드 줄은 서버가 그려 넘기고, 여기서는 탭으로 보일지와 탭 전환만 정한다.
//
// 탭은 페이지를 열 때 두 줄이 다 있었을 때만 둔다(2026-12-08 ux-reviewer 지적 반영). 팔로우 버튼은 저장 뒤 화면을 새로 그리게 하는데,
// 그때마다 탭이 생기면 보던 신규 줄이 숨고 누른 버튼의 초점이 사라진다. 그래서 보는 중에 첫 팔로우를 해도 신규 줄 그대로고, 탭은 다음에 열 때 생긴다.
// 탭으로 열었다가 팔로우를 다 취소하면 팔로우 줄이 비므로 탭을 걷고 신규 줄만 둔다.
// 어느 경우든 줄은 같은 자리(key)에 남아 새로 그려지지 않는다 — 누른 버튼과 넘긴 위치가 그대로다.
// 다만 「팔로우」 줄에서 취소한 카드는 새로고침 뒤 줄에서 빠져 누른 버튼이 사라진다 — 그때는 초점을 고른 탭으로, 탭이 걷혔으면 구역 제목으로 옮긴다
// (2026-12-08 code-reviewer, 내 팔로우 화면이 줄을 뺀 뒤 제목으로 옮기는 것과 같은 방식).
// 둘 중 하나만 있으면 고를 것이 하나라 탭 없이 그 줄만(design-prompt 9-6) — 신규가 없고 팔로우만 있으면 팬 홈과 같은 제목 「팔로우한 크리에이터」.

type More = { href: string; label: string };
type RowKey = "follow" | "newest";
type Row = { key: RowKey; label: string; title: string; row: ReactNode };

export function CreatorsSlot({ className, more, follow, newest }: { className: string; more: More; follow: ReactNode | null; newest: ReactNode | null }) {
  // 처음 그릴 때의 값을 기억한다 — 새로고침으로 넘겨받는 줄이 바뀌어도 이 부품은 같은 자리에 남아 값이 유지된다
  const [tabbedAtLoad] = useState(follow !== null && newest !== null);
  // 처음에는 신규 탭(2026-12-13 사용자 「그 섹션 기본을 신규 크리에이터로 해줘」 — 전: 팔로우 탭, 시안 mockup.js). 탭 순서(팔로우·신규)는 그대로.
  // 좌우 화살표로 옮겨 가고, 고른 탭만 Tab 순서에 남는다(보낸 선물 탭과 같은 키보드 동작)
  const [selected, setSelected] = useState<RowKey>(newest !== null ? "newest" : "follow");
  const buttons = useRef<Partial<Record<RowKey, HTMLButtonElement | null>>>({});

  const rows: Row[] = [];
  if (follow !== null) rows.push({ key: "follow", label: "팔로우", title: "팔로우한 크리에이터", row: follow });
  if (newest !== null) rows.push({ key: "newest", label: "신규", title: "신규 크리에이터", row: newest });
  const single = rows.find((r) => r.key === "newest") ?? rows[0];
  const tabbed = tabbedAtLoad && rows.length === 2;
  // 탭이 걷힌 동안은 보이는 줄을 고른 것으로 친다 — 그 줄에서 다시 팔로우해 탭이 돌아와도 보던 줄이 골라진 채로 남게
  if (!tabbed && single && selected !== single.key) setSelected(single.key);
  const id = tabbed ? "creators" : (single?.key ?? "newest");

  // 구역 안에서 마지막으로 초점을 받은 것이 화면에서 사라졌고 초점이 아무 데도 없으면(페이지 맨 앞) 고른 탭이나 구역 제목으로.
  // 초점이 이미 다른 곳에 가 있으면 건드리지 않는다
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = lastFocus.current;
    if (!el || el.isConnected) return;
    lastFocus.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    (tabbed ? buttons.current[selected] : document.getElementById(`${id}-title`))?.focus();
  });
  if (!single) return null;

  const shown = tabbed ? rows : [single];

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const next = rows[(n + rows.length) % rows.length];
    if (!next) return;
    setSelected(next.key);
    buttons.current[next.key]?.focus();
  };

  const tablist = tabbed ? (
    <div className={t.tabs} role="tablist" aria-label="크리에이터 목록">
      {rows.map((r, i) => (
        <button
          key={r.key}
          ref={(el) => {
            buttons.current[r.key] = el;
          }}
          type="button"
          role="tab"
          id={`${id}-tab-${r.key}`}
          aria-controls={`${id}-panel-${r.key}`}
          aria-selected={r.key === selected}
          tabIndex={r.key === selected ? 0 : -1}
          onClick={() => setSelected(r.key)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {r.label}
        </button>
      ))}
    </div>
  ) : undefined;

  return (
    <div
      className={className}
      onFocus={(e) => {
        lastFocus.current = e.target instanceof HTMLElement ? e.target : null;
      }}
    >
      <SlotSection id={id} title={tabbed ? "크리에이터" : single.title} more={more} aside={tablist} focusableHeading>
        {shown.map((r) => (
          <div
            key={r.key}
            id={tabbed ? `${id}-panel-${r.key}` : undefined}
            role={tabbed ? "tabpanel" : undefined}
            aria-labelledby={tabbed ? `${id}-tab-${r.key}` : undefined}
            hidden={tabbed && r.key !== selected}
          >
            {r.row}
          </div>
        ))}
      </SlotSection>
    </div>
  );
}
