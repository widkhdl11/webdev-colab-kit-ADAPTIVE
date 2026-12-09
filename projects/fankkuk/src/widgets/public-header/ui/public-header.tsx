import Link from "next/link";
import { LogoMark } from "@/shared/ui/logo";
import s from "./public-header.module.css";

// 검색·공유 링크로 들어오는 공개 소개 페이지(/fan-send · /pricing)의 상단바 — 시안 fan-send-editorial-20261204 · pricing-editorial-20261205 의 상단바 자리.
// 상단바가 하는 일은 「다른 페이지로 나갈 길」뿐이다(2026-12-05 사용자 「상단바가 필요한건 페이지 이동 때문」, /fan-send 에서 승인).
// 로그인 전에만 쓴다 — 로그인한 사람은 2026-12-09 부터 다른 화면과 같은 로그인 뒤 틀(상단 바 + 사이드바)을 본다(DECISIONS 로그인 뒤 화면 틀 — 역할 홈으로 가는 버튼은 없앰).
// /fan-send 는 사이트 메뉴에 링크를 두지 않으므로(DECISIONS 2026-12-03) 요금 안내 시안 메뉴의 「팬에게 보내기」는 넣지 않았다.

const NAV = [
  { href: "/about", label: "팬꾹 소개" },
  { href: "/creators", label: "크리에이터 찾기" },
  { href: "/pricing", label: "요금 안내" },
  { href: "/faq", label: "자주 묻는 질문" },
] as const;

/** current — 지금 페이지 주소(메뉴에 현재 위치 표시) */
export function PublicHeader({ current }: { current?: string }) {
  return (
    <header className={s.header}>
      <Link className={s.brand} href="/" aria-label="팬꾹 처음 화면">
        <LogoMark size={32} />
        팬꾹
      </Link>
      <nav className={s.nav} aria-label="주요 메뉴">
        {NAV.map((it) => (
          <Link key={it.href} href={it.href} aria-current={it.href === current ? "page" : undefined}>
            {it.label}
          </Link>
        ))}
      </nav>
      <Link className={`btn btn--line btn--sm ${s.action}`} href="/login">
        로그인
      </Link>
    </header>
  );
}
