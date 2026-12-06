import { nameInitial } from "@/shared/lib/format/name-initial";
import { linkText } from "./creator-handle";

// 공개 화면 이미지(미리보기·공지)와 프로필 사진·배경사진·팬덤 심볼 주소 (creator-link INV-E7·E9·E10).
// 이미지 라우트는 공개 읽기 결과를 이 함수에 넘기고, 돌아온 값만 그린다 — 다른 칸은 그리는 쪽에 닿지 않는다.

/** 공개 화면이 아는 크리에이터 — 공개 이름·링크용 아이디·사진 경로·한 줄 소개만. */
export type PublicCreatorLink = { id: string; name: string; handle: string | null; photoPath: string | null; intro: string };

/** 프로필 수정 「꾸미기」에서 정한 공개 칸 — 배경사진·심볼 경로(INV-E7).
 *  링크 미리보기 이미지는 늘 프로필 사진이라 고르기 칸이 없다(INV-E10, 2026-12-06 v3) — DB 에 남은 예전 고른 값(preview_pick)은 읽지 않는다. */
export type PublicCreatorLook = { bgPath: string | null; symbolPath: string | null };

export const NO_LOOK: PublicCreatorLook = { bgPath: null, symbolPath: null };

export const PHOTO_BUCKET = "creator-photos";

// 저장소 경로 꼴 — 서버 저장 경로 하나가 만든다(INV-E9). 세 칸은 서로의 꼴을 받지 않는다.
/** 프로필 사진 {크리에이터 ID}/{판}.webp */
const PHOTO_PATH = /^([0-9a-f-]{1,36})\/([1-9][0-9]{0,8})\.webp$/;
/** 배경사진 {크리에이터 ID}/bgm-{판}.webp(PC — 짝 모바일 bgm-{판}-m.webp 가 있다) · 예전 {크리에이터 ID}/bg-{판}.webp(한 장) */
const BG_PATH = /^([0-9a-f-]{1,36})\/bgm?-([1-9][0-9]{0,8})\.webp$/;
/** 모바일 짝이 있는 배경사진의 파일 이름 끝 — 경로·주소 둘 다 이 꼴로 끝난다 */
const BG_PAIR_TAIL = /\/bgm-([1-9][0-9]{0,8})\.webp$/;
/** 팬덤 심볼 {크리에이터 ID}/sym-{판}.webp */
const SYMBOL_PATH = /^([0-9a-f-]{1,36})\/sym-([1-9][0-9]{0,8})\.webp$/;

