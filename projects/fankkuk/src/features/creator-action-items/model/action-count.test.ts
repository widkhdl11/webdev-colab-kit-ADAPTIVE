import { describe, expect, it } from "vitest";
import { creatorActionCount } from "./action-count";

describe("INV-J6: 크리에이터 지금 할 일 건수 — 처리할 일 줄 + 선물함 카드", () => {
  it("INV-J6: 줄 2 + 카드 1 = 3, 카드만 있으면 카드 수", () => {
    expect(creatorActionCount([1, 2], [1])).toBe(3);
    expect(creatorActionCount([], [1])).toBe(1);
  });
  it("INV-J6 (실패경로): 처리할 일을 못 읽었으면(null) 0", () => {
    expect(creatorActionCount(null, [1])).toBe(0);
  });
});
