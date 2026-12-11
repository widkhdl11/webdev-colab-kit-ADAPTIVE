import { describe, expect, it } from "vitest";
import { BAR_HIDE_AFTER, BAR_MOVE_MIN, nextBarHidden } from "./bar-auto-hide";

const base = { hidden: false, blocked: false };

describe("상단 바 숨김 판정", () => {
  it("바 높이만큼 내려가기 전에는 내려도 숨기지 않는다", () => {
    expect(nextBarHidden({ ...base, lastY: 0, y: BAR_HIDE_AFTER })).toBe(false);
  });
  it("그보다 아래에서 내리면 숨긴다", () => {
    expect(nextBarHidden({ ...base, lastY: BAR_HIDE_AFTER + 100, y: BAR_HIDE_AFTER + 100 + BAR_MOVE_MIN + 1 })).toBe(true);
  });
  it("올리면 다시 보인다", () => {
    expect(nextBarHidden({ ...base, hidden: true, lastY: 900, y: 900 - BAR_MOVE_MIN - 1 })).toBe(false);
  });
  it("작은 움직임은 지금 상태를 바꾸지 않는다", () => {
    expect(nextBarHidden({ ...base, hidden: true, lastY: 900, y: 900 - BAR_MOVE_MIN })).toBe(true);
    expect(nextBarHidden({ ...base, hidden: false, lastY: 900, y: 900 + BAR_MOVE_MIN })).toBe(false);
  });
  it("메뉴가 열려 있거나 바 안에 초점이 있으면 내려도 숨기지 않는다", () => {
    expect(nextBarHidden({ hidden: false, blocked: true, lastY: 900, y: 1200 })).toBe(false);
    expect(nextBarHidden({ hidden: true, blocked: true, lastY: 900, y: 1200 })).toBe(false);
  });
  it("맨 위로 돌아오면 숨겨져 있던 바가 보인다", () => {
    expect(nextBarHidden({ ...base, hidden: true, lastY: 80, y: BAR_HIDE_AFTER })).toBe(false);
  });
});
