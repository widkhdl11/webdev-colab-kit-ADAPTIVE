"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SIGNED_IN_HOME } from "@/entities/session/model/home-path";
import { LogoutButton } from "@/features/auth/ui/logout-button";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { LogoMark } from "@/shared/ui/logo";
import { scrollTopIfHome } from "../model/home-top";
import {
  ACCOUNT_MENU,
  BADGE_SPEECH,
  currentMenuItem,
  type AppBadge,
  type AppMenuGroup,
} from "../model/app-menu";
import { Icon } from "./app-icons";

// 로그인 후 틀 — 왼쪽 앱 사이드바(화면 높이 전체, 맨 위 로고 · 접기 — design-rules 00절 기존 디자인) + 그 오른쪽 상단 바(높이 64 — 로그인 전 상단 바와 같은 높이·배치).
// 2026-12-09 사용자 「메뉴바를 사이드바랑 디자인 맞춰라. 기존디자인으로. 상단바는 그 움직임에 맞춰서 움직이도록」:
// 769 이상은 로고·접기가 사이드바 위에 있고 상단 바는 사이드바 폭만큼 오른쪽에서 시작해 접고 펼 때 같이 움직인다.
// 상단 바: 크리에이터 검색 · 공지사항·팬꾹 소개·고객센터 · 계정(이름 → 계정 메뉴·로그아웃). 768 이하는 상단 바가 화면 폭 전체(☰ · 로고)이고 그 아래 서랍.
// 사이드바 펼침 240 / 접힘 64 — 본문을 가리지 않고 그 폭만큼 민다(body 왼쪽 여백, site-header.css).
// 접힘 여부는 localStorage "sidebar-collapsed"(저장값 우선, 없으면 펼침). 첫 그림이 깜빡이지 않게
// app/layout.tsx 의 짧은 스크립트가 그리기 전에 <html data-collapsed> 를 먼저 단다. `[` 키로 접고 편다.

const KEY = "sidebar-collapsed";

function narrowNow(): boolean {
  return window.matchMedia("(max-width: 768px)").matches;
}

export type AppSidebarProps = {
  role: "fan" | "creator";
  groups: readonly AppMenuGroup[];
  current?: string;
  nickname: string;
  /** 계정 칸 동그란 사진 — 없으면 기본 얼굴(고양이 실루엣) */
  photoUrl?: string | null;
  /** 메뉴 칸 옆 숫자 — 0 이면 붙이지 않는다 */
  counts: Partial<Record<AppBadge, number>>;
};

/** 사이트 안내 — 로그인 전 상단 바와 같은 주소·이름(site-header.tsx SITE_NAV 의 뒤 셋) */
const INFO_LINKS = [
  { href: "/notices", label: "공지사항" },
  { href: "/about", label: "팬꾹 소개" },
  { href: "/support", label: "고객센터" },
] as const;

