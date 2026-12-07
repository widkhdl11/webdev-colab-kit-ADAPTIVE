import { redirect } from "next/navigation";
import { readCreatorCards, readCreatorSearchLooks } from "@/entities/creator/api/creator-reads";
import { toCardLooks } from "@/entities/creator/model/card-look";
import { newestFirst } from "@/entities/creator/model/newest-creators";
import { readNotices } from "@/entities/notice/api/notice-reads";
import { readPublicPrices } from "@/entities/payment/api/read-tier-prices";
import { readPublicStorageBase } from "@/shared/api/supabase/detached";
import { OFFICIAL_ACCOUNTS, SITE_INFO } from "@/shared/config/site-info";
import { siteOrigin } from "@/shared/config/site-origin";
import { mainBannerSlides, sideBannerSlides } from "@/widgets/home/model/main-banners";
import { SCROLL_ROW_MAX } from "@/widgets/home/ui/front-slots";
import { LandingPage } from "@/widgets/home/ui/landing-page";
import { MainBannerCarousel } from "@/widgets/home/ui/main-banner-carousel";
import { SideFloatBanner } from "@/widgets/home/ui/side-float-banner";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, signedInHome } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";

export const dynamic = "force-dynamic";

// 검색 엔진에 사이트 이름을 알려 주는 구조화 데이터(2026-12-01 사용자, schema.org WebSite). 고정 값뿐이라 사용자 입력이 들어가지 않는다.
// 2026-12-03 사용자: 구글이 검색어 「팬꾹」을 「팬쿸」으로 고쳐 보여서 영문 이름(alternateName)과 운영 주체(Organization)를 같이 담는다.
// WebSite 는 첫 화면에만 둔다. 로고는 헤더 로고와 같은 그림(shared/ui/logo — 400×400), 이메일은 사이트 하단이 보여 주는 고객센터 주소(SITE_INFO).
// 자식 글자로 넣는다(innerHTML 을 쓰지 않는다 — 보안 게이트 NO_INNERHTML). React 19 는 script 안 글자를 따옴표 그대로 내보내 JSON 이 유지된다.
// 그래도 Next 안내대로 「<」를 유니코드 이스케이프(백슬래시 u003c)로 바꿔, 나중에 값이 바뀌어도 </script> 로 태그가 끊기지 않게 한다.
const SITE_URL = siteOrigin().origin;
const HOME_JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "팬꾹", alternateName: ["fankkuk", "Fankkuk"], url: SITE_URL },
    {
      "@type": "Organization",
      name: "팬꾹",
      alternateName: "fankkuk",
      url: SITE_URL,
      logo: `${SITE_URL}/images/logo-mark.png`,
      email: SITE_INFO.supportEmail,
      sameAs: OFFICIAL_ACCOUNTS,
    },
  ],
}).replace(/</g, "\\u003c");

// 소개 첫 화면(design-rules 16절). 로그인된 상태면 바로 메인으로(PRODUCT ③). 손님 헤더로 남겨 두면 로그인이 풀린 것처럼 보인다.
// 바로가기 아래는 배너 넘김 칸(home.md 요소 3) — 1번 장은 사용자 선택 소개 그림, 나머지는 임시 그림(widgets/home/model/main-banners).
// 옆에 떠 있는 세로 배너(요소 9)는 화면에 고정되므로 main 밖에 둔다. 광고 예시 그림은 개발 서버에서만 — 운영 빌드는 옆 배너 0장이라 그리지 않는다.
// 운영자 광고 배너는 다른 화면에서 기존대로 읽는다.
// 「신규 크리에이터」는 크리에이터 찾기와 같은 목록(본인 확인됨 + 찾기 노출 켜짐 — my-account INV-A10)을 최근 순으로 최대 열둘까지 넘겨 본다. 공지는 최신 셋.
export default async function Page() {
  const { supabase, viewer } = await loadSession();
  const home = signedInHome(viewer);
  if (home) redirect(home);
  const storageBase = readPublicStorageBase();
  const [prices, creators, looks, noticeRows] = await Promise.all([
    readPublicPrices(supabase),
    readCreatorCards(supabase, { signedIn: false, forSearch: true }),
    readCreatorSearchLooks(supabase),
    readNotices(supabase),
  ]);
  const newest = newestFirst(creators, SCROLL_ROW_MAX);
  const notices = noticeRows
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
    .map(({ id, title, date }) => ({ id, title, date }));
  return (
    <>
      <script type="application/ld+json">{HOME_JSON_LD}</script>
      <SiteHeader role="guest" current="/" />
      <LandingPage
        prices={prices}
        newest={newest}
        looks={toCardLooks(newest, looks, storageBase)}
        notices={notices}
        banner={<MainBannerCarousel slides={mainBannerSlides(process.env)} />}
      />
      <SideFloatBanner slides={sideBannerSlides(process.env)} />
      <SiteFooter />
    </>
  );
}
