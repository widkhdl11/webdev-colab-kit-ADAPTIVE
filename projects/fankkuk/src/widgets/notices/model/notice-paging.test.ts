import { describe, expect, it } from "vitest";
import { NOTICE_PAGE_SIZE, noticePaging } from "./notice-paging";

// 공지 목록 쪽 번호와 대표 주소(2026-12-01 사용자): 2쪽부터는 ?page= 를 대표 주소에 남기고, 1쪽은 /notices. page 외의 쿼리는 뺀다.
// 쪽 수는 정한 값(NOTICE_PAGE_SIZE)에서 계산한다 — 숫자를 시험에 박지 않는다.

const pages = (n: number) => n * NOTICE_PAGE_SIZE;

describe("noticePaging", () => {
  it("쪽 번호가 없으면 1쪽, 대표 주소는 /notices", () => {
    expect(noticePaging(undefined, pages(3))).toEqual({ page: 1, pageCount: 3, canonical: "/notices", exists: true });
  });
  it("?page=1 로 열어도 대표 주소는 /notices", () => {
    expect(noticePaging("1", pages(3)).canonical).toBe("/notices");
  });
  it("2쪽부터는 ?page= 를 대표 주소에 남긴다", () => {
    expect(noticePaging("2", pages(3))).toEqual({ page: 2, pageCount: 3, canonical: "/notices?page=2", exists: true });
    expect(noticePaging("3", pages(3)).canonical).toBe("/notices?page=3");
  });
  it("공지 수를 넘는 쪽은 없는 쪽으로 판정한다", () => {
    expect(noticePaging("4", pages(3))).toEqual({ page: 3, pageCount: 3, canonical: "/notices?page=3", exists: false });
    expect(noticePaging("2", 0).exists).toBe(false);
    expect(noticePaging("2", NOTICE_PAGE_SIZE).exists).toBe(false);
    expect(noticePaging("2", NOTICE_PAGE_SIZE + 1).exists).toBe(true);
  });
  it("자릿수가 아주 큰 쪽 번호도 없는 쪽이다(1쪽으로 바꾸지 않는다)", () => {
    expect(noticePaging("1234567890", pages(3)).exists).toBe(false);
    expect(noticePaging("9".repeat(400), pages(3)).exists).toBe(false);
  });
  it("공지가 0건이어도 1쪽은 있다", () => {
    expect(noticePaging(undefined, 0)).toEqual({ page: 1, pageCount: 1, canonical: "/notices", exists: true });
  });
  it("숫자가 아니거나 1보다 작은 쪽 번호는 1쪽으로 본다", () => {
    for (const raw of ["abc", "0", "-3", ""]) expect(noticePaging(raw, pages(3)).canonical).toBe("/notices");
  });
  it("숫자 뒤에 다른 글자가 붙은 쪽 번호(2abc·2.5)는 1쪽으로 본다 — 같은 내용이 여러 대표 주소로 갈리지 않게", () => {
    expect(noticePaging("2abc", pages(3)).page).toBe(1);
    expect(noticePaging("2.5", pages(3)).page).toBe(1);
  });
  it("같은 쿼리가 여럿이면(?page=2&page=3) 1쪽으로 본다", () => {
    expect(noticePaging(["2", "3"], pages(3)).page).toBe(1);
  });
});
