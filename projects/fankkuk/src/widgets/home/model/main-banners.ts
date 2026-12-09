import { BANNER_FRAME, type BannerView } from "@/entities/banner/model/banner";
import { INTRO_BANNER } from "@/entities/banner/model/intro-banner";

// 큰 배너 넘김 칸과 옆에 떠 있는 세로 배너의 장 목록(docs/specs/banners.md INV-Y6·Y7·Y8·Y11, 명세 docs/ux/pages/home.md 요소 3·9).
// 2026-12-08 사용자 「관리자에서 바꿀 수 있게 해 줘」 — 장은 운영자가 관리자 「광고 배너」 화면에서 올린 그림(DB)이다.
// 큰 배너 칸은 코드에 고정된 소개 그림이 늘 첫 장이라 비지 않는다(INV-Y8). 옆 세로 배너는 0장이면 칸을 그리지 않는다.
// INV-Y6: 대체 글은 운영자가 적은 「그림 속 글자」 그대로다(순번 이름을 붙이지 않는다). 소개 그림은 코드에 적힌 대체 글 그대로.

export type MainBannerSlide = {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  /** 누르면 가는 곳 — 그리는 부품이 팬꾹 안(같은 탭)·https 바깥(새 탭)으로 다시 가른다(INV-Y3). 없거나 규칙 밖이면 누를 수 없는 그림 */
  href?: string;
  /** INV-Y7: 「크리에이터 광고」 — 그림 왼쪽 위 「광고」 꼬리표 */
  isAd?: boolean;
};

const INTRO_SLIDE: MainBannerSlide = {
  id: INTRO_BANNER.id,
  src: INTRO_BANNER.imageUrl,
  width: INTRO_BANNER.width,
  height: INTRO_BANNER.height,
  alt: INTRO_BANNER.alt,
  href: INTRO_BANNER.link,
};

/** 큰 배너 칸 — 소개 그림 + 운영자 배너(공개 읽기 순서 그대로). 못 읽었으면(null) 소개 그림 한 장 */
export function mainSlidesOf(banners: readonly BannerView[] | null): MainBannerSlide[] {
  const rows = banners ?? [];
  const { width, height } = BANNER_FRAME.main;
  return [INTRO_SLIDE, ...rows.map((b) => ({ id: b.id, src: b.imageUrl, width, height, alt: b.altText, href: b.link ?? undefined, isAd: b.isAd }))];
}

/** 옆 세로 배너 — 운영자 배너만(고정 장 없음). 0장이면 빈 목록 — 그리는 쪽이 칸을 두지 않는다 */
export function sideSlidesOf(banners: readonly BannerView[] | null): MainBannerSlide[] {
  const rows = banners ?? [];
  const { width, height } = BANNER_FRAME.side;
  return rows.map((b) => ({ id: b.id, src: b.imageUrl, width, height, alt: b.altText, href: b.link ?? undefined, isAd: b.isAd }));
}

/**
 * 메인(`/`) 라우트가 아직 부르는 옛 이름 — 그 라우트를 DB 배너로 잇기 전까지 남긴다(다른 작업이 그 파일을 고치는 중이라 이번에 손대지 않았다).
 * 인자(옛 환경 값)는 보지 않는다. 큰 배너는 소개 그림 한 장, 옆 세로 배너는 0장.
 */
export function mainBannerSlides(_legacyEnv?: unknown): MainBannerSlide[] {
  return mainSlidesOf(null);
}

/** 위와 같은 옛 이름 — 옆 세로 배너 0장 */
export function sideBannerSlides(_legacyEnv?: unknown): MainBannerSlide[] {
  return sideSlidesOf(null);
}
