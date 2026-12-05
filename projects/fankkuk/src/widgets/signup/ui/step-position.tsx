import type { Ref } from "react";
import s from "./signup.module.css";

// 크리에이터 가입 다섯 단계의 위치 표시 — 「4/5 · 배송지 등록」 · 「다음: 내 팬꾹 만들기」 한 줄 + 단계마다 한 칸 막대(design-prompt 8-10).
// 2026-12-05 사용자 「가 로」(시안 rule-gaps-20261205 2번 가 — 단계 수는 그대로, 표시만). 다섯 이름을 알약으로 한 줄에 두면 684px 라
// 가입 칸 480 에 들어가지 않아(Pretendard 16 실측) 모든 폭이 같은 모양이다. 팬 세 단계는 알약 줄 그대로(이름이 다 들어간다).
// 지난 단계로 돌아가기는 카드 아래 「이전」 버튼이 맡는다 — 막대는 누르지 않는다. 누를 것이 없어 길 찾기 영역(nav)이 아니라 묶음(group)이다(12-05 UX 리뷰).
// 높이는 팬 알약 줄과 같은 48 — 1단계에서 역할을 바꿔도 아래 카드가 움직이지 않는다(같은 리뷰).

type Props = {
  steps: readonly string[];
  /** 지금 단계 번호(1부터) */
  current: number;
  /** 단계마다 끝냈는지 — 지금 단계를 끝낸 화면(카카오톡 연결 완료)에서는 지금 칸도 true */
  done: readonly boolean[];
  navRef?: Ref<HTMLDivElement>;
};

export function StepPosition({ steps, current, done, navRef }: Props) {
  const total = steps.length;
  const next = steps[current];
  return (
    <div className={`${s["steps-wrap"]} ${s["pos-wrap"]}`} role="group" aria-label="가입 단계" ref={navRef}>
      <p className={s.pos}>
        <b>
          <span aria-hidden="true">
            {current}/{total}
          </span>
          <span className="sr-only">
            {total}단계 중 {current}단계
          </span>
          {` · ${steps[current - 1] ?? ""}`}
        </b>
        <span>{next ? `다음: ${next}` : "마지막 단계"}</span>
      </p>
      <ol className={s.bar}>
        {steps.map((label, i) => {
          const k = i + 1;
          const isDone = done[i] === true;
          return (
            <li key={label} data-on={k <= current || isDone ? "" : undefined} aria-current={k === current ? "step" : undefined}>
              <span className="sr-only">{isDone ? `${label} 완료` : label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
