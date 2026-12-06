import { creatorBackgroundMobileUrl } from "@/entities/creator/model/link-images";
import s from "./creator-profile.module.css";

// 배경 사진 면 — 화면(로그인 후는 본문 칸) 폭 전체, 상단 바에 붙임(시안 e판 「배경 사진이 최대한 많이 나오게, 넓게」).
// 크리에이터가 같은 사진에서 PC 구역(2.8:1)·모바일 구역(2:1)을 따로 잘라 올린다(creator-link INV-E9, 2026-12-06).
// 화면 폭 1024 아래는 모바일 구역을 2:1 칸에, 1024 이상은 PC 구역을 2.8:1 칸에 — 칸이 사진 비율을 따라가 잘리지 않는다(높이 최대 520).
// 예전에 한 장으로 올린 배경은 두 칸에 같은 사진이다. 사진이 없으면 테마 색 면, 그것도 없으면 크리에이터 카드와 같은 회색 선물 배너(2026-12-03).
// 꾸밈이라 읽지 않는다.
export const COVER_WIDE_MEDIA = "(min-width: 1024px)";

export function ProfileCover({ imageUrl }: { imageUrl: string | null }) {
  const mobileUrl = creatorBackgroundMobileUrl(imageUrl);
  return (
    <div className={s.cover} aria-hidden="true">
      {imageUrl ? (
        <picture>
          <source media={COVER_WIDE_MEDIA} srcSet={imageUrl} width={1280} height={457} />
          <img src={mobileUrl ?? undefined} alt="" width={1280} height={640} />
        </picture>
      ) : null}
    </div>
  );
}
