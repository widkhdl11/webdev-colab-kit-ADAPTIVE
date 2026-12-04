import { describe, expect, it } from "vitest";
import { photoSpecLines, SQUARE_SIZE_LABEL } from "./photo-help";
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
});
