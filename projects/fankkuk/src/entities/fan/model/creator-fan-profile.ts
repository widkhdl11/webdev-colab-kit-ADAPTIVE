import { z } from "zod";
import { fanImagePathOrNull } from "./fan-profile";

// 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 (docs/specs/creator-fan-profile.md INV-CP1 ~ CP5).
// 누가 볼 수 있는지는 DB 함수가 정한다(INV-CP1 · CP3). 여기서는 DB 가 준 값을 화면에 넘길 모양으로 좁히고, 주소 값을 DB 인자로 바꾼다.

/** 팔로워 전체 목록 한 쪽의 사람 수 — DB 함수 my_follower_fans_page 와 같은 값(INV-CP3). */
export const FOLLOWER_PAGE_SIZE = 20;

/** 찾을 닉네임 최대 글자 수 — 닉네임 최대 길이(session nickname-rule NICKNAME_MAX)와 DB 함수의 12 와 같은 값(INV-CP3). */
export const FOLLOWER_QUERY_MAX = 12;

export const FOLLOWER_LIST_HREF = "/creator/fans";

export type FollowerSort = "gifts" | "name";
export const FOLLOWER_SORTS: readonly FollowerSort[] = ["gifts", "name"];

/** 팬 한 명의 공개 프로필 — 여섯 칸(INV-CP2). 사진·배경 경로는 꼴 검사를 지난 것만(INV-CP5) */
export type CreatorFanProfile = {
  id: string;
  nickname: string;
  photoPath: string | null;
  bgPath: string | null;
  intro: string;
  /** 가입일 — 서울 날짜 YYYY-MM-DD */
  joinedOn: string;
};

export type FollowerRow = { id: string; nickname: string; photoPath: string | null };
export type FollowerPage = { total: number; fans: FollowerRow[] };
export type FollowerListQuery = { q: string | null; sort: FollowerSort; page: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** 주소의 팬 id 꼴 — 아니면 DB 에 묻지 않고 없는 화면(INV-CP5) */
export function isFanId(v: string): boolean {
  return UUID.test(v);
}

const profileRowSchema = z.object({
  id: z.string().regex(UUID),
  nickname: z.string(),
  joined_on: z.string().regex(DAY),
  photo_path: z.unknown(),
  bg_path: z.unknown(),
  intro: z.unknown(),
});

/**
 * DB 응답(행 배열) → 여섯 칸. 빈 배열이면 null(볼 수 없는 팬 — 없는 화면). 다른 칸이 섞여 와도 버린다.
 * 배열이 아니거나 id·닉네임·가입일 꼴이 틀리면 던진다 — 읽기 실패를 「없는 팬」(404)으로 바꾸지 않는다(toFollowerPage 와 같다).
 */
export function toCreatorFanProfile(data: unknown): CreatorFanProfile | null {
  const rows = z.array(z.unknown()).parse(data);
  if (rows.length === 0) return null;
  const r = profileRowSchema.parse(rows[0]);
  return {
    id: r.id,
    nickname: r.nickname,
    photoPath: fanImagePathOrNull(r.photo_path, "photo"),
    bgPath: fanImagePathOrNull(r.bg_path, "background"),
    intro: typeof r.intro === "string" ? r.intro : "",
    joinedOn: r.joined_on,
  };
}

const pageSchema = z.object({
  total: z.number().int().nonnegative(),
  fans: z.array(z.object({ id: z.guid(), nickname: z.string(), photo_path: z.unknown() })),
});

/** 목록 응답 → 전체 수 + 줄(세 칸). 모양이 다르면 던진다 — 읽기 실패를 0명으로 바꾸지 않는다. */
export function toFollowerPage(data: unknown): FollowerPage {
  const parsed = pageSchema.parse(data);
  return {
    total: parsed.total,
    fans: parsed.fans.map((f) => ({ id: f.id, nickname: f.nickname, photoPath: fanImagePathOrNull(f.photo_path, "photo") })),
  };
}

type RawParam = string | string[] | undefined;
const first = (v: RawParam): string | undefined => (Array.isArray(v) ? v[0] : v);

/** 주소 뒤 값(?q=&sort=&page=) → DB 인자. 틀린 값은 기본값(선물 많은 순 · 1쪽 · 찾기 없음)으로 — 주소를 고쳐 써도 오류 화면이 나지 않는다. */
export function followerListQuery(raw: { q?: RawParam; sort?: RawParam; page?: RawParam }): FollowerListQuery {
  const trimmed = (first(raw.q) ?? "").trim();
  // 자른 끝에 공백이 남을 수 있어 한 번 더 뺀다("가나 다…" 를 12자에서 자르면 끝이 공백)
  const cut = Array.from(trimmed).slice(0, FOLLOWER_QUERY_MAX).join("").trim();
  const q = cut || null;
  const sortRaw = first(raw.sort);
  const sort = FOLLOWER_SORTS.find((s) => s === sortRaw) ?? "gifts";
  const pageRaw = first(raw.page) ?? "";
  const n = /^[1-9][0-9]{0,6}$/.test(pageRaw) ? Number(pageRaw) : 1;
  return { q, sort, page: n };
}

/** 목록 주소 — 기본값은 뺀다 */
export function followerListHref(query: FollowerListQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.sort !== "gifts") params.set("sort", query.sort);
  if (query.page !== 1) params.set("page", String(query.page));
  const s = params.toString();
  return s ? `${FOLLOWER_LIST_HREF}?${s}` : FOLLOWER_LIST_HREF;
}

/** 팬 프로필 주소 */
export function creatorFanHref(fanId: string): string {
  return `${FOLLOWER_LIST_HREF}/${fanId}`;
}

/** 쪽 수 — 0명이어도 1쪽 */
export function followerPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / FOLLOWER_PAGE_SIZE));
}
