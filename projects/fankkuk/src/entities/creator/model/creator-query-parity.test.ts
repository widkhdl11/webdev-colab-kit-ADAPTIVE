import { describe, expect, it } from "vitest";
import { matchesCreatorQuery } from "./creator-card";
import { CASE_CARD, CREATOR_QUERY_CASES } from "./creator-query-cases";

// INV-CQ2(브라우저 쪽): 같은 사례 표를 DB 자동완성 함수에도 돌린다(tests/integration/sidebar-follow-autocomplete-db.integration.test.ts).

describe("INV-CQ2: 검색 규칙 사례 표 — 브라우저 쪽(matchesCreatorQuery)", () => {
  for (const c of CREATOR_QUERY_CASES) {
    it(`INV-CQ2 (S2${c.match ? "" : " 실패경로"}): ${c.label} — 「${c.query}」 → ${c.match ? "맞음" : "안 맞음"}`, () => {
      expect(matchesCreatorQuery(CASE_CARD, c.query)).toBe(c.match);
    });
  }

  it("INV-CQ2 (S2b, 실패경로): 채널 이름 칸이 있어도 그 글로는 맞지 않는다 — 검색 대상 칸이 아니다", () => {
    expect(matchesCreatorQuery({ ...CASE_CARD }, CASE_CARD.channelTitle)).toBe(false);
  });
});
