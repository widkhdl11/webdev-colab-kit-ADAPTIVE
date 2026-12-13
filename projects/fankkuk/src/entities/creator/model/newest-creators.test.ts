import { describe, expect, it } from "vitest";
import type { CreatorCard } from "./creator-card";
import { newestFirst } from "./newest-creators";

const card = (id: string, verified = true): CreatorCard => ({
  id,
  name: id,
  platform: "치지직",
  tags: ["치지직"],
  channelTitle: "",
  intro: "",
  alias: "",
  approvalMinutes: null,
  faceTone: "",
  following: false,
  handle: null,
  photoPath: null,
  verified,
});

describe("newestFirst", () => {
  it("최근에 들어온 크리에이터가 앞에 온다", () => {
    expect(newestFirst([card("a"), card("b"), card("c")], 4, null).map((c) => c.id)).toEqual(["c", "b", "a"]);
  });

  it("앞 limit 명만 — 가장 오래된 사람이 빠진다", () => {
    expect(newestFirst([card("a"), card("b"), card("c"), card("d"), card("e")], 4, null).map((c) => c.id)).toEqual(["e", "d", "c", "b"]);
  });

  it("받은 목록을 바꾸지 않는다", () => {
    const list = [card("a"), card("b")];
    newestFirst(list, 4, ["a", "b"]);
    expect(list.map((c) => c.id)).toEqual(["a", "b"]);
  });

  // 찾기 목록은 「인증된 사람 먼저, 그 안에서 가입 순」이라 그대로 뒤집으면 미인증이 앞에 선다(2026-12-13 사용자 「응 고치고」)
  it("가입 순서(joinOrder)를 주면 인증 여부와 상관없이 최근 가입 순 — 찾기 목록의 인증 먼저 순서를 따르지 않는다", () => {
    // 가입: A(12-01 미인증) → B(12-05 인증) → C(12-10 미인증) → D(12-12 인증). 찾기 목록 순서는 B, D, A, C
    const search = [card("B"), card("D"), card("A", false), card("C", false)];
    expect(newestFirst(search, 4, ["A", "B", "C", "D"]).map((c) => c.id)).toEqual(["D", "C", "B", "A"]);
  });

  it("가입 순서에 없는 카드는 맨 뒤 — 가입 순서에만 있는 사람(팔로우한 숨김 크리에이터)은 넣지 않는다", () => {
    expect(newestFirst([card("a"), card("x"), card("b")], 4, ["a", "hidden", "b"]).map((c) => c.id)).toEqual(["b", "a", "x"]);
  });

  it("(실패경로) 가입 순서를 못 읽었으면(null) · 비어 있으면([]) 받은 목록을 뒤집는 옛 순서", () => {
    expect(newestFirst([card("a"), card("b"), card("c")], 4, null).map((c) => c.id)).toEqual(["c", "b", "a"]);
    expect(newestFirst([card("a"), card("b"), card("c")], 4, []).map((c) => c.id)).toEqual(["c", "b", "a"]);
  });
});
