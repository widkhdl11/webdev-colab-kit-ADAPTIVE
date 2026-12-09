import { describe, expect, it } from "vitest";
import { earlyStatusFrom } from "@/entities/revgift-box/api/read-early-status";
import { earlyStatusParts, nextMonthLabel } from "./early-status";

// 홈 초기 크리에이터 한 줄(revgift-box INV-GB25 · home.md member-early)

const base = { rank: 3, monthly: 30, feeKrw: 300 };

describe("초기 크리에이터 한 줄 (INV-GB25)", () => {
  it("INV-GB25: 남은 건수가 있으면 순번 · 서비스료 · 남은 건수, 값은 서버가 준 그대로", () => {
    expect(earlyStatusParts({ ...base, left: 27 }, new Date("2026-12-10T03:00:00Z"))).toEqual([
      "초기 크리에이터 3번",
      "팬에게 보내기 서비스료 300원",
      "이번 달 27건 남음",
    ]);
    expect(earlyStatusParts({ rank: 12, left: 5, monthly: 40, feeKrw: 1000 }, new Date())).toEqual([
      "초기 크리에이터 12번",
      "팬에게 보내기 서비스료 1,000원",
      "이번 달 5건 남음",
    ]);
  });

  it("INV-GB25 (경계): 남은 0 이면 줄을 없애지 않고 「모두 사용」과 다음 달 1일을 적는다", () => {
    expect(earlyStatusParts({ ...base, left: 0 }, new Date("2026-12-10T03:00:00Z"))).toEqual([
      "초기 크리에이터 3번",
      "이번 달 300원 30건 모두 사용",
      "1월 1일부터 다시 30건",
    ]);
  });

  it("다음 달은 한국 시간 기준 — UTC 로는 11월 30일 16시여도 한국은 12월 1일이라 다음은 1월", () => {
    expect(nextMonthLabel(new Date("2026-11-30T16:00:00Z"))).toBe("1월 1일");
    expect(nextMonthLabel(new Date("2026-11-30T14:59:00Z"))).toBe("12월 1일");
  });

  it("INV-GB25 (실패경로): 응답이 null 이면 대상 아님(null), 모르는 칸이 섞이거나 꼴이 다르면 던진다", () => {
    expect(earlyStatusFrom(null)).toBeNull();
    expect(earlyStatusFrom({ rank: 3, left_lines: 27, monthly_lines: 30, early_fee_krw: 300 })).toEqual({ rank: 3, left: 27, monthly: 30, feeKrw: 300 });
    expect(() => earlyStatusFrom({ rank: 3, left_lines: 27, monthly_lines: 30, early_fee_krw: 300, used: 3 })).toThrow();
    expect(() => earlyStatusFrom({ rank: 3, left_lines: -1, monthly_lines: 30, early_fee_krw: 300 })).toThrow();
  });
});