function storageUrl(storageBase: string, path: string | null, shape: RegExp): string | null {
  if (!path || !shape.test(path)) return null;
  return `${storageBase}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

/** 공개 저장소의 프로필 사진 주소. 경로 꼴이 아니면 null. */
export function creatorPhotoUrl(storageBase: string, photoPath: string | null): string | null {
  return storageUrl(storageBase, photoPath, PHOTO_PATH);
}

/** 공개 저장소의 배경사진 주소. 경로 꼴이 아니면 null. */
export function creatorBackgroundUrl(storageBase: string, bgPath: string | null): string | null {
  return storageUrl(storageBase, bgPath, BG_PATH);
}

/** 배경사진의 모바일(2:1) 짝 경로 — 2026-12-06 부터 올린 배경(bgm-)만 짝이 있다. 예전 한 장(bg-)이나 꼴이 아니면 null (INV-E9).
 *  사진을 바꾸거나 지울 때 서버가 이 경로도 지운다. */
export function backgroundMobilePath(bgPath: string | null): string | null {
  if (!bgPath || !BG_PATH.test(bgPath)) return null;
  const m = BG_PAIR_TAIL.exec(bgPath);
  return m ? bgPath.replace(BG_PAIR_TAIL, `/bgm-${m[1]}-m.webp`) : null;
}

/** 배경사진 주소(creatorBackgroundUrl 결과)의 모바일(2:1) 짝 주소 — 크리에이터 카드·좁은 화면의 상세 배경이 쓴다.
 *  예전 한 장(bg-)은 짝이 없어 같은 주소를 돌려준다(PC·모바일에 같은 사진). */
export function creatorBackgroundMobileUrl(backgroundUrl: string | null): string | null {
  if (!backgroundUrl) return null;
  const m = BG_PAIR_TAIL.exec(backgroundUrl);
  return m ? backgroundUrl.replace(BG_PAIR_TAIL, `/bgm-${m[1]}-m.webp`) : backgroundUrl;
}

/** 공개 저장소의 팬덤 심볼 주소. 경로 꼴이 아니면 null. */
export function creatorSymbolUrl(storageBase: string, symbolPath: string | null): string | null {
  return storageUrl(storageBase, symbolPath, SYMBOL_PATH);
}

/** 경로 꼴이 맞는 배경사진 경로(아니면 null) — DB 응답을 거르는 쪽이 쓴다. */
export function backgroundPathOrNull(path: string | null): string | null {
  return path && BG_PATH.test(path) ? path : null;
}

/** 경로 꼴이 맞는 심볼 경로(아니면 null). */
export function symbolPathOrNull(path: string | null): string | null {
  return path && SYMBOL_PATH.test(path) ? path : null;
}

function versionOf(path: string | null, shape: RegExp): number {
  const m = path ? shape.exec(path) : null;
  return m ? Number(m[2]) : 0;
}

/** 사진 판 번호 — 파일 이름의 번호. 사진이 없으면 0. */
export function photoVersionOf(photoPath: string | null): number {
  return versionOf(photoPath, PHOTO_PATH);
}

/** 미리보기 이미지 판 값 — 늘 프로필 사진 판 번호(INV-E9·E10). 팬마크·배경사진은 미리보기에 없어 판 값에 들어가지 않는다. */
export function previewImageVersion(c: Pick<PublicCreatorLink, "photoPath">): string {
  return String(photoVersionOf(c.photoPath));
}

/** 미리보기 이미지 주소 — 프로필 사진의 판이 바뀌면 v 가 바뀌어 SNS 가 새로 읽는다(INV-E9). */
export function previewImagePath(c: Pick<PublicCreatorLink, "id" | "photoPath">): string {
  return `/api/og/${c.id}?v=${previewImageVersion(c)}`;
}

/**
 * 미리보기 이미지 주소로 들어온 v 가 지금 판(previewImageVersion)과 같은가. 다르거나 없으면 라우트가 지금 판 주소로 넘긴다 —
 * 같은 v 주소는 늘 같은 사진을 가리키게 되어 공유 캐시에 오래 둘 수 있다(INV-E9).
 */
export function isCurrentPreviewVersion(requested: string | null, current: string): boolean {
  return requested !== null && requested === current;
}

/** 판이 맞는 미리보기 그림의 캐시 — 같은 판 주소는 늘 같은 그림이라 공유 캐시가 오래(30일) 들고 있게 한다(INV-E9) */
export const PREVIEW_IMAGE_CACHE = "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";
/** 사진이 있는데 읽지 못해 기본 그림을 그렸을 때 — 5분 뒤 다시 그린다 */
export const PREVIEW_IMAGE_RETRY_CACHE = "public, max-age=0, s-maxage=300";

/**
 * 미리보기 그림에 붙일 캐시. 프로필 사진이 있는데 읽지 못해(시간 초과·크기 초과·저장소 오류) 기본 그림을 그렸으면 짧게 둔다 —
 * 오래 두면 그 판 주소에 사진 없는 그림이 붙어 사진을 바꾸기 전까지 나간다(2026-12-06 code-reviewer).
 * drawn — 그림에 넣은 사진(읽지 못했으면 null).
 */
export function previewImageCacheControl(input: { imageUrl: string | null }, drawn: string | null): string {
  return input.imageUrl !== null && drawn === null ? PREVIEW_IMAGE_RETRY_CACHE : PREVIEW_IMAGE_CACHE;
}

export { nameInitial };

/** 미리보기 이미지에 넘기는 값 — 공개 이름과 프로필 사진 주소뿐(INV-E10, 사진이 없으면 null — 기본 그림). 고정 문구·로고는 그리는 쪽에 있다. */
export function previewImageInput(c: PublicCreatorLink, storageBase: string): { name: string; imageUrl: string | null } {
  return { name: c.name, imageUrl: creatorPhotoUrl(storageBase, c.photoPath) };
}

/** 공지 이미지 세 크기(INV-E10) — 정사각·스토리 세로·가로. */
export const NOTICE_SIZES = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
  wide: { width: 1200, height: 675 },
} as const;

export type NoticeSize = keyof typeof NOTICE_SIZES;

/** 주소로 들어온 크기 값 — 세 값 밖이면 null. */
export function parseNoticeSize(raw: string | null): NoticeSize | null {
  return raw === "square" || raw === "story" || raw === "wide" ? raw : null;
}

/**
 * 공지 이미지 주소 — 로그인 없이 열리는 공개 화면이다(스펙 「공개 화면」). 쿼리는 size 와(내려받기면) download=1 둘뿐이고 순서도 이것이 정본이다 —
 * 라우트는 다른 꼴로 들어오면 이 주소로 넘긴다(쿼리를 바꿔 붙여 공유 캐시를 우회하지 못하게).
 */
export function noticeImagePath(creatorId: string, size: NoticeSize, opts: { download?: boolean } = {}): string {
  return `/api/notice/${creatorId}?size=${size}${opts.download ? "&download=1" : ""}`;
}

export type NoticeImageInput = {
  name: string;
  intro: string;
  photoUrl: string | null;
  backgroundUrl: string | null;
  linkText: string;
  /** 사진이 없을 때 기본 이미지에 넣을 이름 첫 글자 */
  initial: string;
};

/**
 * 공지 이미지에 넘기는 값 — 배경사진·프로필 사진·공개 이름·한 줄 소개·링크 주소(사진이 없으면 이름 첫 글자). 심볼은 넣지 않는다.
 * 링크용 아이디가 없으면 null(내려받기 없음, INV-E10).
 */
export function noticeImageInput(c: PublicCreatorLink, look: PublicCreatorLook, storageBase: string): NoticeImageInput | null {
  if (!c.handle) return null;
  return {
    name: c.name,
    intro: c.intro.trim(),
    photoUrl: creatorPhotoUrl(storageBase, c.photoPath),
    backgroundUrl: creatorBackgroundUrl(storageBase, look.bgPath),
    linkText: linkText(c.handle),
    initial: nameInitial(c.name),
  };
}
