import { describe, expect, it } from "vitest";
import { initialPickId, pickedOutsideList } from "./send-pick";

// 선물 보내기 화면의 크리에이터 고르기 — 인증 전 크리에이터는 고를 수 없다(creator-verification INV-V22, 시안 channel-verify-gift-gate-20261204).
// 고를 수 없을 뿐 목록에서는 빼지 않는다(목록 판정은 sender-rule 의 sendList — 시험은 sender-rule.test.ts).

const c = (id: string, following: boolean, verified: boolean) => ({ id, following, verified });

describe("initialPickId — 주소(?creator=)로 고른 사람을 미리 골라 둘지 (INV-V22)", () => {
  const list = [c("a", true, true), c("b", true, false)];

  it("INV-V22: 목록에 있는 인증 완료 크리에이터면 미리 고른다", () => {
    expect(initialPickId(list, "a")).toBe("a");
  });

  it("INV-V22 (실패경로): 목록에 있어도 인증 전이면 미리 고르지 않는다 — 목록에 없거나 주소에 없으면 빈 값", () => {
    expect(initialPickId(list, "b")).toBe("");
    expect(initialPickId(list, "z")).toBe("");
    expect(initialPickId(list, null)).toBe("");
  });
});

describe("pickedOutsideList — 주소로 고른 사람을 미리 고르지 못했을 때 (INV-V22)", () => {
  it("INV-V22: 인증 전이면 팔로우 여부와 상관없이 「보낼 수 없음」 쪽 — 「팔로우하고 선물 보내기」로 가지 않는다", () => {
    expect(pickedOutsideList(c("b", true, false))).toEqual({ unverifiedPick: c("b", true, false), followFirst: null });
    expect(pickedOutsideList(c("b", false, false))).toEqual({ unverifiedPick: c("b", false, false), followFirst: null });
  });

  it("INV-L9 (실패경로): 인증 완료이고 팔로우하지 않았으면 「팔로우하고 선물 보내기」 쪽, 고른 사람이 없으면 둘 다 없다", () => {
    expect(pickedOutsideList(c("a", false, true))).toEqual({ unverifiedPick: null, followFirst: c("a", false, true) });
    expect(pickedOutsideList(undefined)).toEqual({ unverifiedPick: null, followFirst: null });
  });
});
