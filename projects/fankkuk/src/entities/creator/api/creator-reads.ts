import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { toCreatorCards, verifiedFirst, type CreatorCard } from "../model/creator-card";
import { creatorPagePath } from "../model/creator-handle";
import type { CreatorSuggestion } from "../model/creator-suggest";
import type { CreatorProfile, CreatorSummary } from "../model/creator";
import { creatorColorOrNull } from "../model/creator-color";
import { backgroundPathOrNull, symbolPathOrNull } from "../model/link-images";
import type { CreatorLookPaths } from "../model/card-look";

// 크리에이터 목록을 DB 읽기 함수(find_creators·list_creators·creator_by_id, 팔로우는 my_follows)로 읽는다. 응답은 신뢰 경계 밖이라 형식을 검사한다.

const rowSchema = z.object({
  id: z.guid(),
  name: z.string(),
  channel: z.string(),
  channel_title: z.string(),
  tags: z.array(z.string()),
  intro: z.string(),
  alias: z.string(),
  avg_approval_hours: z.number().int().nullable(),
  face_tone: z.string(),
  approval_minutes_from_orders: z.number().int().nullable(),
  // creator-link: 링크용 아이디·사진 경로(아이디나 사진이 없으면 null)
  handle: z.string().nullable(),
  photo_path: z.string().nullable(),
  // creator-link INV-E13: 테마 색(저장 칸 퍼스널 컬러, 공개 값). 아래에서 꼴(#RRGGBB 대문자)을 거른다 — 아니면 기본 모양
  personal_color: z.string().nullable().optional(),
  // creator-verification INV-V22: 본인 채널 인증을 마쳤는지 — 인증 표시·찾기 순서·선물 받기(2026-12-04)에 쓴다. 칸이 없으면 형식 오류(짐작하지 않는다)
  verified: z.boolean(),
});

const followSchema = z.object({ creator_id: z.guid() });

type CreatorRow = z.infer<typeof rowSchema>;

function rowsToCards(
  rows: readonly CreatorRow[],
  followedIds: readonly string[],
): CreatorCard[] {
  const summaries: CreatorSummary[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    channel: r.channel,
  }));
  const profiles: CreatorProfile[] = rows.map((r) => ({
    creatorId: r.id,
    tags: r.tags,
    channelTitle: r.channel_title,
    intro: r.intro,
    alias: r.alias,
    avgApprovalHours: r.avg_approval_hours,
    faceTone: r.face_tone,
    handle: r.handle,
    photoPath: r.photo_path,
    // creator-link INV-E13: 테마 색 — 꼴이 틀린 값은 없는 것(기본 모양)으로. 팬컬러는 읽지 않는다(그리지 않는다)
    colors: { personal: creatorColorOrNull(r.personal_color) },
    verified: r.verified,
  }));
  const minutes = Object.fromEntries(
    rows.map((r) => [r.id, r.approval_minutes_from_orders]),
  );
  return toCreatorCards(summaries, profiles, followedIds, minutes);
}

/**
 * 공개 크리에이터 카드(채널이 있고 이용 정지가 아닌 크리에이터 — 확인 전 포함, creator-verification INV-V22). 로그인한 팬이면 팔로우 여부가 붙는다.
 * forSearch = 크리에이터 찾기 목록 — 찾기 노출 켜짐만(find_creators, my-account INV-A10), 확인된 크리에이터가 앞.
 * 그 밖의 목록(메인·선물 보내기·팔로우 목록)은 노출 켜짐 + 내가 팔로우한 사람 + 나 자신(list_creators, INV-A10 S10b).
 * onlyId = 페이지 주소로 여는 한 명 — 노출과 상관없이 공개 크리에이터면 나온다(creator_by_id). 없으면 빈 배열.
 * followedIds = 팔로우 목록을 이미 읽었으면 넘긴다 — 다시 읽지 않는다(signedIn 보다 먼저 본다).
 */
export async function readCreatorCards(
  client: Pick<SupabaseClient, "rpc">,
  opts: {
    signedIn: boolean;
    forSearch?: boolean;
    onlyId?: string;
    followedIds?: readonly string[];
  },
): Promise<CreatorCard[]> {
  // 주소에서 온 값이라 꼴부터 본다 — ID 꼴이 아니면 DB 가 오류를 내 페이지가 500 이 된다
  if (opts.onlyId !== undefined && !z.guid().safeParse(opts.onlyId).success)
    return [];
  const { data, error } = opts.onlyId
    ? await client.rpc("creator_by_id", { p_id: opts.onlyId })
    : await client.rpc(opts.forSearch ? "find_creators" : "list_creators");
  if (error) throw new Error(`크리에이터 목록을 읽지 못했다: ${error.code}`);
  const rows = z.array(rowSchema).parse(data);
  const followedIds =
    opts.followedIds ?? (opts.signedIn ? await readMyFollowIds(client) : []);
  const cards = rowsToCards(rows, followedIds);
  // INV-V22 ②: 찾기 목록만 확인된 크리에이터가 앞
  return opts.forSearch ? verifiedFirst(cards) : cards;
}

