import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StepPosition } from "./step-position";

// 크리에이터 가입 다섯 단계의 위치 표시(design-prompt 8-10 — 몇 번째 단계인지 · 단계 이름 · 다음에 무엇이 있는지).
// 2026-12-05 사용자 「가 로」(시안 rule-gaps-20261205 2번 가) — 단계 수는 그대로, 표시만 「4/5 · 배송지 등록 / 다음: 내 팬꾹 만들기」 + 다섯 칸 막대.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const STEPS = ["유형 선택", "정보 입력", "카카오톡 연결", "배송지 등록", "내 팬꾹 만들기"] as const;
const doneThrough = (n: number) => STEPS.map((_, i) => i + 1 <= n);

const posText = () => {
  const p = host.querySelector("[aria-label='가입 단계'] p");
  return { b: p?.querySelector(":scope > b"), next: p?.querySelector(":scope > span")?.textContent };
};

describe("크리에이터 가입 단계 위치 (design-prompt 8-10)", () => {
  it("지금 위치(4/5)와 지금 단계 이름, 다음 단계 이름을 한 줄에 보인다", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={4} done={doneThrough(3)} />));
    const { b, next } = posText();
    expect(b?.querySelector("[aria-hidden=true]")?.textContent).toBe("4/5");
    expect(b?.textContent).toContain("배송지 등록");
    expect(next).toBe("다음: 내 팬꾹 만들기");
  });

  it("마지막 단계에서는 다음 단계 이름 대신 「마지막 단계」", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={5} done={doneThrough(4)} />));
    const { b, next } = posText();
    expect(b?.querySelector("[aria-hidden=true]")?.textContent).toBe("5/5");
    expect(b?.textContent).toContain("내 팬꾹 만들기");
    expect(next).toBe("마지막 단계");
    expect(host.textContent).not.toContain("다음:");
  });

  it("낭독기에는 「5단계 중 4단계」로 읽힌다 — 「4/5」는 읽지 않는다", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={4} done={doneThrough(3)} />));
    expect(host.querySelector("[aria-label='가입 단계'] b .sr-only")?.textContent).toBe("5단계 중 4단계");
  });

  it("막대는 단계마다 한 칸 — 지금 단계까지 채우고, 지금 칸에만 aria-current, 끝낸 칸 이름에는 「완료」", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={4} done={doneThrough(3)} />));
    const items = [...host.querySelectorAll("[aria-label='가입 단계'] ol > li")];
    expect(items.map((li) => li.textContent)).toEqual(["유형 선택 완료", "정보 입력 완료", "카카오톡 연결 완료", "배송지 등록", "내 팬꾹 만들기"]);
    expect(items.map((li) => li.hasAttribute("data-on"))).toEqual([true, true, true, true, false]);
    expect(items.map((li) => li.getAttribute("aria-current"))).toEqual([null, null, null, "step", null]);
  });

  it("지금 단계를 끝냈으면(카카오톡 연결 완료 화면) 그 칸도 「완료」", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={3} done={doneThrough(3)} />));
    const items = [...host.querySelectorAll("[aria-label='가입 단계'] ol > li")];
    expect(items[2]?.textContent).toBe("카카오톡 연결 완료");
    expect(items[2]?.getAttribute("aria-current")).toBe("step");
    expect(posText().next).toBe("다음: 배송지 등록");
  });

  it("앞 단계로 돌아가도 이미 끝낸 뒤 단계는 채운 채로 둔다", () => {
    act(() => root.render(<StepPosition steps={STEPS} current={1} done={[false, true, false, false, false]} />));
    const items = [...host.querySelectorAll("[aria-label='가입 단계'] ol > li")];
    expect(items.map((li) => li.hasAttribute("data-on"))).toEqual([true, true, false, false, false]);
  });
});
