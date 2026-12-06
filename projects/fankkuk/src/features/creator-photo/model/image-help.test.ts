import { describe, expect, it } from "vitest";
import { BACKGROUND_SIZE_LABEL, IMAGE_RIGHTS_NOTICE } from "./image-help";

describe("크리에이터 사진 칸 안내 문구", () => {
  it("배경 사진 권장 크기는 design-rules 의 1200×600 가로형", () => {
    expect(BACKGROUND_SIZE_LABEL).toBe("1920×1080px 이상 가로형");
  });

  it("INV-E12: 팬마크 권리 안내 문장(2026-12-05 사용자 문구)", () => {
    expect(IMAGE_RIGHTS_NOTICE).toBe("직접 만들었거나 사용 권한이 있는 이미지만 올려 주세요. 권리를 침해한 이미지는 삭제될 수 있습니다.");
  });
});