/**
 * 크리에이터 가입 순서(오래된 것부터)의 ID — 메인 「신규 크리에이터」 줄 순서(newestFirst)에만 쓴다.
 * list_creators 는 가입 순(creator_rows 의 created_at, id)으로 온다. 찾기 목록(find_creators)은 인증된 사람이 앞이라 가입 순을 되살릴 수 없다.
 * list_creators 에는 팔로우한 숨김 크리에이터·본인이 더 있을 수 있지만, 순서만 빌리고 줄에 넣을 사람은 찾기 목록이 정한다.
 * 못 읽으면 null — 줄 순서 하나 때문에 홈이 실패하지 않게(옛 순서로 그린다).
 */
export async function readCreatorJoinOrder(client: Pick<SupabaseClient, "rpc">): Promise<string[] | null> {
  try {
    const { data, error } = await client.rpc("list_creators");
    const parsed = z.array(z.object({ id: z.guid() })).safeParse(data);
    if (error || !parsed.success) {
      console.error(`크리에이터 가입 순서를 읽지 못했다: ${error?.code ?? "모양이 다름"}`);
      return null;
    }
    return parsed.data.map((r) => r.id);
  } catch (e) {
    // 요청 자체가 실패해도(연결 끊김 등) 홈을 깨지 않는다
    console.error(e instanceof Error ? e.message : "크리에이터 가입 순서를 읽지 못했다");
    return null;
  }
}

/**
 * 한 크리에이터를 뺀 목록의 앞 limit 명(list_other_creators — list_creators 와 같은 노출 조건·같은 순서).
 * 선물 링크 페이지 아래 「이런 크리에이터도 있어요」 줄 — 목록 전체를 읽지 않는다. followedIds 는 이미 읽은 팔로우 목록(손님은 빈 배열).
 */
export async function readOtherCreatorCards(
  client: Pick<SupabaseClient, "rpc">,
  opts: { excludeId: string; limit: number; followedIds: readonly string[] },
): Promise<CreatorCard[]> {
  const { data, error } = await client.rpc("list_other_creators", {
    p_exclude: opts.excludeId,
    p_limit: opts.limit,
  });
  if (error) throw new Error(`다른 크리에이터를 읽지 못했다: ${error.code}`);
  return rowsToCards(z.array(rowSchema).parse(data), opts.followedIds);
}

/**
 * 팔로우 목록 화면(/me/following)의 카드 — 내가 팔로우한 공개 크리에이터(찾기 노출과 상관없이), 순서는 선물 보낸 횟수 순 다음 최근 팔로우한 순
 * (my_following_creators — 사이드바 구역 읽기 my_follow_zone 의 결과를 같은 순서로 받아 카드 칸만 붙인다, sidebar-follow-autocomplete INV-FZ2·FZ8 ①).
 * 모두 팔로우 중이라 팔로우 목록을 따로 읽지 않는다.
 */
export async function readMyFollowingCards(client: Pick<SupabaseClient, "rpc">): Promise<CreatorCard[]> {
  const { data, error } = await client.rpc("my_following_creators");
  if (error) throw new Error(`팔로우 목록을 읽지 못했다: ${error.code}`);
  const rows = z.array(rowSchema).parse(data);
  return rowsToCards(
    rows,
    rows.map((r) => r.id),
  );
}

const followZoneSchema = z.object({
  id: z.guid(),
  name: z.string(),
  handle: z.string().nullable(),
  photo_path: z.string().nullable(),
  face_tone: z.string(),
  gift_count: z.number().int().nonnegative(),
});

/** 사이드바 팔로우 구역 한 줄 — 정렬 키 중 선물 보낸 횟수만 남긴다(위 3명 고르기에만 쓰고 브라우저로 보내지 않는다, INV-FZ7) */
export type FollowZoneRow = { id: string; name: string; handle: string | null; photoPath: string | null; faceTone: string; giftCount: number };

/**
 * 사이드바 「팔로우한 크리에이터」 구역(my_follow_zone — 로그인한 사람 기준, 인자 없음, sidebar-follow-autocomplete INV-FZ1).
 * 순서는 DB 가 낸 그대로(선물 보낸 횟수 → 최근에 보낸 순 → 최근 팔로우한 순, INV-FZ8). 섞기는 부르는 쪽(sidebarFollowOrder).
 */
