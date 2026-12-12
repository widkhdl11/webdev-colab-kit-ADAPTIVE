import { describe, expect, it } from "vitest";
import {
  subLineKind,
  queryMatchRange,
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_LIMIT,
  SUGGEST_MIN_CHARS,
  SUGGEST_QUERY_MAX,
  suggestLineOf,
  suggestQueryOf,
  suggestQueryReady,
} from "./creator-suggest";

describe("INV-CQ6: 자동완성 실무 값 넷", () => {
  it("INV-CQ6: 결과 8 · 최소 1자 · 입력 지연 250ms · 검색어 50자(찾기 화면 q 자르기와 같은 값)", () => {
    expect([SUGGEST_LIMIT, SUGGEST_MIN_CHARS, SUGGEST_DEBOUNCE_MS, SUGGEST_QUERY_MAX]).toEqual([8, 1, 250, 50]);
  });
});

describe("INV-CQ3: 검색어 자르기", () => {
  it("INV-CQ3 (S3): 앞뒤 공백을 빼고 SUGGEST_QUERY_MAX 자에서 자른다", () => {
    const long = "가".repeat(SUGGEST_QUERY_MAX + 10);
    expect(suggestQueryOf(`  ${long}  `)).toBe("가".repeat(SUGGEST_QUERY_MAX));
    expect(suggestQueryOf("　하루 ")).toBe("하루");
  });

  it("INV-CQ3 (S3b, 실패경로): 공백만이면 부르지 않는다 — 한 글자면 부른다(최소 1자)", () => {
    expect(suggestQueryReady(suggestQueryOf("   　"))).toBe(false);
    expect(suggestQueryReady(suggestQueryOf("달"))).toBe(true);
  });
});

describe("맞은 글자 굵게 — 자리 찾기", () => {
  it("공백을 건너뛰며 맞춰 원래 글자 위치를 돌려준다", () => {
    expect(queryMatchRange("쿠키하루", "하루")).toEqual([2, 4]);
    expect(queryMatchRange("cookie haru", "EHA")).toEqual([5, 9]);
    expect(queryMatchRange("쿠키하루", "하 루")).toEqual([2, 4]);
  });

  it("(실패경로) 맞지 않거나 빈 검색어면 null", () => {
    expect(queryMatchRange("쿠키하루", "달")).toBeNull();
    expect(queryMatchRange("쿠키하루", "  ")).toBeNull();
  });
});

describe("INV-CQ5: 브라우저로 보내는 줄", () => {
  it("INV-CQ5: 저장 경로·링크용 아이디 대신 공개 사진 주소와 페이지 주소 — 계정 id·노출 값·팔로우 여부는 없다", () => {
    const line = suggestLineOf(
      { id: "00000000-0000-4000-b000-000000000001", name: "하루", handle: "haru", photoPath: null, faceTone: "var(--face-1)", alias: "haru", tags: ["노래"], platform: "치지직", verified: true },
      "https://x.supabase.co",
    );
    expect(Object.keys(line).sort()).toEqual(["alias", "faceTone", "href", "id", "name", "photoUrl", "tags", "verified"]);
    expect(line.href).toBe("/haru");
  });
});

describe("자동완성 작은 줄 — 로마자 이름 / 태그 / 없음", () => {
  const base = { name: "별빛", alias: "byeolbit", tags: ["노래", "게임"] };
  it("이름으로 맞으면 로마자로도 맞아도 태그", () => {
    expect(subLineKind({ ...base, alias: "별빛b" }, "별빛")).toBe("tags");
  });
  it("이름이 아니라 로마자 이름으로만 맞으면 로마자", () => {
    expect(subLineKind(base, "BYEOL")).toBe("alias");
  });
  it("로마자 이름이 비었으면 태그", () => {
    expect(subLineKind({ ...base, alias: "" }, "노래")).toBe("tags");
  });
  it("어디에도 안 맞고 태그가 없으면 없음", () => {
    expect(subLineKind({ ...base, tags: [] }, "노래")).toBe("none");
  });
  it("로마자로 맞지 않고 태그가 있으면 태그", () => {
    expect(subLineKind(base, "노래")).toBe("tags");
  });
});
