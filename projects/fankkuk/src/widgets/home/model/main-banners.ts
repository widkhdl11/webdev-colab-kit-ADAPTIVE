import { INTRO_BANNER } from "@/entities/banner/model/intro-banner";

// 메인(`/`) 배너 넘김 칸과 옆에 떠 있는 세로 배너의 장 목록(명세 docs/ux/pages/home.md 요소 3·9, 지시문 home-main-apply-20261207 5-a·11).
// 코드 안 고정 목록이다 — 운영자가 등록하는 배너(banners 스펙)와 섞지 않는다.
// 1번 장은 지금 소개 그림(명세 결정 ④). 나머지는 **임시** 그림이다 — 시안 home-main-carousel-20261206 의 banners/ 를 옮겼고,
// 진짜 그림은 사용자가 나중에 준다(2026-12-07 결정 카드 d1). 그림이 오면 이 목록만 바꾼다.
// 있지도 않은 크리에이터의 「광고」 예시 장(sample)은 개발 서버에서만 보인다 — 운영 빌드에서는 빠진다(d1 ③).
// 그래서 운영에서는 옆 세로 배너가 0장이 되고, 명세 상태 `float-hidden` 대로 그리지 않는다.

export type MainBannerSlide = {
  id: string;
  src: string;
  width: number;
  height: number;
  /** 그림 속 글자를 그대로 옮긴 대체 글(시안 export HTML 의 alt) */
  alt: string;
  /** 없으면 누를 수 없는 장 — 표본 광고의 링크는 있지도 않은 주소라 넣지 않는다 */
  href?: string;
  /** 있지도 않은 크리에이터의 광고 예시 — 개발 서버에서만 */
  sample?: boolean;
};

type EnvLike = { NODE_ENV?: string };

const MAIN_SLIDES: readonly MainBannerSlide[] = [
  {
    id: INTRO_BANNER.id,
    src: INTRO_BANNER.imageUrl ?? "/images/banners/launch-01-introduction-no-button.png",
    width: 2172,
    height: 724,
    alt: "팬꾹. 팬의 마음을, 크리에이터에게. 승인된 선물을 검수 후 전달합니다.",
    href: INTRO_BANNER.link,
  },
  // 임시 그림 — 1760×587(3:1, 1번 장과 같은 비율)
  {
    id: "temp-private-address",
    src: "/images/banners/main/main-01-private-address.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 주소는 비공개로, 마음은 가까이. 서로 주소를 공개하지 않고 선물을 주고받아요. 팬꾹 알아보기",
    href: "/about",
  },
  {
    id: "temp-creator-link",
    src: "/images/banners/main/main-02-creator-link.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 팬 선물 받을 곳, 링크 하나로 알려요. 채널에 내 팬꾹 링크를 걸어 주세요. 크리에이터로 시작하기",
    // 시안은 /signup/creator 지만 그 주소는 로그인 전이면 로그인 화면으로 보낸다 — 가입 유형을 고르는 /signup 으로
    href: "/signup",
  },
  {
    id: "temp-fan-gift",
    src: "/images/banners/main/main-03-fan-gift.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 좋아하는 크리에이터에게, 선물로 전하는 응원. 받는 분의 주소를 몰라도 팬꾹으로 보낼 수 있어요. 크리에이터 찾기",
    href: "/creators",
  },
  {
    id: "temp-gift-approval",
    src: "/images/banners/main/main-04-gift-approval.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 어떤 선물인지 보고, 받을지 결정하세요. 카카오톡 인증으로 승인한 선물만 전달해요. 선물 받는 방법",
    href: "/guide/creator",
  },
  {
    id: "temp-gifts-for-fans",
    src: "/images/banners/main/main-05-gifts-for-fans.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 고마운 팬들에게도, 선물로 마음을 전해요. 한 번에 보내 주시면 팬꾹이 나눠 보내 드려요. 팬에게 보내기 알아보기",
    href: "/fan-send",
  },
  {
    id: "temp-photo-gift",
    src: "/images/banners/main/main-06-photo-gift.webp",
    width: 1760,
    height: 587,
    alt: "팬꾹. 정성껏 고른 선물, 팬꾹이 전해 드려요. 좋아하는 크리에이터에게 보내는 따뜻한 마음. 선물 보내는 방법",
    href: "/guide/fan",
  },
  {
    id: "sample-haru-ad",
    src: "/images/banners/main/main-07-haru-creator-ad.webp",
    width: 1760,
    height: 587,
    alt: "광고. 하루의 데뷔 1주년, 함께 축하해 주세요. 고마운 마음을 담아, 기념 방송에서 만나요. 하루 채널 보러 가기",
    sample: true,
  },
];

// 옆 세로 배너 — 받은 그림 916×1717 을 458 폭으로 줄인 것. 넷 다 광고 예시라 운영에서는 0장
const SIDE_SLIDES: readonly MainBannerSlide[] = [
  { id: "sample-raon", src: "/images/banners/side/side-01-raon.webp", width: 458, height: 859, alt: "광고. 라온, 오늘부터 같이 놀아요. 첫 방송. 라온 만나러 가기", sample: true },
  { id: "sample-momo", src: "/images/banners/side/side-02-momo.webp", width: 458, height: 859, alt: "광고. 오늘은 모모 생일! 함께 축하해요. 생일 방송 보러 가기", sample: true },
  { id: "sample-iseo", src: "/images/banners/side/side-03-iseo.webp", width: 458, height: 859, alt: "광고. 잠들기 전, 한 곡 어때요? 이서 노래 방송. 노래 들으러 가기", sample: true },
  { id: "sample-duri", src: "/images/banners/side/side-04-duri.webp", width: 458, height: 859, alt: "광고. 두리, 오늘도 같이 한 판! 게임 방송 보러 가기", sample: true },
];

/** 운영 빌드(NODE_ENV=production — Vercel 미리보기·`next start` 포함)에서는 표본 장을 뺀다 */
const visible = (slides: readonly MainBannerSlide[], env: EnvLike) => slides.filter((s) => env.NODE_ENV !== "production" || !s.sample);

export function mainBannerSlides(env: EnvLike): MainBannerSlide[] {
  return visible(MAIN_SLIDES, env);
}

export function sideBannerSlides(env: EnvLike): MainBannerSlide[] {
  return visible(SIDE_SLIDES, env);
}
