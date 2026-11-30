import type { MetadataRoute } from "next";
import { siteOrigin } from "@/shared/config/site-origin";

// robots.txt (2026-11-30 사용자 — 구글 서치 콘솔·네이버 서치어드바이저 등록).
// 로그인해야 보이는 화면·API·운영자 화면은 검색 로봇이 들어오지 않게 막는다. 막아도 보안 장치는 아니다 — 그 화면들은 서버가 로그인을 확인한다.
// 「/creator/」는 끝에 / 를 붙인다 — 「/creator」로 막으면 앞부분이 같은 공개 화면 「/creators」(크리에이터 찾기)까지 막힌다.
// Vercel 의 운영이 아닌 배포(미리보기)는 전부 막는다 — 같은 내용이 다른 주소로 검색에 잡히지 않게.
const PRIVATE_PATHS = ["/api/", "/admin", "/creator/", "/me", "/home", "/gifts", "/password", "/_sign-gateway"] as const;

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin().origin;
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv !== undefined && vercelEnv !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
