import type { Metadata } from "next";
import { DRAFT_MAX_AGE_MS } from "@/entities/session/model/session-lifetime";
import { siteOrigin } from "@/shared/config/site-origin";
import { DraftPurge } from "@/shared/lib/form-draft/use-form-draft";
import { FoldStartOpen } from "@/shared/ui/fold-start-open";
import { IntentPrefetch } from "@/shared/ui/intent-prefetch";
import { HeaderMemoryProvider } from "@/widgets/site-header/model/header-memory";
import "./globals.css";

// 검색 결과 제목·설명(2026-12-01 사용자 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
const SITE_TITLE = "팬꾹 - 주소 공개 없이 주고받는 팬 선물";
const SITE_DESCRIPTION = "좋아하는 크리에이터에게, 응원해 주는 팬에게. 서로 주소를 공개하지 않고 선물을 주고받을 수 있도록 팬꾹이 대신 받아 전해 드려요.";

// 사이트 주소는 shared/config/site-origin(robots.txt·sitemap.xml 과 같은 값). 아이콘·미리보기 이미지 태그는 src/app 의 파일 규칙이 만든다(2026-10-16 로고 교체).
export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  // 검색 결과 제목(2026-12-01 사용자): 첫 화면은 「팬꾹 - 수식어」, 하위 페이지는 「페이지 제목 | 팬꾹」. 하위 페이지 title 에 「팬꾹」을 다시 붙이지 않는다.
  title: { default: SITE_TITLE, template: "%s | 팬꾹" },
  // 설명을 따로 두지 않은 하위 페이지도 이 값을 물려받는다. og:description 도 같은 이유로 여기 두지 않고 이 값에서 채워진다.
  description: SITE_DESCRIPTION,
  // og:title 은 여기 두지 않는다 — 두면 Next 가 하위 페이지의 og:title 을 페이지 제목으로 채우지 않아 모든 페이지가 첫 화면 제목으로 공유된다.
  // 비워 두면 페이지마다 위 title 의 결과(첫 화면은 default, 하위는 template)가 그대로 og:title 이 된다.
  openGraph: { siteName: "팬꾹", type: "website" },
  // 대표 주소(canonical, 2026-12-01 사용자): 페이지마다 자기 주소. 「./」는 Next 가 요청 주소의 경로(쿼리 제외)로 풀어 위 metadataBase 에 붙인다 —
  // 그래서 ?ref= 같은 쿼리는 빠지고, 첫 화면 주소가 모든 페이지에 박히지 않는다. 크리에이터 링크 페이지는 링크용 아이디 주소로 따로 덮어쓴다(link-metadata).
  alternates: { canonical: "./" },
  // 네이버 서치어드바이저 소유 확인(2026-11-30 사용자) — <meta name="naver-site-verification"> 로 나간다
  verification: { other: { "naver-site-verification": "8a7616fd97aaf29109b648a6732ea93f26729fd7" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: <head> 의 sidebar-boot.js 가 <html> 에 다는 data-collapsed 는 서버 HTML 에 없다
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 사이드바 접힘 상태를 첫 그림 전에 단다(public/sidebar-boot.js). 비동기로 받으면 그린 뒤에 줄어드는 게 보여 일부러 동기로 부른다 */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/sidebar-boot.js" />
        {/* 제목 글꼴 티머니 둥근바람(v18) — @font-face 는 shared/ui/base.css. 첫 화면에서 글꼴이 늦게 바뀌지 않게 미리 받는다 */}
        <link rel="preload" href="/fonts/TmoneyRoundWindRegular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/TmoneyRoundWindExtraBold.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* 본문·로고 글꼴 Pretendard(v18). 압축본(.min.css)은 jsDelivr 가 그때그때 만들어 해시가 바뀔 수 있어, 고정된 원본 파일에 무결성 해시를 건다 */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.css"
          integrity="sha384-5BlC3z5PiUASCwi5iNqbsXbtE1SBi8nn1Upz4JWJg2upbZKNNDXLRPKEcn79qArn"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          본문 바로가기
        </a>
        {/* 페이지를 옮기는 동안 로딩 화면이 마지막 상단 바를 그대로 보여 주도록 그 값을 기억한다(widgets/site-header) */}
        <HeaderMemoryProvider>{children}</HeaderMemoryProvider>
        {/* 링크에 마우스를 올리면 그 페이지를 통째로 미리 받는다(shared/ui/intent-prefetch) */}
        <IntentPrefetch />
        {/* 처음부터 펼쳐 둔 접기는 열 때 움직이지 않고, 사람이 한 번 접거나 펼친 뒤부터 등장 효과를 받는다(shared/ui/fold-start-open) */}
        <FoldStartOpen />
        {/* session-login INV-L20: 어느 화면을 열든 만료된 폼 임시 저장을 지운다(로그인한 사람이 누구인지는 여기서 모른다 — 다른 계정 것은 상단 바·운영자 틀이 지운다) */}
        <DraftPurge userId={null} maxAgeMs={DRAFT_MAX_AGE_MS} />
      </body>
    </html>
  );
}
