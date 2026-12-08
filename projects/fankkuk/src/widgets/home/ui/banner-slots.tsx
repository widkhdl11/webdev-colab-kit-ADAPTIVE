import type { ReactNode } from "react";
import type { BannerView } from "@/entities/banner/model/banner";
import { mainSlidesOf, sideSlidesOf } from "../model/main-banners";
import { MainBannerCarousel } from "./main-banner-carousel";
import { SideFloatBanner } from "./side-float-banner";

// 라우트(서버)가 부르는 배너 칸 (docs/specs/banners.md INV-Y8·Y11). 넘김 부품은 브라우저 부품이라 그 파일의 함수를 서버에서 부를 수 없어 따로 둔다.
// banners: 그 자리의 공개 읽기 결과(readPublicBannersOrNull(…, "main" | "side")). null(못 읽음)이어도 페이지는 뜬다.
// key: 브라우저 화면 부품(크리에이터 찾기)의 자식으로 넘어가면 React 가 key 를 요구한다.

/** 큰 배너 칸 — 소개 그림이 늘 첫 장이라 비지 않는다. fit: 메인은 "wide", 로그인 후 화면·크리에이터 찾기는 "column"(본문 기둥 폭) */
export function mainBannerSlot(banners: readonly BannerView[] | null, fit: "wide" | "column" = "column"): ReactNode {
  return <MainBannerCarousel key="banner" slides={mainSlidesOf(banners)} fit={fit} />;
}

/** 옆 세로 배너(메인에만) — 0장이면 칸이 없다 */
export function sideBannerSlot(banners: readonly BannerView[] | null): ReactNode {
  const slides = sideSlidesOf(banners);
  return slides.length > 0 ? <SideFloatBanner slides={slides} /> : null;
}
