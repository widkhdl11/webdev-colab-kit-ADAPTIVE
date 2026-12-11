"use client";

import { useEffect } from "react";

// 상단 바 숨김(2026-12-12 사용자 「스크롤할 때는 올라갔다가 멈추거나 스크롤 올리면 다시 내려오는 효과」).
// 내리는 동안 바가 위로 빠지고, 멈추거나 올리면 돌아온다. 숨김 여부는 <html data-bar-hidden="1"> 하나로 알리고
// 모양은 CSS(site-header.css)가 맡는다 — 바 아래에 붙는 줄(소개 구역 메뉴·약관 목차)도 같은 표시를 보고 따라 올라간다.

export const BAR_HIDE_AFTER = 64; // 이만큼 내려가기 전에는 숨기지 않는다(바 높이 — tokens.css 의 --header-h·--topbar-h 와 같은 값, 바꾸면 같이 바꾼다)
export const BAR_MOVE_MIN = 4; // 이보다 작은 움직임은 방향으로 치지 않는다(손떨림·관성 끝)
export const BAR_STOP_MS = 600; // 스크롤이 이만큼 멈추면 바가 돌아온다 — 빠지는 움직임(300ms)이 끝난 뒤여야 오르내림이 겹치지 않는다

/** 다음 숨김 상태. blocked = 메뉴가 열려 있거나 바 안에 초점이 있어 숨기면 안 되는 때 */
export function nextBarHidden(input: { y: number; lastY: number; hidden: boolean; blocked: boolean }): boolean {
  const { y, lastY, hidden, blocked } = input;
  if (blocked || y <= BAR_HIDE_AFTER) return false;
  const dy = y - lastY;
  if (dy > BAR_MOVE_MIN) return true;
  if (dy < -BAR_MOVE_MIN) return false;
  return hidden;
}

function barBlocked(): boolean {
  const root = document.documentElement;
  if (root.hasAttribute("data-open")) return true; // 로그인 뒤 휴대폰 서랍
  if (document.querySelector(".mobile-menu:not([hidden]), .ab-acct[open]")) return true; // 로그인 전 휴대폰 메뉴 · 계정 메뉴
  return Boolean(document.activeElement?.closest(".site-header, .app-bar")); // 검색칸에 글을 쓰는 중
}

export function useBarAutoHide(): void {
  useEffect(() => {
    // 「움직임 줄이기」를 켠 사람에게는 바를 움직이지 않는다
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    let lastY = window.scrollY;
    let hidden = false;
    let primed = false; // 첫 스크롤 알림은 위치만 맞춘다 — 뒤로 가기·# 주소로 들어와 위치가 복원될 때 큰 내림으로 읽지 않게
    let stop: ReturnType<typeof setTimeout> | undefined;
    const apply = (next: boolean) => {
      if (next === hidden) return;
      hidden = next;
      if (next) root.setAttribute("data-bar-hidden", "1");
      else root.removeAttribute("data-bar-hidden");
    };
    const onScroll = () => {
      const y = window.scrollY;
      clearTimeout(stop);
      if (!primed) {
        primed = true;
        lastY = y;
        return;
      }
      apply(nextBarHidden({ y, lastY, hidden, blocked: barBlocked() }));
      // 작은 움직임은 쌓아 둔다 — 알림마다 기준을 옮기면 천천히 올리거나 내릴 때 방향이 끝내 잡히지 않는다
      if (Math.abs(y - lastY) > BAR_MOVE_MIN || y <= BAR_HIDE_AFTER) lastY = y;
      stop = setTimeout(() => apply(false), BAR_STOP_MS);
    };
    const onFocus = (e: FocusEvent) => {
      if (e.target instanceof Element && e.target.closest(".site-header, .app-bar")) apply(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocus);
    return () => {
      clearTimeout(stop);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocus);
      root.removeAttribute("data-bar-hidden");
    };
  }, []);
}
