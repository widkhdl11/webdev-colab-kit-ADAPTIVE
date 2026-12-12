import { describe, expect, it } from "vitest";
import { FOLLOW_TOP_COUNT, sidebarFollowOrder } from "./follow-order";

// INV-FZ8 ②: 사이드바 구역 — 선물한 사람 앞 FOLLOW_TOP_COUNT 명은 DB 순서 그대로 위, 나머지는 섞어 그 아래.

const row = (id: string, giftCount: number) => ({ id, giftCount });
/** 정해진 수열을 돌려주는 난수 — 섞기 결과를 고정한다 */
function seq(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}
const ids = (rows: readonly { id: string }[]) => rows.map((r) => r.id);

describe("INV-FZ8 ②: 위 3명 고정 + 나머지 섞기", () => {
  // DB 순서: 선물 많은 순 → 0번인 사람들(최근 팔로우한 순)
  const db = [row("g5", 5), row("g3", 3), row("g2", 2), row("g1", 1), ...Array.from({ length: 10 }, (_, i) => row(`z${i}`, 0))];

  it("INV-FZ8 (S11d): 선물한 사람 앞 3명은 늘 같은 순서로 맨 위 — 상수 FOLLOW_TOP_COUNT", () => {
    expect(FOLLOW_TOP_COUNT).toBe(3);
    for (const r of [seq([0]), seq([0.99]), seq([0.3, 0.7, 0.1])]) {
      expect(ids(sidebarFollowOrder(db, r)).slice(0, FOLLOW_TOP_COUNT)).toEqual(["g5", "g3", "g2"]);
    }
  });

  it("INV-FZ8 (S11d): 나머지(넷째로 선물한 사람 포함)는 섞인다 — 같은 사람들, 다른 순서", () => {
    const a = sidebarFollowOrder(db, seq([0]));
    const b = sidebarFollowOrder(db, seq([0.99]));
    const restA = ids(a).slice(FOLLOW_TOP_COUNT);
    const restB = ids(b).slice(FOLLOW_TOP_COUNT);
    expect([...restA].sort()).toEqual([...ids(db).slice(FOLLOW_TOP_COUNT)].sort());
    expect(restA).not.toEqual(restB);
    // 섞지 않은 DB 순서 그대로가 아니다(난수 0 이면 매 단계 맨 앞과 바꾼다)
    expect(restA).not.toEqual(ids(db).slice(FOLLOW_TOP_COUNT));
    expect(restA).toContain("g1");
  });

  it("INV-FZ8 (S11d): 선물한 사람이 1명이면 위 1명만 고정, 0명이면 전부 섞인다", () => {
    const one = [row("g", 2), row("a", 0), row("b", 0), row("c", 0)];
    for (const r of [seq([0]), seq([0.99])]) expect(sidebarFollowOrder(one, r)[0]!.id).toBe("g");
    const none = [row("a", 0), row("b", 0), row("c", 0)];
    expect(ids(sidebarFollowOrder(none, seq([0])))).not.toEqual(ids(none));
  });

  it("INV-FZ8 (실패경로): 선물 0번인 사람은 DB 순서에서 앞에 있어도 위 3명 자리에 들지 않는다", () => {
    const rows = [row("a", 0), row("g", 1), row("b", 0)];
    expect(sidebarFollowOrder(rows, seq([0.99]))[0]!.id).toBe("g");
  });

  it("INV-FZ8 (실패경로): 받은 배열을 바꾸지 않는다 — 팔로우 목록 화면은 같은 줄을 섞지 않고 쓴다(①)", () => {
    const copy = db.map((r) => ({ ...r }));
    sidebarFollowOrder(db, seq([0]));
    expect(db).toEqual(copy);
  });
});
