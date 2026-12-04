import { PHOTO_FORMATS, PHOTO_MAX_BYTES, PHOTO_SQUARE_SIDE } from "./photo-limits";

// 사진 올리기 버튼 아래 안내 목록(크기·용량·형식) — 2026-12-05 사용자 지시(참고: SOOP 프로필 이미지 설정의 점 목록).
// 크기·용량·형식은 서버가 실제로 쓰는 상수에서 만든다. 권리 안내 줄은 팬마크에만 붙인다(creator-link INV-E12).

const FORMAT_LABEL: Record<(typeof PHOTO_FORMATS)[number], string> = { jpeg: "JPG", png: "PNG", webp: "WebP" };

/** 정사각 사진(프로필 사진·팬마크) 권장 크기 */
export const SQUARE_SIZE_LABEL = `${PHOTO_SQUARE_SIDE}×${PHOTO_SQUARE_SIDE}px 정사각형`;
/** 크리에이터 배경 사진 권장 크기 — design-rules 「업로드 안내 권장 크기 1200×600px」(카드 배너 2:1) */
export const BACKGROUND_SIZE_LABEL = "1200×600px 가로형";
/** 팬 배경 사진 — 정한 권장 크기가 없어 모양만 */
export const WIDE_PHOTO_LABEL = "가로형 사진";

/** 팬마크 안내 목록의 마지막 줄(INV-E12) */
export const IMAGE_RIGHTS_NOTICE = "직접 만들었거나 사용 권한이 있는 이미지만 올려 주세요. 권리를 침해한 이미지는 삭제될 수 있습니다.";

/** 크기·용량·형식 세 줄 */
export function photoSpecLines(sizeLabel: string): string[] {
  return [
    `권장 크기: ${sizeLabel}`,
    `최대 용량: ${PHOTO_MAX_BYTES / 1024 / 1024}MB`,
    `파일 형식: ${PHOTO_FORMATS.map((f) => FORMAT_LABEL[f]).join(", ")}`,
  ];
}