export async function readMyFollowZone(client: Pick<SupabaseClient, "rpc">): Promise<FollowZoneRow[]> {
  const { data, error } = await client.rpc("my_follow_zone");
  if (error) throw new Error(`팔로우 구역을 읽지 못했다: ${error.code}`);
  return z
    .array(followZoneSchema)
    .parse(data)
    .map((r) => ({ id: r.id, name: r.name, handle: r.handle, photoPath: r.photo_path, faceTone: r.face_tone, giftCount: r.gift_count }));
}

const suggestSchema = z.object({
  id: z.guid(),
  name: z.string(),
  handle: z.string().nullable(),
  photo_path: z.string().nullable(),
  face_tone: z.string(),
  alias: z.string(),
  tags: z.array(z.string()),
  platform: z.string(),
  verified: z.boolean(),
});

/**
 * 상단 바 검색칸 자동완성(suggest_creators — 찾기 목록 읽기 결과를 그 순서 그대로 검색 규칙으로 거른 앞 SUGGEST_LIMIT 명, INV-CQ1·CQ4).
 * 공백만인 검색어는 부르지 않고 빈 목록(INV-CQ3). 자르기는 DB 도 다시 한다.
 */
export async function readCreatorSuggestions(
  client: Pick<SupabaseClient, "rpc">,
  query: string,
  limit: number,
): Promise<CreatorSuggestion[]> {
  if (!query.replace(/\s+/g, "")) return [];
  const { data, error } = await client.rpc("suggest_creators", { p_q: query, p_limit: limit });
  if (error) throw new Error(`크리에이터 자동완성을 읽지 못했다: ${error.code}`);
  return z
    .array(suggestSchema)
    .parse(data)
    .map((r) => ({
      id: r.id,
      name: r.name,
      handle: r.handle,
      photoPath: r.photo_path,
      faceTone: r.face_tone,
      alias: r.alias,
      tags: r.tags,
      platform: r.platform,
      verified: r.verified,
    }));
}

const directorySchema = suggestSchema.omit({ platform: true }).extend({ channel: z.string() });

/**
 * 검색칸 초점 때 받아 두는 찾기 목록(find_creators — 자동완성 함수가 거르는 바로 그 목록·그 순서, sidebar-follow-autocomplete INV-CQ11).
 * 칸은 자동완성 줄에 필요한 것만(INV-CQ5). 앞 max 명만 청하고, 전체 인원(count)을 같이 받아 다 받았는지(complete) 정한다 —
 * 받은 줄 수로만 판정하면 DB 가 한 번에 내주는 최대 줄 수가 max 보다 작을 때 잘린 목록을 다 받았다고 보게 된다. 인원을 모르면 잘렸다고 본다.
 */
export async function readSuggestDirectory(
  client: Pick<SupabaseClient, "rpc">,
  max: number,
): Promise<{ rows: CreatorSuggestion[]; complete: boolean }> {
  const { data, error, count } = await client
    .rpc("find_creators", undefined, { count: "exact" })
    .select("id,name,handle,photo_path,face_tone,alias,tags,channel,verified")
    .range(0, max - 1);
  if (error) throw new Error(`크리에이터 목록을 읽지 못했다: ${error.code}`);
  const rows = z.array(directorySchema).parse(data);
  return {
    complete: count !== null && rows.length >= count,
    rows: rows.slice(0, max).map((r) => ({
      id: r.id,
      name: r.name,
      handle: r.handle,
      photoPath: r.photo_path,
      faceTone: r.face_tone,
      alias: r.alias,
      tags: r.tags,
      platform: r.channel,
      verified: r.verified,
    })),
  };
}

const creatorIdSchema = z.object({ creator_id: z.guid() });

/** 로그인한 크리에이터 자신의 크리에이터 id(없으면 null). 자기 줄·자기 페이지에서 팔로우·선물 보내기를 숨기는 데 쓴다. */
export async function readOwnCreatorId(
  client: Pick<SupabaseClient, "rpc">,
): Promise<string | null> {
  const own = await client.rpc("my_creator_id");
  if (own.error)
    throw new Error(`내 크리에이터 id 를 읽지 못했다: ${own.error.code}`);
  return z.array(creatorIdSchema).parse(own.data)[0]?.creator_id ?? null;
}

/** 로그인한 사람이 그 크리에이터를 팔로우하는지 하나만(my_follows_creator — 팔로우 목록 전체를 읽지 않는다). */
export async function readFollowsCreator(
  client: Pick<SupabaseClient, "rpc">,
  creatorId: string,
): Promise<boolean> {
  const r = await client.rpc("my_follows_creator", { p_creator_id: creatorId });
  if (r.error) throw new Error(`팔로우 여부를 읽지 못했다: ${r.error.code}`);
  return z.boolean().parse(r.data);
}

