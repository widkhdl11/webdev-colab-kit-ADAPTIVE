import { describe, expect, it } from "vitest";
import { cropMaxLongSide } from "@/shared/ui/photo-crop-dialog";
import { PHOTO_MAX_BYTES, PHOTO_SQUARE_SIDE } from "./photo-limits";
import { centeredCropArea, cropOutputName, cropOutputSize, cropOutputType } from "./crop-photo";

// 자른 사진의 크기·형식 — 결과는 그대로 서버로 가므로 서버가 받는 형식·상한 안이어야 한다.

describe("cropOutputSize — 긴 변이 상한을 넘으면 같은 비율로 줄이고, 작은 구역은 키우지 않는다", () => {
  it("상한보다 큰 정사각 구역은 상한으로 줄인다", () => {
    expect(cropOutputSize({ width: 3000, height: 3000 }, 1024)).toEqual({ width: 1024, height: 1024 });
  });
  it("가로형은 비율을 지킨 채 긴 변만 상한에 맞춘다", () => {
    expect(cropOutputSize({ width: 4000, height: 2000 }, 1600)).toEqual({ width: 1600, height: 800 });
  });
  it("상한보다 작은 구역은 그대로(소수점은 반올림)", () => {
    expect(cropOutputSize({ width: 300.4, height: 99.6 }, 1600)).toEqual({ width: 300, height: 100 });
  });
  it("아주 가는 구역도 1px 아래로 내려가지 않는다", () => {
    expect(cropOutputSize({ width: 5000, height: 1 }, 1600)).toEqual({ width: 1600, height: 1 });
  });
});

describe("centeredCropArea — 열어 보지 않은 틀의 처음 구역은 사진 가운데의 가장 큰 구역", () => {
  it("가로로 긴 사진(16:9)에서 2.8:1 은 폭 전체 · 위아래 가운데", () => {
    expect(centeredCropArea({ width: 2560, height: 1440 }, 2.8)).toEqual({ x: 0, y: 263, width: 2560, height: 914 });
  });
  it("같은 사진에서 2:1 은 폭 전체 · 높이 1280", () => {
    expect(centeredCropArea({ width: 2560, height: 1440 }, 2)).toEqual({ x: 0, y: 80, width: 2560, height: 1280 });
  });
  it("세로 사진에서는 폭이 다 차고 위아래가 잘린다", () => {
    expect(centeredCropArea({ width: 1000, height: 2000 }, 2)).toEqual({ x: 0, y: 750, width: 1000, height: 500 });
  });
  it("더 가로로 긴 사진(4:1)에서 2:1 은 높이 전체 · 좌우 가운데", () => {
    expect(centeredCropArea({ width: 4000, height: 1000 }, 2)).toEqual({ x: 1000, y: 0, width: 2000, height: 1000 });
  });
});

describe("cropOutputType·cropOutputName — JPEG 원본만 JPEG, 나머지는 투명을 지키는 PNG", () => {
  it("형식", () => {
    expect(cropOutputType("image/jpeg")).toBe("image/jpeg");
    expect(cropOutputType("image/png")).toBe("image/png");
    expect(cropOutputType("image/webp")).toBe("image/png");
  });
  it("이름은 확장자만 결과 형식으로 바꾼다", () => {
    expect(cropOutputName("내 사진.webp", "image/png")).toBe("내 사진.png");
    expect(cropOutputName("a.b.JPEG", "image/jpeg")).toBe("a.b.jpg");
    expect(cropOutputName("noext", "image/png")).toBe("noext.png");
  });
});

describe("cropMaxLongSide — 서버가 다시 굽는 크기보다 크고, PNG 로 만들어도 올리기 상한 안", () => {
  it("정사각은 서버 한 변(512)보다 크다", () => {
    expect(cropMaxLongSide(1)).toBeGreaterThanOrEqual(PHOTO_SQUARE_SIDE);
  });
  it.each([1, 2, 3])("비율 %s: 압축하지 않은 RGBA 크기도 상한 안", (aspect) => {
    const long = cropMaxLongSide(aspect);
    const short = Math.round(long / aspect);
    expect(long * short * 4).toBeLessThan(PHOTO_MAX_BYTES);
  });
});
