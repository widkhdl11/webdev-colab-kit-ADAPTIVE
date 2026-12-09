import { z } from "zod";
import { BANNER_SLOTS, bannerAltOk, bannerLinkKind, isBannerDate, type BannerSlot } from "./banner-rules";

export {
  BANNER_ALT_MAX,
  BANNER_FRAME,
  BANNER_RATIO_TOLERANCE,
  BANNER_SLOTS,
  bannerAltOk,
  bannerLinkKind,
  bannerRatioOk,
  isBannerDate,
  isBannerSlot,
  type BannerLinkKind,
  type BannerSlot,
} from "./banner-rules";

// 광고 배너 (docs/specs/banners.md). 공개 읽기(list_banners)·운영자 목록(admin_banners)의 줄을 경계에서 검사해 화면 값으로 바꾼다.
// 줄 하나라도 꼴이 다르면(규칙 밖 링크·서버가 정하지 않은 그림 경로 포함) 목록 전체를 null 로 본다 — 부르는 쪽이 칸을 그리지 않는다.
// 배너 글은 「그림 속 글자」 한 칸뿐이다(INV-Y6) — 화면은 그림의 대체 글(alt 속성)로만 쓰고 글자로 그리지 않는다.

/** 배너 그림 공개 저장소(INV-Y4·Y5) */
export const BANNER_BUCKET = "banner-images";

/** 서버가 정한 그림 이름 — b- + 짐작할 수 없는 32자 + .webp (DB banner_image_path_ok 와 같은 꼴) */
export const BANNER_IMAGE_PATH = /^b-[0-9a-f]{32}\.webp$/;

/** INV-Y2: 상태는 DB 가 계산해 준다(저장하지 않는다). live 보이는 중 · scheduled 예정 · ended 끝남 */
export type BannerState = "live" | "scheduled" | "ended";

export const BANNER_STATE_LABEL: Record<BannerState, string> = { live: "보이는 중", scheduled: "예정", ended: "끝남" };

/** INV-Y11: 운영자 화면의 자리 이름 */
export const BANNER_SLOT_LABEL: Record<BannerSlot, string> = { main: "큰 배너", side: "옆 세로 배너" };

/** INV-Y6: altText = 그림 속 글자(그림 안 글을 옮긴 것) — 화면에 글자로 보이지 않고 그림의 대체 글로만 쓴다 */
/** link null = 링크 없음(INV-Y3 2026-12-09 — 누르면 가는 곳은 선택 칸, 그림만 보이고 누를 수 없다) */
export type PublicBanner = { id: string; altText: string; link: string | null; isAd: boolean; imagePath: string };

export type AdminBanner = PublicBanner & { slot: BannerSlot; sortOrder: number; startsOn: string; endsOn: string | null; state: BannerState };

/** 화면이 그리는 운영자 배너 한 장 — 그림 주소·그림 속 글자(대체 글, INV-Y6)·누르면 가는 곳·「광고」 표시(INV-Y7) */
export type BannerView = { id: string; altText: string; link: string | null; isAd: boolean; imageUrl: string };

const publicRow = z
  .object({
    id: z.string().uuid(),
    alt_text: z.string().refine(bannerAltOk),
    link: z.string().refine((l) => bannerLinkKind(l) !== null).nullable(),
    is_ad: z.boolean(),
    image_path: z.string().regex(BANNER_IMAGE_PATH),
  })
  .transform((r): PublicBanner => ({ id: r.id, altText: r.alt_text, link: r.link, isAd: r.is_ad, imagePath: r.image_path }));

const adminRow = z
  .object({
    id: z.string().uuid(),
    slot: z.enum(BANNER_SLOTS),
    alt_text: z.string(),
    // 공개 읽기와 같은 주소 규칙을 다시 본다 — 운영자 화면이 이 값을 링크로 쓰게 되어도 틈이 없게(12-09 security-reviewer)
    link: z.string().refine((l) => bannerLinkKind(l) !== null).nullable(),
    is_ad: z.boolean(),
    image_path: z.string().regex(BANNER_IMAGE_PATH),
    sort_order: z.number().int(),
    starts_on: z.string().refine(isBannerDate),
    ends_on: z.string().refine(isBannerDate).nullable(),
    state: z.enum(["live", "scheduled", "ended"]),
  })
  .transform(
    (r): AdminBanner => ({
      id: r.id,
      slot: r.slot,
      altText: r.alt_text,
      link: r.link,
      isAd: r.is_ad,
      imagePath: r.image_path,
      sortOrder: r.sort_order,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      state: r.state,
    }),
  );

/** INV-Y8: 공개 읽기 줄 — DB 가 정한 순서 그대로. 꼴이 다르면 null. */
export function parsePublicBanners(rows: unknown): PublicBanner[] | null {
  const r = z.array(publicRow).safeParse(rows);
  return r.success ? r.data : null;
}

export function parseAdminBanners(rows: unknown): AdminBanner[] | null {
  const r = z.array(adminRow).safeParse(rows);
  return r.success ? r.data : null;
}

/** 공개 저장소의 그림 주소 */
export function bannerImageUrl(storageBase: string, path: string): string {
  return `${storageBase}/storage/v1/object/public/${BANNER_BUCKET}/${path}`;
}

export function toBannerViews(banners: readonly PublicBanner[], storageBase: string): BannerView[] {
  return banners.map(({ imagePath, ...b }) => ({ ...b, imageUrl: bannerImageUrl(storageBase, imagePath) }));
}
