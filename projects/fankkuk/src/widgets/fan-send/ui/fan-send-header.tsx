import Link from "next/link";
import { LogoMark } from "@/shared/ui/logo";
import s from "./fan-send.module.css";

// /fan-send 전용 상단바 — 시안 fan-send-editorial-20261204 의 상단바 자리.
// 이 페이지는 검색·공유 링크로 들어오므로 상단바가 하는 일은 「다른 페이지로 나갈 길」뿐이다(2026-12-05 사용자 「상단바가 필요한건 페이지 이동 때문」).
// 그래서 로그인 여부와 관계없이 같은 상단바를 쓰고(사이트 공통 틀의 로그인 후 사이드바를 쓰지 않는다), 메뉴는 모두 다른 페이지로 간다.
// 시안의 「팬에게 보내기」(이 페이지)·「이용 안내」(페이지 안 링크)는 나갈 길이 아니라서 사이트 공개 페이지로 바꿨다.

const NAV = [
  { href: "/about", label: "팬꾹 소개" },
  { href: "/creators", label: "크리에이터 찾기" },
  { href: "/pricing", label: "요금 안내" },
  { href: "/faq", label: "자주 묻는 질문" },
] as const;

/** homeHref — 로그인한 사람의 첫 화면(없으면 손님으로 보고 「로그인」) */
export function FanSendHeader({ homeHref }: { homeHref: string | null }) {
  return (
    <header className={s.header}>
      <Link className={s.brand} href="/" aria-label="팬꾹 처음 화면">
        <LogoMark size={32} />
        팬꾹
      </Link>
      <nav className={s.headerNav} aria-label="주요 메뉴">
        {NAV.map((it) => (
          <Link key={it.href} href={it.href}>
            {it.label}
          </Link>
        ))}
      </nav>
      <Link className={`btn btn--line btn--sm ${s.headerAction}`} href={homeHref ?? "/login"}>
        {homeHref ? "내 홈" : "로그인"}
      </Link>
    </header>
  );
}
