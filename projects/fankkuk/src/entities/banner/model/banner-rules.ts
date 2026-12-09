import { charCount } from "@/shared/lib/validation/char-count";

// 광고 배너 저장 규칙 (docs/specs/banners.md INV-Y3·Y4·Y6·Y11). 링크는 DB 제약(마이그레이션 20261018000001 의 banner_link_ok)과,
// 그림 속 글자는 DB banner_alt_ok(20261208000100)와 같은 규칙이다 — 글자 묶음도 같은 목록을 쓰고, 통합 시험(banners-db)이 같은 주소를 둘에 넣어 답이 같은지 본다.
// 자리 값은 DB banner_slot_ok(20261208000100)와 같다. 그림 비율은 DB 가 그림을 열 수 없어 서버 저장 경로만 이 규칙으로 본다.
// 화면(입력 칸 미리 검사)·서버(저장 경로)·그리는 부품(링크 갈래)이 모두 이 파일을 쓴다.
// 제목·설명은 없다(INV-Y6, 2026-12-08). 글은 「그림 속 글자」 한 칸 — 그림 안 글을 옮긴 대체 글(alt)로만 쓴다.

const LINK_MAX = 500;
/** INV-Y6: 그림 속 글자 상한(코드 포인트 — DB char_length 와 같은 기준) */
export const BANNER_ALT_MAX = 200;

/** INV-Y11: 배너 자리 — 큰 배너(main) · 옆 세로 배너(side). 배너 하나는 한 자리에만, 만들 때 정한다 */
export const BANNER_SLOTS = ["main", "side"] as const;
export type BannerSlot = (typeof BANNER_SLOTS)[number];

export function isBannerSlot(value: unknown): value is BannerSlot {
  return value === "main" || value === "side";
}

/**
 * INV-Y4: 자리별 그림 비율과 다시 그리는 크기. 비율이 다르면 거부한다(잘라 맞추지 않는다 — 그림 안의 글자가 잘린다).
 * ratio 는 가로:세로 표기(안내 문구에도 쓴다), width·height 는 저장할 크기.
 */
export const BANNER_FRAME: Record<BannerSlot, { ratioW: number; ratioH: number; width: number; height: number }> = {
  main: { ratioW: 3, ratioH: 1, width: 1760, height: 587 },
  side: { ratioW: 916, ratioH: 1717, width: 458, height: 859 },
};

/** INV-Y4: 비율 어긋남 허용 폭 — 2% */
export const BANNER_RATIO_TOLERANCE = 0.02;

/** INV-Y4: 그 자리에 올릴 수 있는 비율인지(가로·세로 픽셀, 사진 방향을 바로잡은 뒤의 값) */
export function bannerRatioOk(slot: BannerSlot, width: number, height: number): boolean {
  if (!(width > 0 && height > 0)) return false;
  const { ratioW, ratioH } = BANNER_FRAME[slot];
  const want = ratioW / ratioH;
  return Math.abs(width / height - want) / want <= BANNER_RATIO_TOLERANCE;
}

/** 앞뒤 빈칸·주소 안에 올 수 없는 글자 — JavaScript 의 \s 와 제어 문자. DB 쪽 목록과 같다. */
const BLANK = "\\u0000-\\u0020\\u007f-\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";

/** 글 안에 올 수 없는 제어 문자 — DB 쪽 목록과 같다. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
const EDGE_BLANK = new RegExp(`^[${BLANK}]|[${BLANK}]$`, "u");

/** INV-Y6: 그림 속 글자 1~200자, 앞뒤 빈칸·제어 문자 없음. 다듬은(trimBannerText) 뒤의 값을 본다. */
export function bannerAltOk(alt: string): boolean {
  const n = charCount(alt);
  return n >= 1 && n <= BANNER_ALT_MAX && !EDGE_BLANK.test(alt) && !CONTROL.test(alt);
}

// INV-Y3 ⓐ 팬꾹 안 주소: / 로 시작, 두 번째 글자가 / \ 가 아님, 빈칸·제어 문자 없음
const INTERNAL = new RegExp(`^/(?:[^/\\\\${BLANK}][^${BLANK}]*)?$`, "u");
// INV-Y3 ⓑ 바깥 주소: https:// + 호스트(영문·숫자·점·붙임표) + 포트(선택) + 나머지(빈칸 없음)
const EXTERNAL = new RegExp(`^https://[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::[0-9]{1,5})?(?:[/?#][^${BLANK}]*)?$`, "u");

export type BannerLinkKind = "internal" | "external";

/** 시작·끝 날짜 — YYYY-MM-DD 이고 달력에 있는 날(2026-02-30·13월은 아니다). DB 날짜 형식과 같은 꼴 */
export function isBannerDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** 한국 날짜(Asia/Seoul) 오늘 — YYYY-MM-DD. 기간을 끈 배너의 시작 날짜(INV-Y2 — 상태도 한국 날짜로 센다) */
export function bannerKoreaToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** INV-Y3: 저장할 수 있는 링크면 그 갈래(팬꾹 안 → 같은 탭, 바깥 → 새 탭), 아니면 null. */
export function bannerLinkKind(link: string): BannerLinkKind | null {
  if (charCount(link) > LINK_MAX) return null;
  if (INTERNAL.test(link)) return "internal";
  if (EXTERNAL.test(link)) return "external";
  return null;
}
