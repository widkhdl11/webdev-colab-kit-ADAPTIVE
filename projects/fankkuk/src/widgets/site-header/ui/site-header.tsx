"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { DRAFT_MAX_AGE_MS } from "@/entities/session/model/session-lifetime";
import { DraftPurge } from "@/shared/lib/form-draft/use-form-draft";
import { LogoMark } from "@/shared/ui/logo";
import { creatorAppMenu, FAN_APP_MENU } from "../model/app-menu";
import { useBarAutoHide } from "../model/bar-auto-hide";
import type { FanZone, FollowZone } from "../model/follow-zone";
import { scrollTopIfHome } from "../model/home-top";
import { useLastHeader, useRememberHeader } from "../model/header-memory";
import { Icon } from "./app-icons";
import { AppSidebar } from "./app-sidebar";

// 사이트 머리(design-rules 00절, 시안 v18). 로그인 전 = 위쪽 상단 바(높이 64, 767 이하 햄버거) ·
// 로그인 후 = 위쪽 상단 바(56) + 왼쪽 앱 사이드바(app-sidebar.tsx — 2026-12-09 DECISIONS 로그인 뒤 화면 틀, 시안 signed-in-shell-20261209)

type NavItem = { href: string; label: string };

const SITE_NAV: NavItem[] = [
  { href: "/creators", label: "크리에이터 찾기" },
  { href: "/gifts/new", label: "선물 보내기" },
  { href: "/notices", label: "공지사항" },
  { href: "/about", label: "팬꾹 소개" },
  { href: "/support", label: "고객센터" },
];

export type SiteHeaderProps =
  | { role: "guest"; current?: string }
  | {
      role: "fan";
      current?: string;
      nickname: string;
      actionCount: number;
      viewerId?: string;
      /** 계정 칸 동그란 사진 — 프로필 사진 공개 주소, 없으면 기본 얼굴 */ photoUrl?: string | null;
      /** 사이드바 「팔로우한 크리에이터」 구역 — 서버가 순서를 정해 넘긴다(sidebar-follow-autocomplete INV-FZ8). 없으면 제목 줄만 */ follows?: FollowZone;
    }
  | {
      role: "creator";
      current?: string;
      nickname: string;
      actionCount: number;
      viewerId?: string;
      /** 계정 칸 동그란 사진 — 프로필 사진 공개 주소, 없으면 기본 얼굴 */ photoUrl?: string | null;
      /** 「내 팬꾹」 칸(옛 「내 페이지」) 주소 — 공개 페이지가 없으면 null(칸 없음) */ myPageHref?:
        string | null;
      /** 사이드바 「나를 팔로우한 팬」 구역 — DB 가 순서를 정해 넘긴다(sidebar-follow-autocomplete INV-FF3). 없으면 제목 줄만 */ fans?: FanZone;
    };