export function AppSidebar({
  role,
  groups,
  current,
  nickname,
  photoUrl = null,
  counts,
}: AppSidebarProps) {
  const [collapsed, setCollapsedState] = useState(false);
  const [open, setOpenState] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const markRef = useRef<HTMLButtonElement>(null);
  const foldRef = useRef<HTMLButtonElement>(null);
  const [narrow, setNarrow] = useState(false);
  const accountRef = useRef<HTMLDetailsElement>(null);
  const roleLabel = role === "fan" ? "팬" : "크리에이터";
  const here = currentMenuItem(groups, current);

  const setCollapsed = useCallback((v: boolean) => {
    setCollapsedState(v);
    if (v) document.documentElement.setAttribute("data-collapsed", "1");
    else document.documentElement.removeAttribute("data-collapsed");
    try {
      localStorage.setItem(KEY, v ? "1" : "0");
    } catch {
      // 저장이 막힌 브라우저(사생활 보호 창 등)에서는 이번 화면에서만 유지한다
    }
  }, []);

  const setOpen = useCallback((v: boolean) => {
    setOpenState(v);
    if (v) document.documentElement.setAttribute("data-open", "1");
    else document.documentElement.removeAttribute("data-open");
  }, []);

  // ☰ 가 무엇을 할지(접기 / 서랍) 폭으로 정한다 — 첫 그림은 넓은 폭으로 보고, 그린 뒤 실제 폭으로 맞춘다
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // 그리기 전 스크립트가 단 값을 읽어 버튼 상태(aria-expanded)를 맞춘다
  useEffect(() => {
    setCollapsedState(
      document.documentElement.getAttribute("data-collapsed") === "1",
    );
  }, []);

  // 서랍이 열린 채 넓은 폭으로 바뀌면 닫는다. 서랍이 떠 있는 동안 뒤 페이지가 스크롤되지 않게
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("no-scroll");
    const onResize = () => {
      if (!narrowNow()) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => {
      document.body.classList.remove("no-scroll");
      window.removeEventListener("resize", onResize);
    };
  }, [open, setOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (accountRef.current?.open) accountRef.current.open = false;
        if (open) {
          setOpen(false);
          openRef.current?.focus();
        }
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing =
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable);
      if (
        e.key === "[" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !typing &&
        !narrowNow()
      ) {
        // 사이드바 맨 위 버튼에 초점이 있었으면 반대쪽 버튼으로 옮긴다 — 접기 버튼은 접히면 숨는다(버튼을 눌러 접을 때와 같게)
        const had = document.activeElement;
        setCollapsed(!collapsed);
        if (had === foldRef.current) markRef.current?.focus();
        else if (had === markRef.current) foldRef.current?.focus();
      }
    };
    const onDocClick = (e: MouseEvent) => {
      const d = accountRef.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onDocClick);
    };
  }, [open, collapsed, setOpen, setCollapsed]);

  // 페이지를 떠나면 서랍을 닫는다(다음 화면의 사이드바는 새로 그려지지만 html 속성은 남는다)
  useEffect(
    () => () => document.documentElement.removeAttribute("data-open"),
    [],
  );

  // 상단 바의 ☰ 는 768 이하에서만 보인다(서랍 열기). 769 이상에서 접고 펴는 것은 사이드바 맨 위 버튼 둘(접기 · 접힌 로고 = 펼치기)
  const menuExpanded = narrow ? open : !collapsed;
  const menuLabel = narrow
    ? open
      ? "메뉴 닫기"
      : "메뉴 열기"
    : collapsed
      ? "사이드바 펼치기"
      : "사이드바 접기";

  return (
    <>
      <header className="app-bar">
        <button
          ref={openRef}
          className="icon-btn ab-menu"
          type="button"
          aria-label={menuLabel}
          aria-expanded={menuExpanded}
          aria-controls="app-sidebar"
          onClick={() => (narrow ? setOpen(!open) : setCollapsed(!collapsed))}
        >
          <Icon name={narrow && open ? "x" : "menu"} />
        </button>
        <Link className="logo ab-logo" href={SIGNED_IN_HOME} aria-label="팬꾹 홈" onClick={() => scrollTopIfHome(SIGNED_IN_HOME)}>
          <LogoMark size={28} />
          팬꾹
        </Link>
        {/* 크리에이터 찾기는 이 검색칸이 맡는다(사이드바 칸은 없앴다). 빈 채로 보내면 찾기 목록 전체 */}
        <form className="ab-search" role="search" action="/creators">
          <Icon name="search" />
          <label className="sr-only" htmlFor="app-bar-q">
            크리에이터 검색
          </label>
          <input
            id="app-bar-q"
            type="search"
            name="q"
            placeholder="크리에이터 검색"
            autoComplete="off"
          />
        </form>
        {/* 사이트 안내 세 메뉴는 로그인 뒤에도 남긴다(2026-12-09 사용자). 768 이하는 서랍 맨 아래로.
            배치는 로그인 전 상단 바 그대로 — 검색칸이 「크리에이터 찾기·선물 보내기」 자리, 그 뒤 안내 메뉴, 오른쪽 끝 계정(2026-12-09 사용자 「로그인 후에 크리에이터 찾기·선물 보내기를 검색칸으로」) */}
        <nav className="ab-info" aria-label="팬꾹 안내">
          {INFO_LINKS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              aria-current={current === it.href ? "page" : undefined}
            >
              {it.label}
            </Link>
          ))}
        </nav>
        <div className="ab-right">
          <Link
            className="icon-btn ab-search-btn"
            href="/creators"
            aria-label="크리에이터 검색"
          >
            <Icon name="search" />
          </Link>
          <details className="ab-acct" ref={accountRef}>
            <summary aria-label={`${nickname}님 계정 메뉴`}>
              {photoUrl ? (
                <img className="sb-avatar" src={photoUrl} alt="" aria-hidden="true" width={32} height={32} />
              ) : (
                <FaceAvatar className="sb-avatar" />
              )}
              <span className="ab-name">{nickname}님</span>
              <Icon name="chevrons-up-down" className="ab-chev" />
            </summary>
            <div className="ab-acct-list">
              <p className="ab-who">{nickname}님</p>
              {/* 크리에이터의 계정 설정은 사이드바 「설정」과 같은 화면이라, 사이드바에서 현재 칸이 잡혔으면 여기는 켜지 않는다(한 화면에 현재 표시 하나) */}
              {ACCOUNT_MENU[role].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={
                    here === null && current === link.href ? "page" : undefined
                  }
                >
                  {link.label}
                </Link>
              ))}
              <LogoutButton className="menu-action" />
            </div>
          </details>
        </div>
      </header>
      <aside
        className="sidebar"
        id="app-sidebar"
        aria-label={`${roleLabel} 메뉴`}
      >
        {/* 769 이상: 맨 위 64 = 로고 · 접기(접히면 로고 표시가 펼치기 버튼 — 마우스를 올리면 펼치기 그림). 768 이하 서랍에서는 숨긴다(상단 바에 ☰ · 로고) */}
        <div className="sb-top">
          <button
            ref={markRef}
            className="sb-mark"
            type="button"
            aria-label="사이드바 펼치기"
            aria-controls="app-sidebar"
            aria-expanded={!collapsed}
            onClick={() => {
              setCollapsed(false);
              foldRef.current?.focus();
            }}
          >
            <span className="m-txt" aria-hidden="true">
              <LogoMark size={28} />
            </span>
            <Icon name="panel-left-open" className="m-ico" />
          </button>
          <Link className="logo" href={SIGNED_IN_HOME} aria-label="팬꾹 홈" onClick={() => scrollTopIfHome(SIGNED_IN_HOME)}>
            <LogoMark size={28} />
            팬꾹
          </Link>
          <button
            ref={foldRef}
            className="sb-btn sb-fold"
            type="button"
            aria-label="사이드바 접기"
            aria-controls="app-sidebar"
            aria-expanded={!collapsed}
            onClick={() => {
              setCollapsed(true);
              markRef.current?.focus();
            }}
          >
            <Icon name="panel-left-close" />
          </button>
        </div>
        <nav className="sb-nav" aria-label={`${roleLabel} 메뉴`}>
          {groups.map((g, gi) => {
            const gid = `sb-g${gi}`;
            // 묶음 이름이 없으면(팬 메뉴 — 묶음 하나) 머리 줄 없이 칸만. 목록 이름은 바깥 nav 의 「팬 메뉴」가 맡는다
            return (
              <div
                key={`${gi}-${g.label}`}
                className={g.label ? undefined : "sb-plain"}
              >
                {g.label ? (
                  <p className="sb-group" id={gid}>
                    <span className="sb-group-t">{g.label}</span>
                  </p>
                ) : null}
                <ul aria-labelledby={g.label ? gid : undefined}>
                  {g.items.map((it) => {
                    const n = it.badge ? (counts[it.badge] ?? 0) : 0;
                    return (
                      <li key={it.label}>
                        <Link
                          href={it.href}
                          data-tip={it.label}
                          aria-current={here === it ? "page" : undefined}
                          onClick={() => {
                            if (open) setOpen(false);
                            scrollTopIfHome(it.href);
                          }}
                        >
                          <Icon name={it.icon} />
                          <span className="sb-label">{it.label}</span>
                          {n > 0 ? (
                            <>
                              {/* 역할 없는 span 의 aria-label 은 낭독기가 대부분 읽지 않는다 — 숫자는 숨기고 뜻을 sr-only 로 */}
                              <span className="badge" aria-hidden="true">
                                {n}
                              </span>
                              {/* 칸 이름과 뜻 사이를 끊어 읽게 쉼표 — 「지금 할 일, 3건」 */}
                              <span className="sr-only">
                                {it.badge
                                  ? `, ${BADGE_SPEECH[it.badge](n)}`
                                  : null}
                              </span>
                            </>
                          ) : null}
                        </Link>
                        {it.sub ? (
                          // 하위 줄은 늘 펼쳐 둔다(design-rules 11절). 접힘(64)에서는 css 가 숨기고 부모 아이콘만 남긴다
                          <ul
                            className="sb-sub"
                            aria-label={`${it.label} 방식`}
                          >
                            {it.sub.map((sub) =>
                              "soon" in sub ? (
                                <li key={sub.label}>
                                  <span className="sb-soon">
                                    <span className="sb-label">
                                      {sub.label}
                                    </span>
                                    {/* 낭독기가 「합포장준비 중」으로 붙여 읽지 않게 */}
                                    <span className="sr-only">, </span>
                                    <span className="sb-soon-tag">준비 중</span>
                                  </span>
                                </li>
                              ) : (
                                <li key={sub.label}>
                                  <Link
                                    href={sub.href}
                                    data-tip={sub.label}
                                    onClick={() => {
                                      if (open) setOpen(false);
                                    }}
                                  >
                                    <span className="sb-label">
                                      {sub.label}
                                    </span>
                                  </Link>
                                </li>
                              ),
                            )}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
        {/* 768 이하 서랍 맨 아래 — 상단 바의 안내 세 메뉴가 들어갈 자리가 없어 여기로 */}
        <nav className="sb-info" aria-label="팬꾹 안내">
          {INFO_LINKS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              aria-current={current === it.href ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {it.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div
        className="sb-scrim"
        aria-hidden="true"
        onClick={() => {
          setOpen(false);
          openRef.current?.focus();
        }}
      />
    </>
  );
}
