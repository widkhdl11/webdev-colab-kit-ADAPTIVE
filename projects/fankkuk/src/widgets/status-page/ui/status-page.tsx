import type { ReactNode } from "react";
import s from "./status-page.module.css";

// 없는 페이지·오류 화면 본문 — 문구는 용어집 13절. 버튼은 부르는 쪽이 넣는다(채운 버튼은 하나만)
// 설명은 생략할 수 있다 — 탈퇴한 크리에이터 화면은 제목만 둔다(UX 명세 handle.md, 시안에 없는 안내를 덧붙이지 않는다)
export function StatusPage({ title, description, actions }: { title: string; description?: string; actions: ReactNode }) {
  return (
    <main id="main" className={s.page} data-status-page="">
      <img className={s.art} src="/images/mascot-box.png" width={160} height={160} alt="" aria-hidden="true" />
      <h1 className={s.title}>{title}</h1>
      {description && <p className={s.desc}>{description}</p>}
      <div className={s.actions}>{actions}</div>
    </main>
  );
}

// 단일 안내형 화면의 틀만 — 그림·제목·버튼을 안에서 직접 그리는 화면(이메일 확인)용. 없는 페이지 화면과 같은 폭(--col-auth)·가로세로 가운데·글자 가운데(design-prompt 6-4).
// 사이드바가 있는 화면에서도 이 틀을 그대로 쓴다 — 사이드바 자리는 body 왼쪽 여백이 비우므로 이 틀은 사이드바·상단 바를 뺀 본문 영역 가운데에 놓인다
export function StatusFrame({ children }: { children: ReactNode }) {
  return (
    <main id="main" className={`${s.page} ${s.frame}`} data-status-page="">
      {children}
    </main>
  );
}