function GuestTopBar({ current }: { current?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    document.body.classList.add("no-scroll");
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onResize = () => {
      if (window.innerWidth > 767) setMenuOpen(false); // 메뉴가 접히는 폭(site-header.css)과 같은 값
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.classList.remove("no-scroll");
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  const cur = (href: string) => (current === href ? "page" : undefined);

  return (
    <header className="site-header">
      <div className="pub-inner header-inner">
        <Link className="logo" href="/" aria-label="팬꾹 처음 화면" onClick={() => scrollTopIfHome()}>
          <LogoMark size={32} />
          팬꾹
        </Link>
        <nav className="nav" aria-label="주요 메뉴">
          <ul>
            {SITE_NAV.map((it) => (
              <li key={it.href}>
                <Link href={it.href} aria-current={cur(it.href)}>
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="header-actions">
          <div className="auth">
            <Link
              className="login-btn"
              href="/login"
              aria-current={cur("/login")}
              onClick={() => setMenuOpen(false)}
            >
              로그인
            </Link>
            <span className="sep" aria-hidden="true" />
            <Link
              className="strong"
              href="/signup"
              aria-current={cur("/signup")}
            >
              회원가입
            </Link>
          </div>
          <button
            ref={toggleRef}
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name={menuOpen ? "x" : "menu"} />
          </button>
        </div>
      </div>
      <div className="mobile-menu" id={menuId} hidden={!menuOpen}>
        {SITE_NAV.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            aria-current={cur(it.href)}
            onClick={() => setMenuOpen(false)}
          >
            {it.label}
          </Link>
        ))}
        <div className="btn-row">
          {/* 로그인은 하늘 채움(이 메뉴의 메인 행동, 상단 바와 같은 면), 회원가입은 회색 테두리 — 두 버튼이 같은 모양이면 안 된다(design-prompt 1-3).
                상단 바에도 로그인이 있지만 펼친 메뉴에도 남긴다(2026-11-27 사용자 지시) */}
          <Link
            className="btn"
            href="/login"
            onClick={() => setMenuOpen(false)}
          >
            로그인
          </Link>
          <Link
            className="btn btn--line"
            href="/signup"
            onClick={() => setMenuOpen(false)}
          >
            회원가입
          </Link>
        </div>
      </div>
    </header>
  );
}

/** 상단 바를 그리는 사람의 ID — 손님이면 없음 */
function viewerIdOf(props: SiteHeaderProps): string | undefined {
  return props.role === "guest" ? undefined : props.viewerId;
}

/** 각 페이지가 그리는 상단 바. 그린 값을 기억해 두어 페이지를 옮기는 동안 로딩 화면(RememberedSiteHeader)이 같은 바를 보여 준다. */
export function SiteHeader(props: SiteHeaderProps) {
  useRememberHeader(props);
  useBarAutoHide(); // 내리는 동안 상단 바를 숨기고, 멈추거나 올리면 돌려놓는다(로그인 전·뒤 공통)
  const viewerId = viewerIdOf(props);
  return (
    <>
      {/* session-login INV-L20: 로그인한 사람이 있으면 다른 계정의 폼 임시 저장도 지운다(만료된 것은 사이트 공통 틀이 늘 지운다) */}
      {/* 운영자는 공개 화면에서 손님 상단 바라 ID 가 없어 만료된 것만 지운다(BACKLOG) */}
      {viewerId ? (
        <DraftPurge userId={viewerId} maxAgeMs={DRAFT_MAX_AGE_MS} />
      ) : null}
      <SiteHeaderView {...props} />
    </>
  );
}

/** 로딩 화면용 — 마지막으로 그린 상단 바를 그대로, 메뉴 표시만 지금 가는 주소로. 기억이 없으면(처음 들어온 직후) 그리지 않는다. */
export function RememberedSiteHeader() {
  const last = useLastHeader();
  const pathname = usePathname();
  return last ? <SiteHeaderView {...last} current={pathname} /> : null;
}

/** 구역 값을 넘기지 않은 헤더(시험·옛 값) — 읽기 실패와 같게 제목 줄만 그린다(「팔로우 0명」으로 보이지 않게, INV-FZ7) */
const NO_FOLLOW_ZONE: FollowZone = { status: "error" };
/** 같은 까닭으로 「나를 팔로우한 팬」 구역 값이 없으면 제목 줄만(INV-FF6) */
const NO_FAN_ZONE: FanZone = { status: "error" };

function SiteHeaderView(props: SiteHeaderProps) {
  if (props.role === "guest") return <GuestTopBar current={props.current} />;
  if (props.role === "fan") {
    return (
      <AppSidebar
        role="fan"
        menu={FAN_APP_MENU}
        current={props.current}
        nickname={props.nickname}
        photoUrl={props.photoUrl ?? null}
        counts={{ actions: props.actionCount }}
        follows={props.follows ?? NO_FOLLOW_ZONE}
        viewerId={props.viewerId}
      />
    );
  }
  return (
    <AppSidebar
      role="creator"
      menu={creatorAppMenu(props.myPageHref ?? null)}
      current={props.current}
      nickname={props.nickname}
      photoUrl={props.photoUrl ?? null}
      counts={{ actions: props.actionCount }}
      fans={props.fans ?? NO_FAN_ZONE}
      pageHref={props.myPageHref ?? null}
      viewerId={props.viewerId}
    />
  );
}
