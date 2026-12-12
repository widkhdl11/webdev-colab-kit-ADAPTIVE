import { describe, expect, it } from "vitest";
import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { FOLLOW_ZONE_VISIBLE, followZoneShown, keepFollowOrder, sameIdSet, zoneSlice, type FollowZoneItem } from "./follow-zone";

// INV-FZ8 ② · FF3 (개정 2026-12-12 카드 d2 「A」·d3 「1」, S22): 새로 불러오기 전까지 직전에 그린 구역을 지킨다.
const item = (id: string): FollowZoneItem => ({ id, name: id, href: `/c/${id}`, photoUrl: null, faceTone: "t1" });
const list = (...ids: string[]) => ids.map(item);
const ids = (xs: readonly FollowZoneItem[]) => xs.map((x) => x.id);
const drawn = (fixed: number, ...xs: string[]) => ({ items: list(...xs), fixed });
/** 상한(FOLLOW_ZONE_MAX)을 채운 목록 — 앞 글자 + 번호 */
const full = (p: string) => Array.from({ length: FOLLOW_ZONE_MAX }, (_, i) => `${p}${i}`);

describe("INV-FZ8 ②: 직전에 그린 구역 유지 — keepFollowOrder", () => {
  it("직전 기억이 없으면(페이지를 새로 불러옴) 받은 값 그대로, 기억은 그린 값", () => {
    const r = keepFollowOrder(list("a", "b", "c", "d"), 1, null);
    expect(ids(r.items)).toEqual(["a", "b", "c", "d"]);
    expect(ids(r.memory.items)).toEqual(["a", "b", "c", "d"]);
    expect(r.memory.fixed).toBe(1);
  });

  it("같은 사람이면 서버가 새로 섞어도 아래쪽은 직전 순서 — 경로와 상관없다(다른 화면으로 옮겨도)", () => {
    const r = keepFollowOrder(list("a", "d", "b", "c"), 1, drawn(1, "a", "b", "c", "d"));
    expect(ids(r.items)).toEqual(["a", "b", "c", "d"]);
    expect(ids(r.memory.items)).toEqual(["a", "b", "c", "d"]);
  });

  it("같은 사람이면 이름·사진은 받은 값(직전 순서만 지킨다)", () => {
    const fresh = list("a", "b").map((x) => ({ ...x, name: `${x.id}-새` }));
    expect(keepFollowOrder(fresh, 0, drawn(0, "b", "a")).items.map((x) => x.name)).toEqual(["b-새", "a-새"]);
  });

  it("위 fixed 줄은 아래쪽 사람이 같으면 받은 순서(선물 취소가 바로 보인다)", () => {
    const r = keepFollowOrder(list("b", "a", "d", "c"), 2, drawn(2, "a", "b", "c", "d"));
    expect(ids(r.items)).toEqual(["b", "a", "c", "d"]);
  });

  it("상한을 채운 목록끼리 사람이 다르면(DB 가 상한 밖에서 다른 사람을 골라 옴) 직전에 그린 줄 그대로", () => {
    const prev = drawn(1, ...full("a"));
    const r = keepFollowOrder(list(...full("b")), 1, prev);
    expect(ids(r.items)).toEqual(full("a"));
    expect(r.memory).toBe(prev);
  });

  it("상한 아래에서 아래쪽 사람이 달라지면(팔로우 끊기·더하기) 받은 값", () => {
    const prev = drawn(1, "a", "b", "c", "d");
    expect(ids(keepFollowOrder(list("a", "c", "b"), 1, prev).items)).toEqual(["a", "c", "b"]);
    expect(ids(keepFollowOrder(list("a", "e", "d", "c", "b"), 1, prev).items)).toEqual(["a", "e", "d", "c", "b"]);
    expect(ids(keepFollowOrder(list("a", "e", "c", "b"), 1, prev).items)).toEqual(["a", "e", "c", "b"]);
  });

  it("직전이 상한 아래였다가 상한을 채운 값이 오면(팔로워가 늘어남) 받은 값", () => {
    const r = keepFollowOrder(list(...full("b")), 0, drawn(0, "a", "b"));
    expect(ids(r.items)).toEqual(full("b"));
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

describe("zoneSlice (INV-FZ3 · FF4)", () => {
  const many = Array.from({ length: FOLLOW_ZONE_MAX + 3 }, (_, i) => i);
  it("앞 FOLLOW_ZONE_VISIBLE 명, 펼치면 FOLLOW_ZONE_MAX 명까지 — 더 있을 때만 「더보기」", () => {
    expect(zoneSlice(many, false)).toEqual({ shown: many.slice(0, FOLLOW_ZONE_VISIBLE), hasMore: true });
    expect(zoneSlice(many, true).shown).toHaveLength(FOLLOW_ZONE_MAX);
    expect(zoneSlice(many.slice(0, FOLLOW_ZONE_VISIBLE), false).hasMore).toBe(false);
    expect(zoneSlice(null, true)).toEqual({ shown: [], hasMore: false });
  });
});
