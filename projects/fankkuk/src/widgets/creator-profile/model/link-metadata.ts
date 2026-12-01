import type { Metadata } from "next";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { previewImagePath, type PublicCreatorLink, type PublicCreatorLook } from "@/entities/creator/model/link-images";
import { PROMISE } from "@/shared/config/site-copy";

// 선물 링크 페이지의 미리보기 정보(creator-link INV-E9·E10, 추가분 F-2). X·카카오톡이 링크를 붙일 때 읽는다.
// 미리보기 이미지 주소에는 고른 사진(프로필 사진·팬덤 심볼)의 판(v)이 붙어 사진을 바꾸면 새 주소가 된다. 설명 문구는 정해진 문구뿐이다.

// 주소의 앞부분은 루트 레이아웃의 metadataBase(사이트 주소 설정 — shared/config/site-origin)를 물려받는다(2026-12-01 사용자).
// 요청이 들어온 주소(Host)를 쓰지 않는다 — *.vercel.app 같은 다른 주소로 열어도 대표 주소·공유 주소는 항상 https://fankkuk.com/{아이디}.
export function creatorLinkMetadata(c: PublicCreatorLink, look: PublicCreatorLook): Metadata {
  // 루트 title·og 템플릿(「%s | 팬꾹」)을 받지 않게 absolute 로 둔다 — 이 제목은 이미 「팬꾹」으로 끝난다
  const title = `${c.name}님에게 선물 보내기 · 팬꾹`;
  const fixedTitle = { absolute: title };
  const description = `크리에이터가 승인한 선물을 팬꾹에서 검수 후 배송합니다. ${PROMISE.addressFan}`;
  const image = { url: previewImagePath(c, look), width: 1200, height: 630, alt: `${c.name}님의 미리보기 이미지` };
  return {
    title: fixedTitle,
    description,
    alternates: { canonical: creatorPagePath(c) },
    openGraph: { type: "profile", title: fixedTitle, description, url: creatorPagePath(c), siteName: "팬꾹", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}
