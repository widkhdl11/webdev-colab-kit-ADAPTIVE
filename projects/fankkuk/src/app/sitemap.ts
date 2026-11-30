import type { MetadataRoute } from "next";
import { siteOrigin } from "@/shared/config/site-origin";

// sitemap.xml (2026-11-30 사용자 — 구글 서치 콘솔·네이버 서치어드바이저 등록).
// 로그인 없이 열리는 고정 화면만 싣는다. 크리에이터 개인 페이지(/[handle])는 싣지 않았다 — 크리에이터마다 「검색 노출」 선택(searchable)이 있어
// 실을지·어느 크리에이터를 실을지는 따로 정한다(BACKLOG). 로그인 화면은 검색 결과로 쓸모가 없어 뺐다.
const PUBLIC_PATHS = [
  "/",
  "/about",
  "/creators",
  "/guide/fan",
  "/guide/creator",
  "/pricing",
  "/faq",
  "/notices",
  "/inspection",
  "/dispute",
  "/report",
  "/security",
  "/support",
  "/signup",
  "/terms",
  "/privacy",
  "/refund",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin().origin;
  return PUBLIC_PATHS.map((path) => ({ url: `${origin}${path === "/" ? "" : path}` }));
}
