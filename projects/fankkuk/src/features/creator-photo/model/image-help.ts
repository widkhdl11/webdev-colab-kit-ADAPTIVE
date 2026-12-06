// 크리에이터 사진 칸 안내 목록에서 자리마다 다른 문구 — 공통 줄(크기·용량·형식)은 shared/lib/image/photo-help.ts.
// 서버 전용 모듈(sharp)을 불러오지 않는다 — 화면 코드가 가져다 쓴다.

/** 크리에이터 배경 사진 권장 크기 — 한 사진에서 PC 구역(2.8:1)·모바일 구역(2:1)을 둘 다 자를 수 있는 크기(16:9 방송 배너, 2026-12-06 사용자 결정 · creator-link INV-E9) */
export const BACKGROUND_SIZE_LABEL = "1920×1080px 이상 가로형";

/** 팬마크 안내 목록의 마지막 줄(creator-link INV-E12, 2026-12-05 사용자 문구) */
// 화면에는 문장마다 한 줄씩(2026-12-06 사용자 줄바꿈) — 줄로 나눈 것이 정본, 이어 쓴 한 문단은 그 둘을 붙인 것
export const IMAGE_RIGHTS_LINES = ["직접 만들었거나 사용 권한이 있는 이미지만 올려 주세요.", "권리를 침해한 이미지는 삭제될 수 있습니다."] as const;
export const IMAGE_RIGHTS_NOTICE = IMAGE_RIGHTS_LINES.join(" ");
