// 상단 바 검색칸 크리에이터 자동완성의 값(스펙 sidebar-follow-autocomplete INV-CQ3·CQ6). 시험은 이 상수를 부른다.
import { z } from "zod";
import { matchesCreatorQuery, normalizeSearchText } from "./creator-card";
import { creatorPagePath } from "./creator-handle";
import { creatorPhotoUrl } from "./link-images";

// 결과를 거르는 규칙과 순서는 DB 자동완성 함수(suggest_creators)가 찾기 목록 읽기 결과로 정한다.
// 화면이 직접 거르는 것은 둘이다 — 검색칸 초점 때 받아 둔 찾기 목록 전체(suggestFromDirectory, INV-CQ11)와, 이미 받은 결과 안에서 이어 친 검색어로 좁힐 때(narrowSuggestions, INV-CQ10).
// 둘 다 같은 규칙(matchesCreatorQuery, INV-CQ2 대조 시험)을 같은 순서의 목록에 쓰므로 결과가 서버와 같다(INV-CQ1).

/** 결과 상한 — 그 아래 「‘q’ 검색」 줄은 따로(INV-CQ6 ①). DB 함수도 같은 값으로 자른다 */
export const SUGGEST_LIMIT = 8;
/** 부르는 최소 글자 수 — 공백을 뺀 길이(INV-CQ6 ②) */
export const SUGGEST_MIN_CHARS = 1;
/** 마지막 입력 뒤 이만큼 더 입력이 없을 때 부른다(INV-CQ6 ③) */
export const SUGGEST_DEBOUNCE_MS = 150;
/** 받아 둔 결과를 다시 쓰는 시간 — 지나면 서버에 다시 묻는다(INV-CQ10) */
export const SUGGEST_CACHE_TTL_MS = 60_000;
/** 검색칸 초점 때 받아 두는 찾기 목록의 최대 인원 — 이보다 많으면 앞에서 자르고 잘렸다고 표시한다(INV-CQ11) */
export const SUGGEST_DIRECTORY_MAX = 500;
/** 검색어 상한 — 크리에이터 찾기 화면이 주소의 q 를 자르는 길이와 같다(INV-CQ3, INV-CQ6 ④) */
export const SUGGEST_QUERY_MAX = 50;

/** 보낼 검색어 — 앞뒤 공백을 빼고 50자에서 자른다(찾기 화면 initialQuery 와 같은 자르기, INV-CQ3) */
export function suggestQueryOf(raw: string): string {
  return raw.trim().slice(0, SUGGEST_QUERY_MAX);
}

/** 부를 만한 검색어인가 — 공백을 뺀 길이가 최소 글자 수 이상(INV-CQ3: 공백만이면 부르지 않는다) */
export function suggestQueryReady(query: string): boolean {
  return query.replace(/\s+/g, "").length >= SUGGEST_MIN_CHARS;
}

/**
 * 굵게 보일 자리 — text 안에서 검색어(공백을 빼고 대소문자를 가리지 않음)가 맞는 첫 구간 [시작, 끝). 공백을 건너뛰며 맞추므로
 * 「하 루」로 「하루」를 찾거나 「하루」로 「하 루」를 찾아도 원래 글자 위치로 돌려준다. 맞지 않으면 null.
 */
export function queryMatchRange(text: string, query: string): [number, number] | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return null;
  // 공백을 뺀 글자와 원래 위치를 나란히 만든다
  const chars: string[] = [];
  const at: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (/\s/.test(ch)) continue;
    chars.push(ch.toLowerCase());
    at.push(i);
  }
  const found = chars.join("").indexOf(q);
  if (found < 0) return null;
  // 소문자로 바꿔도 글자 수가 같은 경우만 위치를 믿는다(드문 글자는 굵게 하지 않는다)
  if (chars.join("").length !== at.length) return null;
  return [at[found]!, at[found + q.length - 1]! + 1];
}

/** 자동완성 한 줄(DB 에서 읽은 값) — 찾기 목록이 이미 로그인 전에도 내는 공개 칸 가운데 화면에 필요한 것뿐(INV-CQ5) */
export type CreatorSuggestion = {
  id: string;
  name: string;
  handle: string | null;
  photoPath: string | null;
  faceTone: string;
  alias: string;
  tags: readonly string[];
  platform: string;
  verified: boolean;
};