/** 로그인한 사람이 팔로우한 크리에이터 id, 팔로우한 순서(오래된 것부터 — my_follows). 로그인하지 않았으면 부르지 않는다. */
export async function readMyFollowIds(
  client: Pick<SupabaseClient, "rpc">,
): Promise<string[]> {
  const r = await client.rpc("my_follows");
  if (r.error) throw new Error(`팔로우 목록을 읽지 못했다: ${r.error.code}`);
  return z
    .array(followSchema)
    .parse(r.data)
    .map((f) => f.creator_id);
}

const searchLookSchema = z.object({
  id: z.guid(),
  bg_path: z.string().nullable(),
  symbol_path: z.string().nullable(),
  fan_name: z.string().nullable(),
});

/**
 * 크리에이터 찾기 목록(find_creators 와 같은 사람)의 꾸민 모양을 한 번에(find_creators_look) — 크리에이터 id → 모양.
 * 공개 페이지가 creator_link_extras 로 읽는 것과 같은 공개 칸이다. 목록에 없는 사람은 기본 모양.
 */
export async function readCreatorSearchLooks(
  client: Pick<SupabaseClient, "rpc">,
): Promise<Record<string, CreatorLookPaths>> {
  const { data, error } = await client.rpc("find_creators_look");
  if (error) throw new Error(`크리에이터 꾸밈을 읽지 못했다: ${error.code}`);
  return looksOf(data);
}

/**
 * 고른 크리에이터들의 꾸민 모양(creator_looks — 로그인한 사람만, 공개 크리에이터만). 팔로우 목록처럼 찾기 노출과 상관없이 보이는 목록이 쓴다.
 * 공개 페이지(creator_link_extras)가 한 명씩 공개하는 것과 같은 칸이다. 빈 목록이면 부르지 않는다.
 */
export async function readCreatorLooks(
  client: Pick<SupabaseClient, "rpc">,
  ids: readonly string[],
): Promise<Record<string, CreatorLookPaths>> {
  // DB 함수가 한 번에 200개까지만 받는다 — 나눠 부른다
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += LOOKS_PER_CALL)
    chunks.push(ids.slice(i, i + LOOKS_PER_CALL));
  const parts = await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await client.rpc("creator_looks", {
        p_ids: chunk,
      });
      if (error)
        throw new Error(`크리에이터 꾸밈을 읽지 못했다: ${error.code}`);
      return looksOf(data);
    }),
  );
  return Object.assign({}, ...parts);
}

/** creator_looks 가 한 번에 받는 id 수(20261016000014 와 같은 값). */
const LOOKS_PER_CALL = 200;

function looksOf(data: unknown): Record<string, CreatorLookPaths> {
  return Object.fromEntries(
    z
      .array(searchLookSchema)
      .parse(data)
      .map((r) => [
        r.id,
        {
          bgPath: backgroundPathOrNull(r.bg_path),
          symbolPath: symbolPathOrNull(r.symbol_path),
          fanName: r.fan_name?.trim() || null,
        },
      ]),
  );
}

/**
 * 로그인한 크리에이터의 「내 페이지」 주소 — 공개 읽기(creator_by_id)에 나오는 본인 페이지가 있을 때만(채널을 만들기 전·이용 정지면 열리지 않는다 — 확인 전이면 열린다, creator-link INV-E5).
 * 사이드바 「설정」 묶음의 「내 팬꾹」 칸(옛 「내 페이지」)(DECISIONS 2026-11-17 카드 d6)이 쓴다. 크리에이터 줄이 없거나 읽기가 실패하면 null — 메뉴 칸 하나 때문에 화면이 실패하지 않게.
 */
export async function readMyPublicPageHref(client: Pick<SupabaseClient, "rpc">): Promise<string | null> {
  return (await readMyCreatorBar(client)).pageHref;
}

/**
 * 상단 바에 쓰는 본인 값 둘 — 「내 팬꾹」 주소(위 readMyPublicPageHref 와 같은 조건)와 프로필 사진 저장 경로.
 * 같은 본인 카드 한 번 읽기에서 둘 다 꺼낸다. 못 읽으면 둘 다 null(주소 칸 없음 · 기본 얼굴).
 */
export async function readMyCreatorBar(client: Pick<SupabaseClient, "rpc">): Promise<{ pageHref: string | null; photoPath: string | null }> {
  try {
    const ownId = await readOwnCreatorId(client);
    if (!ownId) return { pageHref: null, photoPath: null };
    const card = (await readCreatorCards(client, { signedIn: false, onlyId: ownId }))[0];
    return card ? { pageHref: creatorPagePath(card), photoPath: card.photoPath } : { pageHref: null, photoPath: null };
  } catch (e) {
    console.error(e instanceof Error ? e.message : "내 페이지 주소를 읽지 못했다");
    return { pageHref: null, photoPath: null };
  }
}
