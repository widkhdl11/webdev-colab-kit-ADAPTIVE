import { describe, expect, it } from "vitest";
import {
  backgroundMobilePath,
  creatorBackgroundMobileUrl,
  creatorBackgroundUrl,
  creatorPhotoUrl,
  creatorSymbolUrl,
  isCurrentPreviewVersion,
  nameInitial,
  NO_LOOK,
  NOTICE_SIZES,
  noticeImageInput,
  noticeImagePath,
  parseNoticeSize,
  PREVIEW_IMAGE_CACHE,
  PREVIEW_IMAGE_RETRY_CACHE,
  previewImageCacheControl,
  previewImageInput,
  previewImagePath,
  previewImageVersion,
  type PublicCreatorLink,
  type PublicCreatorLook,
} from "./link-images";

// 미리보기 이미지·공지 이미지에 넘기는 값 (creator-link INV-E7·E9·E10). 이미지 라우트는 이 함수의 결과만 그린다.

const BASE = "http://127.0.0.1:55321";
const ID = "00000000-0000-4000-b000-000000000001";
const withPhoto: PublicCreatorLink = { id: ID, name: "하루", handle: "haru", photoPath: `${ID}/3.webp`, intro: "느긋한 방송" };
const plain: PublicCreatorLink = { id: ID, name: "하루", handle: null, photoPath: null, intro: "" };
const withSymbol: PublicCreatorLook = { bgPath: `${ID}/bg-2.webp`, symbolPath: `${ID}/sym-4.webp` };
/** 2026-12-06 전에 팬마크를 미리보기로 골라 둔 크리에이터 — DB 에 남은 고른 값이 읽기 결과에 섞여 와도 쓰지 않는다(INV-E10 S10b) */
const pickedSymbol = { ...withSymbol, previewPick: "symbol" } as PublicCreatorLook;
const PUB = `${BASE}/storage/v1/object/public/creator-photos`;

describe("INV-E10: 미리보기 이미지에 들어가는 칸 — 늘 프로필 사진", () => {
  it("INV-E10 S10: 이름·프로필 사진 주소뿐(사진이 없으면 null — 기본 그림)", () => {
    expect(previewImageInput(withPhoto, BASE)).toEqual({ name: "하루", imageUrl: `${PUB}/${ID}/3.webp` });
    expect(previewImageInput(plain, BASE)).toEqual({ name: "하루", imageUrl: null });
  });

  it("INV-E10 S10b (실패경로): 팬마크가 있고 예전에 팬마크를 골라 둔 크리에이터도 프로필 사진으로 그린다", () => {
    expect(previewImageInput({ ...withPhoto, ...pickedSymbol } as PublicCreatorLink, BASE)).toEqual({ name: "하루", imageUrl: `${PUB}/${ID}/3.webp` });
    expect(JSON.stringify(previewImageInput({ ...withPhoto, ...pickedSymbol } as PublicCreatorLink, BASE))).not.toContain("sym-4");
  });
});

