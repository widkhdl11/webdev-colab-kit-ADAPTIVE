"use client";

import { useEffect } from "react";

// 「/」를 누르면 검색 칸으로 초점을 옮긴다(명세 home.md 요소 2-1). 화면에는 아무것도 그리지 않는다.
// 글자를 쓰는 칸 안이거나, 조합 키(Ctrl·⌘·Alt)를 같이 눌렀거나, 한글 조합 중이면 건드리지 않는다 — 그 「/」는 글자다.

const typingTarget = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function SlashShortcut({ targetId }: { targetId: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || typingTarget(e.target)) return;
      const input = document.getElementById(targetId);
      if (!(input instanceof HTMLInputElement)) return;
      e.preventDefault();
      input.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [targetId]);
  return null;
}
