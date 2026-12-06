import { PHOTO_FORMATS, PHOTO_MAX_BYTES, PHOTO_SQUARE_SIDE } from "./photo-limits";

// 사진 올리기 버튼 아래 안내 목록(크기·용량·형식) — 2026-12-05 사용자 지시(참고: SOOP 프로필 이미지 설정의 점 목록).
// 크기·용량·형식은 서버가 실제로 쓰는 상수에서 만든다. 자리마다 다른 문구(크리에이터 배경 크기·팬마크 권리 안내)는 features/creator-photo/model/image-help.ts.

const FORMAT_LABEL: Record<(typeof PHOTO_FORMATS)[number], string> = { jpeg: "JPG", png: "PNG", webp: "WebP" };

/** 정사각 사진(프로필 사진·팬마크) 권장 크기 */
export const SQUARE_SIZE_LABEL = `${PHOTO_SQUARE_SIDE}×${PHOTO_SQUARE_SIDE}px 정사각형`;
/** 가로형 사진(팬 배경 사진 — 정한 권장 크기가 없어 모양만) */
export const WIDE_PHOTO_LABEL = "가로형 사진";

/** 크기·용량·형식 세 줄 */
export function photoSpecLines(sizeLabel: string): string[] {
  return [
    `권장 크기: ${sizeLabel}`,
    `최대 용량: ${PHOTO_MAX_BYTES / 1024 / 1024}MB`,
    `파일 형식: ${PHOTO_FORMATS.map((f) => FORMAT_LABEL[f]).join(", ")}`,
  ];
}

/** 형식 · 용량 · 크기 한 줄(`JPG, PNG, WebP · 10MB 이하 · 512×512px 정사각형`) — 크리에이터 프로필 수정만 점 목록 대신 한 줄(design-rules 58절, 2026-12-06) */
export function photoSpecLine(sizeLabel: string): string {
  return `${photoFormatLine()} · ${sizeLabel}`;
}

/** 형식 · 용량 한 줄(`JPG, PNG, WebP · 10MB 이하`) — 크기를 다음 줄에 따로 두는 자리(팬마크 안내, 2026-12-06 사용자 줄바꿈) */
export function photoFormatLine(): string {
  return `${PHOTO_FORMATS.map((f) => FORMAT_LABEL[f]).join(", ")} · ${PHOTO_MAX_BYTES / 1024 / 1024}MB 이하`;
}
