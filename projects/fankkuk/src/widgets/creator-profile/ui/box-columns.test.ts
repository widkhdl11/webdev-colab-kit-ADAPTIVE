import { describe, expect, it } from "vitest";
import { boxColumns } from "./box-tiles";

// 공개 페이지 진행 중인 선물함 줄 격자(design-rules 60절) — 마지막 줄이 덜 차지 않는 칸 수
describe("boxColumns", () => {
  it("1개 1칸 · 2·4개 2칸 · 3·6개 3칸", () => {
    expect([1, 2, 3, 4, 6].map(boxColumns)).toEqual([1, 2, 3, 2, 3]);
  });
  it("(실패경로) 어느 칸 수로도 맞지 않는 5·7개는 3칸, 0개는 1칸", () => {
    expect([5, 7, 0].map(boxColumns)).toEqual([3, 3, 1]);
  });
});
