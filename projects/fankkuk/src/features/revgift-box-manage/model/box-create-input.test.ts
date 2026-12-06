import { describe, expect, it } from "vitest";
import { BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX } from "@/entities/revgift-box/model/box-rules";
import {
  BOX_CAPACITY_INVALID,
  BOX_DESCRIPTION_INVALID,
  BOX_NAME_REQUIRED,
  capacityDigits,
  clampCapacity,
  normalizeBoxDescription,
  stepCapacity,
  validateBoxCreateInput,
} from "./box-create-input";

// 선물함 만들기 입력 검사(revgift-box INV-GB3) — 화면과 서버 라우트가 같이 쓰는 함수.

describe("받을 인원 칸", () => {
  it("숫자만 남긴 뒤 한도 자릿수에서 자른다 — 붙여 넣은 「1,000」은 「100」", () => {
    expect(capacityDigits("1,000")).toBe("1000".slice(0, String(BOX_CAPACITY_MAX).length));
    expect(capacityDigits("3a0명")).toBe("30");
    expect(capacityDigits("")).toBe("");
  });

  it("칸을 떠날 때: 범위 밖은 범위 끝으로, 「007」은 「7」, 빈 칸은 그대로", () => {
    expect(clampCapacity(String(BOX_CAPACITY_MAX + 1))).toBe(String(BOX_CAPACITY_MAX));
    expect(clampCapacity("0")).toBe("1");
    expect(clampCapacity("007")).toBe("7");
    expect(clampCapacity("")).toBe("");
  });

  it("− / + 는 빈 칸에서 1, 범위 끝에서 멈춘다", () => {
    expect(stepCapacity("", 1)).toBe("1");
    expect(stepCapacity("", -1)).toBe("1");
    expect(stepCapacity("1", -1)).toBe("1");
    expect(stepCapacity(String(BOX_CAPACITY_MAX), 1)).toBe(String(BOX_CAPACITY_MAX));
    expect(stepCapacity("29", 1)).toBe("30");
  });
});

describe("간단한 설명", () => {
  it("빈 값은 null, 한도 안 한 줄은 그대로", () => {
    expect(normalizeBoxDescription("")).toBeNull();
    expect(normalizeBoxDescription(null)).toBeNull();
    expect(normalizeBoxDescription("가".repeat(BOX_DESCRIPTION_MAX))).toBe("가".repeat(BOX_DESCRIPTION_MAX));
  });

  it("한도 초과 · 줄바꿈 · 보이지 않는 글자는 거부(undefined)", () => {
    expect(normalizeBoxDescription("가".repeat(BOX_DESCRIPTION_MAX + 1))).toBeUndefined();
    expect(normalizeBoxDescription("첫 줄\n둘째 줄")).toBeUndefined();
    expect(normalizeBoxDescription("고마운​팬")).toBeUndefined();
  });
});

describe("제출할 때 검사", () => {
  it("빈 폼은 이름·인원 안내, 설명은 비어도 된다", () => {
    const r = validateBoxCreateInput({ name: " ", description: "", capacity: "" });
    expect(r).toEqual({ ok: false, errors: { name: BOX_NAME_REQUIRED, capacity: BOX_CAPACITY_INVALID } });
  });

  it("설명이 틀리면 설명 안내", () => {
    const r = validateBoxCreateInput({ name: "겨울", description: "가".repeat(BOX_DESCRIPTION_MAX + 1), capacity: "10" });
    expect(r).toEqual({ ok: false, errors: { description: BOX_DESCRIPTION_INVALID } });
  });

  it("인원이 범위 밖이면 안내 — 칸을 떠나지 않고 바로 제출한 경우", () => {
    expect(validateBoxCreateInput({ name: "겨울", description: "", capacity: String(BOX_CAPACITY_MAX + 1) }).ok).toBe(false);
    expect(validateBoxCreateInput({ name: "겨울", description: "", capacity: "0" }).ok).toBe(false);
  });

  it("통과하면 보낼 값 — 앞뒤 공백 제거, 빈 설명은 null, 인원은 정수", () => {
    expect(validateBoxCreateInput({ name: "  겨울 선물 ", description: "  ", capacity: "007" })).toEqual({
      ok: true,
      payload: { name: "겨울 선물", description: null, capacity: 7 },
    });
    expect(validateBoxCreateInput({ name: "겨울", description: " 고마운 팬 ", capacity: "30" })).toEqual({
      ok: true,
      payload: { name: "겨울", description: "고마운 팬", capacity: 30 },
    });
  });
});
