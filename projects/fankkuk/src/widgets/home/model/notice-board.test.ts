import { describe, expect, it } from "vitest";
import { NOTICE_LIST_ROWS, noticeBoard, type BoardNotice } from "./notice-board";

const n = (id: string, date: string, pinned = false): BoardNotice => ({ id, title: id, date, pinned });

describe("메인 「팬꾹 소식」 — 왼쪽 큰 칸·오른쪽 목록", () => {
  it("왼쪽은 고정한 공지 중 가장 최근 것 — 더 최근의 고정 안 한 공지가 있어도", () => {
    const { lead, rest } = noticeBoard([n("a", "2026-09-30", true), n("b", "2026-10-05", true), n("c", "2026-12-01"), n("d", "2026-11-01")]);
    expect(lead?.id).toBe("b");
    expect(rest.map((x) => x.id)).toEqual(["c", "d", "a"]);
  });

  it("고정한 공지가 없으면 가장 최근 공지가 왼쪽", () => {
    const { lead, rest } = noticeBoard([n("a", "2026-09-30"), n("b", "2026-10-05")]);
    expect(lead?.id).toBe("b");
    expect(rest.map((x) => x.id)).toEqual(["a"]);
  });

  it("오른쪽 목록은 왼쪽 것을 빼고 최근 순으로 정해진 줄 수까지", () => {
    const many = Array.from({ length: NOTICE_LIST_ROWS + 3 }, (_, i) => n(`x${i}`, `2026-10-${String(10 + i)}`));
    const { lead, rest } = noticeBoard(many);
    expect(rest).toHaveLength(NOTICE_LIST_ROWS);
    expect(rest).not.toContain(lead);
  });

  it("공지가 없으면 왼쪽도 목록도 없다", () => {
    expect(noticeBoard([])).toEqual({ lead: null, rest: [] });
  });
});
