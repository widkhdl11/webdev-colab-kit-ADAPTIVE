"use client";

import { useEffect, useRef, useState } from "react";
import s from "./creator-fans.module.css";

// 팔로워 0명일 때의 다음 행동 — 내 팬꾹 주소(이 사이트 주소 + 공개 페이지 경로)를 복사하고 결과를 아래 한 줄로 알린다(시안 「아직 나를 팔로우한 팬이 없습니다」).
// 사이드바 0명 줄(site-header fan-zone CopyPageLink)과 같은 문구·같은 동작이다. 위젯끼리 가져다 쓰지 않아 따로 둔다.
const COPIED = "링크를 복사했습니다.";
const COPY_FAILED = "링크를 복사하지 못했습니다.";
/** 같은 문구를 다시 넣어도 낭독기가 읽도록 비운 뒤 채우기까지의 틈(ms) — 사이드바와 같은 값 */
const ANNOUNCE_GAP_MS = 100;

export function CopyPageLink({ href }: { href: string }) {
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const announce = (text: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(text), ANNOUNCE_GAP_MS);
  };
  const copy = () => {
    setMessage("");
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      announce(COPY_FAILED);
      return;
    }
    navigator.clipboard.writeText(`${window.location.origin}${href}`).then(
      () => announce(COPIED),
      () => announce(COPY_FAILED),
    );
  };
  return (
    <>
      <button className="btn" type="button" onClick={copy}>
        내 팬꾹 링크 복사
      </button>
      <p className={s.note} role="status">
        {message}
      </p>
    </>
  );
}