/** 브라우저로 보내는 자동완성 한 줄 — 저장 경로 대신 공개 주소, 링크용 아이디 대신 그 크리에이터 페이지 주소(creator-link INV-E5) */
export const suggestLineSchema = z.object({
  id: z.string(),
  name: z.string(),
  href: z.string(),
  photoUrl: z.string().nullable(),
  faceTone: z.string(),
  alias: z.string(),
  tags: z.array(z.string()),
  /** 방송 플랫폼 — 화면에 쓰지 않고, 받은 결과 안에서 거를 때 검색 규칙이 본다(INV-CQ10) */
  platform: z.string(),
  verified: z.boolean(),
});
export type SuggestLine = z.infer<typeof suggestLineSchema>;
export const suggestResponseSchema = z.object({ creators: z.array(suggestLineSchema) });
/** 검색칸 초점 때 받는 찾기 목록 — 찾기 목록 순서 그대로 앞 SUGGEST_DIRECTORY_MAX 명, complete=false 면 뒤에 더 있다(INV-CQ11) */
export const suggestDirectorySchema = z.object({ creators: z.array(suggestLineSchema).max(SUGGEST_DIRECTORY_MAX), complete: z.boolean() });
export type SuggestDirectory = { items: readonly SuggestLine[]; complete: boolean };

export function suggestLineOf(s: CreatorSuggestion, storageBase: string): SuggestLine {
  return {
    id: s.id,
    name: s.name,
    href: creatorPagePath({ id: s.id, handle: s.handle }),
    photoUrl: creatorPhotoUrl(storageBase, s.photoPath),
    faceTone: s.faceTone,
    alias: s.alias,
    tags: [...s.tags],
    platform: s.platform,
    verified: s.verified,
  };
}

/** 검색어를 기억할 때 쓰는 열쇠 — 서버가 보는 모양(공백 빼고 소문자)이 같으면 결과도 같다 */
export function suggestCacheKey(query: string): string {
  return normalizeSearchText(query);
}

/**
 * 앞 검색어(prevQuery)로 받은 결과 안에서 지금 검색어(query)의 결과를 바로 만든다(INV-CQ10).
 * 지금 검색어가 앞 검색어를 이어 친 것이고(공백 빼고 소문자로 앞 검색어를 품는다) 받은 결과가 상한보다 적을 때만 —
 * 그러면 지금 검색어에 맞는 사람은 모두 받은 결과 안에 있고, 순서도 서버 순서 그대로다. 아니면 null(서버에 묻는다).
 */
export function narrowSuggestions(prevQuery: string, prevItems: readonly SuggestLine[], query: string): SuggestLine[] | null {
  const prev = normalizeSearchText(prevQuery);
  if (!prev || prevItems.length >= SUGGEST_LIMIT || !normalizeSearchText(query).includes(prev)) return null;
  return prevItems.filter((c) => matchesCreatorQuery(c, query));
}

/**
 * 받아 둔 찾기 목록으로 지금 검색어의 결과를 바로 만든다(INV-CQ11) — 받은 순서 그대로 검색 규칙에 맞는 앞 상한 명.
 * 목록이 전체면 언제나 서버 결과와 같다. 잘린 목록이면 그 안에서 상한만큼 맞을 때만 같다(뒤에 있는 사람은 앞에 올 수 없다) — 아니면 null(서버에 묻는다).
 */
export function suggestFromDirectory(dir: SuggestDirectory, query: string): SuggestLine[] | null {
  const out: SuggestLine[] = [];
  for (const c of dir.items) {
    if (!matchesCreatorQuery(c, query)) continue;
    out.push(c);
    if (out.length === SUGGEST_LIMIT) return out;
  }
  return dir.complete ? out : null;
}

/**
 * 자동완성 줄의 이름 아래 작은 줄에 무엇을 쓸지(UX 명세 signed-in-shell 「results」).
 * 이름이 아니라 로마자 이름으로 맞았으면 "alias", 아니면 태그가 있을 때 "tags", 둘 다 아니면 "none".
 */
export function subLineKind(c: Pick<SuggestLine, "name" | "alias" | "tags">, query: string): "alias" | "tags" | "none" {
  if (!queryMatchRange(c.name, query) && c.alias && queryMatchRange(c.alias, query)) return "alias";
  return c.tags.length > 0 ? "tags" : "none";
}
