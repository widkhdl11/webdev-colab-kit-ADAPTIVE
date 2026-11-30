import type { MetadataRoute } from "next";
import { siteOrigin } from "@/shared/config/site-origin";

// robots.txt (2026-11-30 사용자 — 구글 서치 콘솔·네이버 서치어드바이저 등록).
// 로그인해야 보이는 화면·API·운영자 화면은 검색 로봇이 들어오지 않게 막는다. 막아도 보안 장치는 아니다 — 그 화면들은 서버가 로그인을 확인한다.
// 규칙은 앞부분이 같은 주소 전부에 걸린다. 크리에이터 개인 페이지는 맨 앞 주소(/[handle], 영문 소문자·숫자·_)라 「/me」로 막으면 /meow·/memo 같은
// 크리에이터 페이지까지 막힌다(2026-11-30 사용자 지적). 그래서 막을 화면마다 「그 주소 정확히」(끝 $)와 「그 아래」(끝 /) 두 줄로 적는다.
// $ 를 모르는 로봇은 그 줄을 글자 그대로 읽어 아무 주소에도 걸리지 않는다 — 덜 막힐 뿐 공개 화면이 막히지는 않는다(이 화면들은 어차피 로그인으로 넘긴다).
// Vercel 의 운영이 아닌 배포(미리보기)는 전부 막는다 — 같은 내용이 다른 주소로 검색에 잡히지 않게.
const PRIVATE_ROOTS = ["/api", "/admin", "/creator", "/me", "/home", "/gifts", "/password", "/_sign-gateway"] as const;
const PRIVATE_PATHS = PRIVATE_ROOTS.flatMap((root) => [`${root}$`, `${root}/`]);

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin().origin;
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv !== undefined && vercelEnv !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: `${origin}/sitemap.xml`,
  };
}