describe("INV-E10: 공지 이미지에 들어가는 칸", () => {
  it("INV-E10 S10: 배경사진·프로필 사진·공개 이름·한 줄 소개·링크 주소·이름 첫 글자뿐", () => {
    expect(noticeImageInput(withPhoto, withSymbol, BASE)).toEqual({
      name: "하루",
      intro: "느긋한 방송",
      photoUrl: `${PUB}/${ID}/3.webp`,
      backgroundUrl: `${PUB}/${ID}/bg-2.webp`,
      linkText: "fankkuk.com/haru",
      initial: "하",
    });
  });

  it("INV-E10 S10 (실패경로): 링크용 아이디가 없으면 공지 이미지를 만들지 않는다", () => {
    expect(noticeImageInput(plain, withSymbol, BASE)).toBeNull();
  });

  it("INV-E7: 넘긴 값에 다른 칸이 섞여 와도 이미지 입력에는 들어가지 않는다 — 심볼은 공지 이미지에 넣지 않는다", () => {
    const extra = { ...withPhoto, loginId: "haru_login", orderNo: "FC-ABC123", address: "와우산로 1" } as PublicCreatorLink;
    const lookExtra = { ...withSymbol, symbolRightsAt: "2026-10-14T00:00:00Z" } as PublicCreatorLook;
    const out = JSON.stringify([previewImageInput(extra, BASE), noticeImageInput(extra, lookExtra, BASE)]);
    expect(out).not.toMatch(/haru_login|FC-ABC123|와우산로|symbolRightsAt|2026-10-14/);
    expect(Object.keys(noticeImageInput(extra, lookExtra, BASE)!).sort()).toEqual(["backgroundUrl", "initial", "intro", "linkText", "name", "photoUrl"]);
    expect(Object.keys(previewImageInput(extra, BASE)).sort()).toEqual(["imageUrl", "name"]);
  });

  it("INV-E10: 공지 이미지 세 크기 — 정사각 1080×1080·스토리 세로 1080×1920·가로 1200×675, 다른 값은 받지 않는다", () => {
    expect(NOTICE_SIZES).toEqual({ square: { width: 1080, height: 1080 }, story: { width: 1080, height: 1920 }, wide: { width: 1200, height: 675 } });
    expect(["square", "story", "wide"].map(parseNoticeSize)).toEqual(["square", "story", "wide"]);
    for (const bad of [null, "", "SQUARE", "big", "square "]) expect([bad, parseNoticeSize(bad)]).toEqual([bad, null]);
    expect(noticeImagePath(ID, "story")).toBe(`/api/notice/${ID}?size=story`);
    expect(noticeImagePath(ID, "wide", { download: true })).toBe(`/api/notice/${ID}?size=wide&download=1`);
    expect(noticeImagePath(ID, "wide", { download: false })).toBe(`/api/notice/${ID}?size=wide`);
  });
});

describe("INV-E9: 사진 판이 바뀌면 미리보기 주소가 바뀐다", () => {
  it("INV-E9 S9c: 프로필 사진을 고르면 판 값은 사진 파일 이름의 판 번호 — 사진이 없으면 0", () => {
    expect(previewImagePath(withPhoto)).toBe(`/api/og/${ID}?v=3`);
    expect(previewImagePath({ ...withPhoto, photoPath: `${ID}/4.webp` })).toBe(`/api/og/${ID}?v=4`);
    expect(previewImagePath(plain)).toBe(`/api/og/${ID}?v=0`);
  });

  it("INV-E9·INV-E10 S10b: 판 값은 늘 프로필 사진 판 — 팬마크·고른 값·배경사진이 바뀌어도 주소는 그대로", () => {
    expect(previewImagePath({ ...withPhoto, ...pickedSymbol } as PublicCreatorLink)).toBe(`/api/og/${ID}?v=3`);
    expect(previewImageVersion({ ...withPhoto, ...pickedSymbol, symbolPath: `${ID}/sym-5.webp` } as PublicCreatorLink)).toBe("3");
  });

  it("INV-E9 (실패경로): 저장소 경로 꼴이 아니면 사진 주소를 만들지 않는다 — 세 칸은 서로의 꼴을 받지 않는다", () => {
    expect(creatorPhotoUrl(BASE, "../secret.webp")).toBeNull();
    expect(creatorPhotoUrl(BASE, `${ID}/3.png`)).toBeNull();
    expect(creatorPhotoUrl(BASE, null)).toBeNull();
    expect(creatorPhotoUrl(BASE, `${ID}/bg-2.webp`)).toBeNull();
    expect(creatorBackgroundUrl(BASE, `${ID}/bg-2.webp`)).toBe(`${PUB}/${ID}/bg-2.webp`);
    expect(creatorBackgroundUrl(BASE, `${ID}/2.webp`)).toBeNull();
    expect(creatorBackgroundUrl(BASE, `${ID}/bg-../x.webp`)).toBeNull();
    expect(creatorSymbolUrl(BASE, `${ID}/sym-4.webp`)).toBe(`${PUB}/${ID}/sym-4.webp`);
    expect(creatorSymbolUrl(BASE, `${ID}/bg-4.webp`)).toBeNull();
  });
});

