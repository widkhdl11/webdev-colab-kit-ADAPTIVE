import { describe, expect, it } from "vitest";
import { followZoneShown, keepFollowOrder, sameIdSet, type FollowZoneItem } from "./follow-zone";

// INV-FZ8 ②: 같은 화면(같은 경로)에서 다시 그려지면 아래쪽 순서를 직전대로, 경로·사람이 바뀌면 받은 순서.
const item = (id: string): FollowZoneItem => ({ id, name: id, href: `/c/${id}`, photoUrl: null, faceTone: "t1" });
const list = (...ids: string[]) => ids.map(item);
const ids = (xs: readonly FollowZoneItem[]) => xs.map((x) => x.id);

describe("INV-FZ8 ②: 같은 화면 순서 유지 — keepFollowOrder", () => {
  it("직전 기억이 없으면 받은 순서 그대로, 기억은 아래쪽 id", () => {
    const r = keepFollowOrder(list("a", "b", "c", "d"), 1, "/home", null);
    expect(ids(r.items)).toEqual(["a", "b", "c", "d"]);
    expect(r.memory).toEqual({ pathname: "/home", rest: ["b", "c", "d"] });
  });

  it("같은 경로 · 같은 사람이면 서버가 새로 섞어도 아래쪽은 직전 순서", () => {
    const prev = { pathname: "/home", rest: ["b", "c", "d"] };
    const r = keepFollowOrder(list("a", "d", "b", "c"), 1, "/home", prev);
    expect(ids(r.items)).toEqual(["a", "b", "c", "d"]);
    expect(r.memory.rest).toEqual(["b", "c", "d"]);
  });

  it("위 fixed 줄은 늘 받은 순서(기억과 상관없이)", () => {
    const prev = { pathname: "/home", rest: ["c", "d"] };
    const r = keepFollowOrder(list("b", "a", "d", "c"), 2, "/home", prev);
    expect(ids(r.items)).toEqual(["b", "a", "c", "d"]);
  });

  it("경로가 바뀌면 받은 순서", () => {
    const prev = { pathname: "/home", rest: ["b", "c", "d"] };
    const r = keepFollowOrder(list("a", "d", "b", "c"), 1, "/gifts", prev);
    expect(ids(r.items)).toEqual(["a", "d", "b", "c"]);
    expect(r.memory).toEqual({ pathname: "/gifts", rest: ["d", "b", "c"] });
  });

  it("같은 경로라도 아래쪽 사람이 달라지면(팔로우 취소·추가) 받은 순서", () => {
    const prev = { pathname: "/home", rest: ["b", "c", "d"] };
    expect(ids(keepFollowOrder(list("a", "c", "b"), 1, "/home", prev).items)).toEqual(["a", "c", "b"]);
    expect(ids(keepFollowOrder(list("a", "e", "d", "c", "b"), 1, "/home", prev).items)).toEqual(["a", "e", "d", "c", "b"]);
  });

  it("같은 수인데 사람이 바뀐 경우(하나 빠지고 하나 들어옴)도 받은 순서", () => {
    const prev = { pathname: "/home", rest: ["b", "c", "d"] };
    expect(ids(keepFollowOrder(list("a", "e", "c", "b"), 1, "/home", prev).items)).toEqual(["a", "e", "c", "b"]);
  });
});

describe("sameIdSet", () => {
  it("순서와 상관없이 같은 사람들이면 참, 수나 사람이 다르면 거짓", () => {
    expect(sameIdSet(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameIdSet(["a", "b"], ["a"])).toBe(false);
    expect(sameIdSet(["a", "b"], ["a", "c"])).toBe(false);
    expect(sameIdSet([], [])).toBe(true);
  });
});

describe("followZoneShown (INV-FZ3 · FZ7)", () => {
  it("0명이면 구역을 그리지 않고, 1명 이상이거나 읽기 실패면 그린다(실패는 0명과 다르게 — 제목 줄)", () => {
    expect(followZoneShown({ status: "ok", fixed: 0, items: [] })).toBe(false);
    expect(followZoneShown({ status: "ok", fixed: 0, items: [item("a")] })).toBe(true);
    expect(followZoneShown({ status: "error" })).toBe(true);
  });
});
