// 사이트 소개 그림 — 큰 배너 칸의 고정 첫 장(docs/specs/banners.md INV-Y8, 2026-12-08 사용자 결정 ④).
// 운영자가 등록하는 배너(DB)와 별개인 코드 고정 장이라 칸이 비지 않는다. 글자는 그림 안에 있어 대체 글이 그 글을 옮긴다.
export const INTRO_BANNER = {
  id: "fankkuk-introduction",
  link: "/about",
  imageUrl: "/images/banners/launch-01-introduction-no-button.webp",
  width: 2172,
  height: 724,
  alt: "팬꾹. 팬의 마음을, 크리에이터에게. 승인된 선물을 검수 후 전달합니다.",
} as const;