describe("INV-E9: 배경사진 PC · 모바일 짝 — 2026-12-06 부터 bgm-{판}.webp(PC) + bgm-{판}-m.webp(모바일)", () => {
  it("INV-E9: 짝이 있는 배경은 모바일 주소·경로가 -m 파일이다", () => {
    const url = creatorBackgroundUrl(BASE, `${ID}/bgm-7.webp`);
    expect(url).toBe(`${PUB}/${ID}/bgm-7.webp`);
    expect(creatorBackgroundMobileUrl(url)).toBe(`${PUB}/${ID}/bgm-7-m.webp`);
    expect(backgroundMobilePath(`${ID}/bgm-7.webp`)).toBe(`${ID}/bgm-7-m.webp`);
  });
  it("INV-E9 (실패경로): 예전 한 장(bg-)은 짝이 없다 — 모바일 주소는 같은 사진, 지울 짝 경로는 없다", () => {
    const url = creatorBackgroundUrl(BASE, `${ID}/bg-2.webp`);
    expect(creatorBackgroundMobileUrl(url)).toBe(url);
    expect(backgroundMobilePath(`${ID}/bg-2.webp`)).toBeNull();
    expect(creatorBackgroundMobileUrl(null)).toBeNull();
  });
  it("INV-E9 (실패경로): 꼴이 아닌 경로는 받지 않는다 — 모바일 파일 경로를 배경 경로로 저장할 수 없다", () => {
    expect(creatorBackgroundUrl(BASE, `${ID}/bgm-7-m.webp`)).toBeNull();
    expect(backgroundMobilePath(`${ID}/bgm-7-m.webp`)).toBeNull();
    expect(backgroundMobilePath(`../bgm-7.webp`)).toBeNull();
  });
});

describe("INV-E9: 미리보기 이미지의 캐시 — 그린 그림이 그 판의 그림일 때만 오래 둔다", () => {
  const long = (h: string) => Number(/s-maxage=(\d+)/.exec(h)?.[1] ?? 0);
  it("INV-E9: 사진이 없어 기본 그림을 그렸거나, 사진을 읽어 그렸으면 오래 둔다(판 주소마다 그림이 같다)", () => {
    expect(previewImageCacheControl(previewImageInput(plain, BASE), null)).toBe(PREVIEW_IMAGE_CACHE);
    expect(previewImageCacheControl(previewImageInput(withPhoto, BASE), "data:image/png;base64,AA")).toBe(PREVIEW_IMAGE_CACHE);
  });

  it("INV-E9 (실패경로): 사진이 있는데 읽지 못해 기본 그림을 그렸으면 짧게 둔다 — 그 판 주소에 기본 그림이 오래 붙지 않게", () => {
    expect(previewImageCacheControl(previewImageInput(withPhoto, BASE), null)).toBe(PREVIEW_IMAGE_RETRY_CACHE);
    expect(long(PREVIEW_IMAGE_RETRY_CACHE)).toBeLessThan(long(PREVIEW_IMAGE_CACHE));
    expect(PREVIEW_IMAGE_RETRY_CACHE).not.toMatch(/stale-while-revalidate/); // 기본 그림을 낡은 채로 더 내보내지 않는다
  });
});

describe("INV-E9: 미리보기 이미지 주소의 판", () => {
  it("INV-E9: 주소의 v 가 지금 판과 같을 때만 지금 판이다", () => {
    expect(isCurrentPreviewVersion("3", previewImageVersion(withPhoto))).toBe(true);
    expect(isCurrentPreviewVersion("0", previewImageVersion(plain))).toBe(true);
  });

  it("INV-E9 (실패경로): 다른 판·없음·숫자가 아닌 값·앞에 0 이 붙은 값은 지금 판이 아니다", () => {
    const now = previewImageVersion(withPhoto);
    for (const v of ["2", null, "", "abc", "03", "3.0", " 3", "s3"]) expect([v, isCurrentPreviewVersion(v, now)]).toEqual([v, false]);
    // 예전 팬마크 판 주소(s4)는 지금 판이 아니다 — 지금 사진 판 주소로 넘긴다(S10b)
    expect(isCurrentPreviewVersion("s4", previewImageVersion({ ...withPhoto, ...pickedSymbol } as PublicCreatorLink))).toBe(false);
  });
});

describe("INV-E10: 사진이 없을 때 기본 이미지의 글자", () => {
  it("INV-E10 S10: 이름 첫 글자", () => {
    expect(noticeImageInput({ ...plain, name: "하루시험", handle: "haru" }, NO_LOOK, "http://photo.test")).toMatchObject({ photoUrl: null, backgroundUrl: null, initial: "하" });
    expect(nameInitial("  Momo")).toBe("M");
    expect(nameInitial("")).toBe("");
  });
});
