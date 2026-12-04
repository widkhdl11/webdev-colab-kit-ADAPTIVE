import { describe, expect, it } from "vitest";
import { FAN_NAME_MAX } from "./fan-name";

// 팬을 부르는 이름 (추가분 4-1)

describe("FAN_NAME_MAX", () => {
  it("최대 글자 수는 10자", () => {
    expect(FAN_NAME_MAX).toBe(10);
  });
});
