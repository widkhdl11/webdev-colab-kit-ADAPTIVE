"use client";

import { useState } from "react";
import { linkText } from "@/entities/creator/model/creator-handle";
import { CopyButton } from "@/shared/ui/copy-button";
import s from "./landing.module.css";

// 요금 옆 카드 — 로그인한 크리에이터(home.md 요소 7 · 상태 creator, design-rules 34-3).
// 복사 알림 줄은 도움말 아래에 자리를 먼저 잡아 둔다 — 알림이 떠도 「링크 복사」가 카드 아래 끝에서 움직이지 않고 아래 구역도 밀리지 않는다.
export function CreatorPriceSide({ handle }: { handle: string }) {
  const [message, setMessage] = useState("");
  // 줄이 모자라면 「fankkuk.com/」 뒤에서 먼저 바꾼다 — 아이디(최대 20자)가 칸보다 길 때만 아이디 안에서도 바뀐다
  const text = linkText(handle);
  const cut = text.indexOf("/") + 1;
  return (
    <aside className={s.side} aria-labelledby="side-title">
      <div>
        <p className={s.sideEyebrow} id="side-title">
          내 팬꾹 알리기
        </p>
        <p className={s.sideLink}>
          {text.slice(0, cut)}
          <wbr />
          {text.slice(cut)}
        </p>
        <p className={s.sideHelp}>활동 채널에 올려 팬에게 알려 주세요.</p>
        <p className={s.sideMsg} role="status">
          {message}
        </p>
      </div>
      <CopyButton
        className="btn"
        text={`https://${text}`}
        label="링크 복사"
        ariaLabel="내 팬꾹 링크 복사"
        copiedMessage="팬꾹 링크가 복사되었습니다."
        failedMessage="링크를 복사하지 못했습니다. 주소를 선택해 직접 복사해 주세요."
        onMessage={setMessage}
      />
    </aside>
  );
}
