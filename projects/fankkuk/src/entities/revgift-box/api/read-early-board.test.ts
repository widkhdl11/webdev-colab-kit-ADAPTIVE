import { describe, expect, it } from "vitest";
import { earlyBoardFrom, readEarlyBoard } from "./read-early-board";

// 메인 초기 크리에이터 판 공개 읽기(revgift-box INV-GB24) — 판이 받는 값은 한도·찬 자리 수·ID 순서뿐이고, 다른 칸이 섞여 오면 받지 않는다.
// DB 쪽(누가 읽어도 같은 결과·찾기 목록과 같은 조건·순번 표 직접 읽기 거부)은 tests/integration/early-board-db.integration.test.ts 가 본다.

const A = "00000000-0000-4000-c000-0000000000b1";
const B = "00000000-0000-4000-c000-0000000000b2";
const ok = [{ max_seats: 50, taken: 3, ids: [B, A] }];
const client = (res: { data: unknown; error: { code: string } | null }) => ({ rpc: async () => res }) as never;

describe("초기 크리에이터 판 읽기 (INV-GB24)", () => {
  it("한 줄짜리 응답을 화면이 쓰는 이름으로 옮기고, ID 순서를 그대로 둔다", () => {
    expect(earlyBoardFrom(ok)).toEqual({ max: 50, taken: 3, ids: [B, A] });
  });

  it("INV-GB24 (실패경로): 순번 숫자·받은 시각·사용량 같은 모르는 칸이 섞여 오면 받지 않는다(null)", () => {
    for (const extra of [{ rank: 1 }, { granted_at: "2026-12-08T00:00:00Z" }, { used: 3 }]) {
      expect(earlyBoardFrom([{ ...ok[0], ...extra }])).toBeNull();
    }
  });

  it("(실패경로) 줄이 없거나 둘이거나, 값이 음수·소수·ID 꼴이 아니면 null", () => {
    expect(earlyBoardFrom([])).toBeNull();
    expect(earlyBoardFrom([...ok, ...ok])).toBeNull();
    expect(earlyBoardFrom([{ max_seats: 50, taken: -1, ids: [] }])).toBeNull();
    expect(earlyBoardFrom([{ max_seats: 50, taken: 1.5, ids: [] }])).toBeNull();
    expect(earlyBoardFrom([{ max_seats: 50, taken: 1, ids: ["하루"] }])).toBeNull();
    expect(earlyBoardFrom(null)).toBeNull();
  });

  it("(실패경로) 못 읽거나 꼴이 다르면 던진다 — 판 값을 지어내지 않는다", async () => {
    await expect(readEarlyBoard(client({ data: null, error: { code: "42501" } }))).rejects.toThrow("42501");
    await expect(readEarlyBoard(client({ data: [{ ...ok[0], rank: 1 }], error: null }))).rejects.toThrow();
    await expect(readEarlyBoard(client({ data: ok, error: null }))).resolves.toEqual({ max: 50, taken: 3, ids: [B, A] });
  });
});
