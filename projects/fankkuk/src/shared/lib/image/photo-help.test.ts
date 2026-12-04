import { describe, expect, it } from "vitest";
import { BACKGROUND_SIZE_LABEL, IMAGE_RIGHTS_NOTICE, photoSpecLines, SQUARE_SIZE_LABEL } from "./photo-help";
import { PHOTO_MAX_BYTES, PHOTO_SQUARE_SIDE } from "./photo-limits";

// 사진 올리기 칸 아래 안내 목록(크기·용량·형식) — 값은 서버가 실제로 쓰는 상수에서 만든다. 상수를 바꾸면 안내도 같이 바뀐다.

describe("사진 안내 목록 — 실제 상한 값으로", () => {
  it("크기·용량·형식 세 줄을 이 순서로 — 용량은 올리기 상한, 형식은 서버가 받는 세 형식", () => {
    expect(photoSpecLines(SQUARE_SIZE_LABEL)).toEqual([
      `권장 크기: ${PHOTO_SQUARE_SIDE}×${PHOTO_SQUARE_SIDE}px 정사각형`,
      `최대 용량: ${PHOTO_MAX_BYTES / 1024 / 1024}MB`,
      "파일 형식: JPG, PNG, WebP",
    ]);
  });

  it("배경 사진 권장 크기는 design-rules 의 1200×600 가로형", () => {
    expect(BACKGROUND_SIZE_LABEL).toBe("1200×600px 가로형");
  });

  it("권리 안내 문장(2026-12-05 사용자 문구)", () => {
    expect(IMAGE_RIGHTS_NOTICE).toBe("직접 만들었거나 사용 권한이 있는 이미지만 올려 주세요. 권리를 침해한 이미지는 삭제될 수 있습니다.");
  });
});
