import Link from "next/link";
import type { ReactNode } from "react";
import s from "./arrow-button.module.css";

/** 공개 소개 페이지(/fan-send · /pricing)의 주요 버튼 — 하늘 면 · 모서리 12 · 오른쪽 화살표(2026-12-05 사용자 「공개 소개 두 페이지만」). 다른 페이지는 .btn 알약 */
export function ArrowButton({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link className={className ? `${s.button} ${className}` : s.button} href={href}>
      <span>{children}</span>
      <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12h14m-6-6 6 6-6 6" />
      </svg>
    </Link>
  );
}
