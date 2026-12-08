import type { ReactNode } from "react";

// 크리에이터 카드 아래 띠 버튼 아이콘 — lucide 선 아이콘 원본(lucide-static@0.544.0 icons/heart-plus.svg · heart-off.svg · gift.svg)의 경로 그대로.
// heart-plus 가 0.460.0 에는 없어 세 개 모두 0.544.0 에서 가져왔다(2026-10-18). 16px · 선 2 · 색은 글자색을 따라간다. 꾸밈이라 읽지 않는다.

export type CardActionIcon = "heart" | "heart-plus" | "heart-off" | "gift";

const PATHS: Record<CardActionIcon, ReactNode> = {
  // 「팔로우」 — 치지직·트위치처럼 빈 하트 하나(2026-12-08 사용자 「다른 사이트가 쓰는 방식으로」, lucide heart)
  heart: <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" />,
  "heart-plus": (
    <>
      <path d="m14.479 19.374-.971.939a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5a5.2 5.2 0 0 1-.219 1.49" />
      <path d="M15 15h6" />
      <path d="M18 12v6" />
    </>
  ),
  "heart-off": (
    <>
      <path d="M10.5 4.893a5.5 5.5 0 0 1 1.091.931.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 1.872-1.002 3.356-2.187 4.655" />
      <path d="m16.967 16.967-3.459 3.346a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 2.747-4.761" />
      <path d="m2 2 20 20" />
    </>
  ),
  gift: (
    <>
      <rect data-duo="" x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
    </>
  ),
};

export function CardActionIconSvg({ name }: { name: CardActionIcon }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
    >
      {PATHS[name]}
    </svg>
  );
}
