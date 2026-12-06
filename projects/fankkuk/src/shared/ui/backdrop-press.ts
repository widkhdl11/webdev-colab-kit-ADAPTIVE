import { useRef, type MouseEvent, type PointerEvent } from "react";

/**
 * 창(<dialog>)의 덮개 누름 — 누르기 시작한 곳과 손을 뗀 곳이 모두 창 자신(덮개)일 때만 덮개를 누른 것으로 본다.
 * 창 안에서 끌기 시작해(사진 옮기기·글자 고르기) 창 머리·여백·덮개 위에서 손을 떼면 click 은 두 곳의 공통 조상인 <dialog> 에 떨어져
 * target === currentTarget 이 된다 — click 만 보면 끌기를 마치는 순간 창이 닫혀 맞춰 둔 것을 버린다(2026-12-06 ux-reviewer, 사진 자르기 창).
 * 돌려준 두 처리기를 <dialog> 에 그대로 붙인다.
 */
export function useBackdropPress<T extends HTMLElement>(onPress: () => void): {
  onPointerDown: (e: PointerEvent<T>) => void;
  onClick: (e: MouseEvent<T>) => void;
} {
  const startedOnSelf = useRef(false);
  return {
    onPointerDown: (e) => {
      startedOnSelf.current = e.target === e.currentTarget;
    },
    onClick: (e) => {
      const pressed = startedOnSelf.current && e.target === e.currentTarget;
      startedOnSelf.current = false;
      if (pressed) onPress();
    },
  };
}
