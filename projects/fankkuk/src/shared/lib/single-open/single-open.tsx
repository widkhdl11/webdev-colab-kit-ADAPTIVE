"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

// 한 화면에서 줄 아래에 여는 칸을 한 번에 하나만 열어 두는 상태.
// 칸이 서로 다른 위젯에 있어도 화면이 위에서 넘긴 같은 상태를 쓰게 한다 — 위젯끼리는 서로 import 하지 않으므로 상태는 여기 둔다.

export type SingleOpen = {
  /** 지금 열린 칸의 이름. 없으면 null */
  open: string | null;
  /** 닫혀 있으면 열고(열린 다른 칸은 닫힌다), 열려 있으면 닫는다 */
  toggle: (key: string) => void;
};

const SingleOpenContext = createContext<SingleOpen | null>(null);

export function SingleOpenProvider({ value, children }: { value: SingleOpen; children: ReactNode }) {
  return <SingleOpenContext.Provider value={value}>{children}</SingleOpenContext.Provider>;
}

/** 화면이 넘긴 상태가 있으면 그것을, 없으면(부품이 혼자 쓰일 때) 이 부품만의 상태를 쓴다 */
export function useSingleOpen(): SingleOpen {
  const shared = useContext(SingleOpenContext);
  const [open, setOpen] = useState<string | null>(null);
  if (shared) return shared;
  return { open, toggle: (key) => setOpen((cur) => (cur === key ? null : key)) };
}
