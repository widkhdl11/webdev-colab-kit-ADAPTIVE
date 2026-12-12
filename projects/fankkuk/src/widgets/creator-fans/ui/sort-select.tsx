"use client";

import { useRef } from "react";
import type { FollowerSort } from "@/entities/fan/model/creator-fan-profile";
import s from "./creator-fans.module.css";

// 방향키처럼 닫힌 칸에서 값을 하나씩 넘기는 키 — 이 키로 바뀐 값은 바로 보내지 않는다
const BROWSE_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

// 팔로워 목록 순서 고르기 — 고르면 같은 찾기 양식을 보낸다(주소 ?sort= 로 바뀌어 뒤로 가기로 돌아온다).
// 쪽 번호는 양식에 없으므로 순서를 바꾸면 1쪽부터다.
// 마우스·터치로 고르면 바로 보낸다. 키보드로 값을 넘기는 중에는 보내지 않고 Enter 로 보낸다 —
// 일부 브라우저는 닫힌 칸에서 방향키마다 바뀜 신호를 보내 원하는 값에 닿기 전에 화면이 넘어간다(WCAG 3.2.2).
export function SortSelect({ value }: { value: FollowerSort }) {
  const byKeyboard = useRef(false);
  return (
    <label>
      <span className="sr-only">순서</span>
      <select
        className={s.sel}
        name="sort"
        defaultValue={value}
        onPointerDown={() => {
          byKeyboard.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          } else if (BROWSE_KEYS.has(e.key)) {
            byKeyboard.current = true;
          }
        }}
        onChange={(e) => {
          if (!byKeyboard.current) e.currentTarget.form?.requestSubmit();
        }}
      >
        <option value="gifts">선물 많은 순</option>
        <option value="name">닉네임순</option>
      </select>
    </label>
  );
}
