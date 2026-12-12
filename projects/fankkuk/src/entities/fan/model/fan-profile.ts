// 팬 프로필 — 닉네임·사진·배경 사진·자기소개 네 칸 (docs/specs/my-account.md INV-A12~A14, 카드 d91).
// 본인만 읽는 값이다(INV-A13, 카드 fankkuk-20261212-3-d4). 읽기 함수(fan_profile)가 주는 네 칸만 꺼내고, 다른 칸이 섞여 와도 화면에 닿지 않게 버린다.
// 사진은 공개 저장소(fan-photos)에 서버만 쓴다(INV-A14). 경로 꼴은 서버 저장 경로 하나가 만든다 — 꼴이 아니면 주소를 만들지 않는다.

export type FanProfile = { nickname: string; photoPath: string | null; bgPath: string | null; intro: string };

export type FanImageKind = "photo" | "background";

export const FAN_PHOTO_BUCKET = "fan-photos";

/** 자기소개 최대 글자 수(코드 포인트) — DB 표 제약·함수와 같은 값. */
export const FAN_INTRO_MAX = 100;

/** 파일 이름 앞머리 — {계정 ID}/p-{판}-{무작위}.webp · {계정 ID}/bg-{판}-{무작위}.webp */
export const FAN_IMAGE_PREFIX: Record<FanImageKind, string> = { photo: "p-", background: "bg-" };

/**
 * 파일 이름의 무작위 글자 — 암호학적 난수 16바이트(128비트)를 소문자 16진수 32자로(my-account INV-A14 · S14c).
 * 팬 id 와 판 번호를 알아도 주소를 만들 수 없게 한다. 만드는 곳은 서버 저장 경로(save-fan-image) 하나, DB 는 꼴만 본다.
 * 경로 꼴의 정본은 이 파일이다. 같은 꼴을 따로 적은 곳이 둘 있다(언어가 달라 가져다 쓸 수 없다) — 고치면 같이 고친다:
 *   supabase/migrations/20261212000500_fan_image_random_name.sql(set_fan_image_named · move_fan_image_path) · scripts/move-fan-photo-names.mjs
 */
export const FAN_IMAGE_TOKEN_SHAPE = "[0-9a-f]{32}";

/**
 * 판 번호 뒤에 붙는 이름 꼴(정규식 원문) — 무작위 글자, 또는 없음(옛 꼴 {판}.webp).
 * 옛 꼴은 이름 옮기기 스크립트가 돌기 전까지 있는 사진이다 — 화면은 그대로 보이고(S14d 「화면 사진은 그대로」) 저장 뒤 정리는 옛 꼴도 지운다.
 */
export const FAN_IMAGE_NAME_SUFFIX = `(?:-${FAN_IMAGE_TOKEN_SHAPE})?`;

const TOKEN_ONLY = new RegExp(`^${FAN_IMAGE_TOKEN_SHAPE}$`);

/** 무작위 글자 꼴인가 — 소문자 16진수 32자 */
export function isFanImageToken(token: string): boolean {
  return TOKEN_ONLY.test(token);
}

/** 새로 저장할 파일 경로 — {계정 ID}/p-{판}-{무작위}.webp · {계정 ID}/bg-{판}-{무작위}.webp */
export function fanImagePath(ownerId: string, kind: FanImageKind, version: number, token: string): string {
  return `${ownerId}/${FAN_IMAGE_PREFIX[kind]}${version}-${token}.webp`;
}

const PATH_SHAPE: Record<FanImageKind, RegExp> = {
  photo: new RegExp(`^[0-9a-f-]{36}/p-[1-9][0-9]{0,8}${FAN_IMAGE_NAME_SUFFIX}\\.webp$`),
  background: new RegExp(`^[0-9a-f-]{36}/bg-[1-9][0-9]{0,8}${FAN_IMAGE_NAME_SUFFIX}\\.webp$`),
};

/** 저장 경로가 그 종류(사진·배경)의 꼴이면 그대로, 아니면 null — 읽기 경계마다 같은 검사를 쓴다(creator-fan-profile INV-CP5) */
export function fanImagePathOrNull(v: unknown, kind: FanImageKind): string | null {
  return typeof v === "string" && PATH_SHAPE[kind].test(v) ? v : null;
}

/** 읽기 함수 한 행 → 네 칸. 꼴이 틀리면 null. */
export function toFanProfile(row: unknown): FanProfile | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.nickname !== "string") return null;
  return {
    nickname: r.nickname,
    photoPath: fanImagePathOrNull(r.photo_path, "photo"),
    bgPath: fanImagePathOrNull(r.bg_path, "background"),
    intro: typeof r.intro === "string" ? r.intro : "",
  };
}

/** 공개 저장소의 팬 사진 주소. 정해진 경로 꼴(사진 또는 배경)이 아니면 null. */
export function fanImageUrl(storageBase: string, path: string | null): string | null {
  if (!path) return null;
  if (!PATH_SHAPE.photo.test(path) && !PATH_SHAPE.background.test(path)) return null;
  return `${storageBase}/storage/v1/object/public/${FAN_PHOTO_BUCKET}/${path}`;
}
