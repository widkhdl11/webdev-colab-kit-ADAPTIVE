import Link from "next/link";
import { LogoMark } from "@/shared/ui/logo";
import s from "./public-header.module.css";

// 검색·공유 링크로 들어오는 공개 소개 페이지(/fan-send · /pricing)의 상단바 — 시안 fan-send-editorial-20261204 · pricing-editorial-20261205 의 상단바 자리.
// 상단바가 하는 일은 「다른 페이지로 나갈 길」뿐이다(2026-12-05 사용자 「상단바가 필요한건 페이지 이동 때문」, /fan-send 에서 승인).
// 그래서 로그인 여부와 관계없이 같은 상단바를 쓰고(사이트 공통 틀의 로그인 후 사이드바를 쓰지 않는다), 오른쪽 버튼만 「로그인」/「내 홈」으로 바뀐다.
// /fan-send 는 사이트 메뉴에 링크를 두지 않으므로(DECISIONS 2026-12-03) 요금 안내 시안 메뉴의 「팬에게 보내기」는 넣지 않았다.

const NAV = [
  { href: "/about", label: "팬꾹 소개" },
  { href: "/creators", label: "크리에이터 찾기" },
  { href: "/pricing", label: "요금 안내" },
  { href: "/faq", label: "자주 묻는 질문" },
] as const;

/** homeHref — 로그인한 사람의 첫 화면(없으면 손님으로 보고 「로그인」). current — 지금 페이지 주소(메뉴에 현재 위치 표시) */
export function PublicHeader({ homeHref, current }: { homeHref: string | null; current?: string }) {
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
      <Link className={`btn btn--line btn--sm ${s.action}`} href={homeHref ?? "/login"}>
        {homeHref ? "내 홈" : "로그인"}
      </Link>
    </header>
  );
}
