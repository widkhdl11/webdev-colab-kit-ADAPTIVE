import { describe, expect, it } from "vitest";
import {
  FOLLOWER_PAGE_SIZE,
  FOLLOWER_QUERY_MAX,
  followerListHref,
  followerListQuery,
  followerPageCount,
  isFanId,
  toCreatorFanProfile,
  toFollowerPage,
} from "./creator-fan-profile";

// 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 — 경계 파싱(스펙 creator-fan-profile INV-CP2 · CP3 · CP4 · CP5).

const ID = "00000000-0000-4000-a000-000000000003";
const PHOTO = `${ID}/p-2-${"a".repeat(32)}.webp`;
const BG = `${ID}/bg-1.webp`;

describe("INV-CP2 · CP5: 팬 한 명의 행 → 여섯 칸, 사진 경로는 꼴 검사를 지난 것만", () => {
  it("INV-CP2: 여섯 칸만 꺼내고 다른 칸(이메일 등)이 섞여 와도 버린다", () => {
    const got = toCreatorFanProfile([{ id: ID, nickname: "구름빵", photo_path: PHOTO, bg_path: BG, intro: "안녕", joined_on: "2026-03-02", email: "x@y" }]);
    expect(got).toEqual({ id: ID, nickname: "구름빵", photoPath: PHOTO, bgPath: BG, intro: "안녕", joinedOn: "2026-03-02" });
    expect(Object.keys(got!).sort()).toEqual(["bgPath", "id", "intro", "joinedOn", "nickname", "photoPath"]);
  });

  it("INV-CP5 (실패경로): 사진·배경 경로 꼴이 틀리면 null(기본 그림), 사진 자리에 배경 꼴이 와도 null", () => {
    const got = toCreatorFanProfile([{ id: ID, nickname: "구름빵", photo_path: "../x.webp", bg_path: PHOTO, intro: null, joined_on: "2026-03-02" }]);
    expect(got?.photoPath).toBeNull();
    expect(got?.bgPath).toBeNull();
    expect(got?.intro).toBe("");
  });

  it("INV-CP5: 빈 배열(볼 수 없는 팬)만 null(없는 화면)", () => {
    expect(toCreatorFanProfile([])).toBeNull();
  });

  it("INV-CP5 (실패경로): 배열이 아니거나 id·닉네임·가입일 꼴이 틀리면 던진다 — 읽기 실패를 없는 화면(404)으로 바꾸지 않는다", () => {
    expect(() => toCreatorFanProfile(undefined)).toThrow();
    expect(() => toCreatorFanProfile(null)).toThrow();
    expect(() => toCreatorFanProfile({ id: ID, nickname: "a", joined_on: "2026-03-02" })).toThrow();
    expect(() => toCreatorFanProfile([null])).toThrow();
    expect(() => toCreatorFanProfile([{ id: "x", nickname: "a", joined_on: "2026-03-02" }])).toThrow();
    expect(() => toCreatorFanProfile([{ id: ID, nickname: 3, joined_on: "2026-03-02" }])).toThrow();
    expect(() => toCreatorFanProfile([{ id: ID, nickname: "a", joined_on: "2026-3-2" }])).toThrow();
  });

  it("INV-CP5: 팬 id 꼴(uuid) — 아니면 DB 에 묻지 않고 없는 화면", () => {
    expect(isFanId(ID)).toBe(true);
    expect(isFanId("not-a-uuid")).toBe(false);
    expect(isFanId(`${ID} `)).toBe(false);
  });
});

describe("INV-CP3 · CP4: 목록 주소 값 → DB 인자", () => {
  it("INV-CP3: 기본은 선물 많은 순 · 1쪽 · 찾기 없음", () => {
    expect(followerListQuery({})).toEqual({ q: null, sort: "gifts", page: 1 });
  });

  it("INV-CP4: 찾기는 앞뒤 공백을 빼고, 비면 없음, 닉네임 최대 길이까지만(글자 단위)", () => {
    // 닉네임 최대 길이(가입 규칙 12자)·DB 함수의 12 와 같은 값 — entities 의 다른 묶음(session)을 가져오지 않으려고 값을 직접 적는다
    expect(FOLLOWER_QUERY_MAX).toBe(12);
    expect(followerListQuery({ q: "  별% " }).q).toBe("별%");
    expect(followerListQuery({ q: "   " }).q).toBeNull();
    expect(followerListQuery({ q: "가".repeat(FOLLOWER_QUERY_MAX + 3) }).q).toBe("가".repeat(FOLLOWER_QUERY_MAX));
    expect(followerListQuery({ q: "😀".repeat(FOLLOWER_QUERY_MAX + 1) }).q).toBe("😀".repeat(FOLLOWER_QUERY_MAX));
    expect(followerListQuery({ q: ["a", "b"] }).q).toBe("a");
    // 자른 끝에 공백이 남으면 한 번 더 뺀다
    expect(followerListQuery({ q: `${"가".repeat(FOLLOWER_QUERY_MAX - 1)} 나` }).q).toBe("가".repeat(FOLLOWER_QUERY_MAX - 1));
  });

  it("INV-CP3 (실패경로): 모르는 순서 값·틀린 쪽 번호는 기본값", () => {
    expect(followerListQuery({ sort: "name" }).sort).toBe("name");
    expect(followerListQuery({ sort: "recent" }).sort).toBe("gifts");
    for (const page of ["0", "-1", "abc", "1.5", "99999999999"]) expect(followerListQuery({ page }).page, page).toBe(1);
    expect(followerListQuery({ page: "3" }).page).toBe(3);
  });

  it("INV-CP3: 주소는 기본값을 빼고 만든다 — 뒤로 가기로 같은 쪽에 돌아온다", () => {
    expect(followerListHref({ q: null, sort: "gifts", page: 1 })).toBe("/creator/fans");
    expect(followerListHref({ q: "별 %", sort: "name", page: 3 })).toBe("/creator/fans?q=%EB%B3%84+%25&sort=name&page=3");
  });

  it("INV-CP3: 쪽 수 = 전체 ÷ 한 쪽(FOLLOWER_PAGE_SIZE) 올림, 0명이면 1쪽", () => {
    expect(followerPageCount(0)).toBe(1);
    expect(followerPageCount(FOLLOWER_PAGE_SIZE)).toBe(1);
    expect(followerPageCount(FOLLOWER_PAGE_SIZE + 1)).toBe(2);
  });
});

describe("INV-CP3: 목록 응답 → 전체 수 + 줄(세 칸)", () => {
  it("INV-CP3: 줄마다 세 칸만, 사진 꼴이 틀리면 null", () => {
    const got = toFollowerPage({ total: 2, fans: [{ id: ID, nickname: "a", photo_path: PHOTO, gifts: 3 }, { id: ID, nickname: "b", photo_path: "x" }] });
    expect(got).toEqual({ total: 2, fans: [{ id: ID, nickname: "a", photoPath: PHOTO }, { id: ID, nickname: "b", photoPath: null }] });
  });

  it("INV-CP3 (실패경로): 모양이 다르면 던진다 — 0명 화면으로 바꾸지 않는다", () => {
    expect(() => toFollowerPage(null)).toThrow();
    expect(() => toFollowerPage({ total: "2", fans: [] })).toThrow();
  });
});
