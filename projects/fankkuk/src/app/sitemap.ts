import type { MetadataRoute } from "next";
import { readCreatorCards } from "@/entities/creator/api/creator-reads";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { createPublicReadSupabase } from "@/shared/api/supabase/detached";
import { siteOrigin } from "@/shared/config/site-origin";

// sitemap.xml (2026-11-30 사용자 — 구글 서치 콘솔·네이버 서치어드바이저 등록).
// ① 로그인 없이 열리는 고정 화면. 로그인 화면은 검색 결과로 쓸모가 없어 뺐다.
// ② 크리에이터 개인 페이지 — 크리에이터 찾기 목록과 같은 사람만(find_creators: 본인 확인을 마쳤고 「검색 노출」을 켠 크리에이터, my-account INV-A10).
//    「검색 노출」을 끈 크리에이터는 싣지 않는다. 공개 읽기(브라우저 키)로 부르므로 로그인과 상관없이 같은 목록이다.
//    목록을 읽지 못하면 고정 화면만 싣는다 — sitemap 이 오류로 비면 검색 등록 전체가 실패한다.
// 한 시간마다 새로 만든다 — 새 크리에이터·검색 노출 변경이 늦어도 한 시간 뒤 반영된다.
export const revalidate = 3600;

const PUBLIC_PATHS = [
  "/",
  "/about",
  "/fan-send", // 팬에게 보내기 공개 소개 — 사이트 안 링크 없이 검색으로만 들어온다(DECISIONS 2026-12-03)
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
  "/support/inquiry",
  "/signup",
  "/terms",
  "/privacy",
  "/refund",
] as const;

async function creatorPaths(): Promise<string[]> {
  try {
    const cards = await readCreatorCards(createPublicReadSupabase(), { signedIn: false, forSearch: true });
    return cards.map((c) => creatorPagePath(c));
  } catch (e) {
    console.error(`sitemap: 크리에이터 목록을 읽지 못해 고정 화면만 싣는다 — ${e instanceof Error ? e.message : "알 수 없는 오류"}`);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin().origin;
  const paths = [...PUBLIC_PATHS, ...(await creatorPaths())];
  return [...new Set(paths)].map((path) => ({ url: `${origin}${path === "/" ? "" : path}` }));
}
