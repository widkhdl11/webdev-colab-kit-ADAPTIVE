"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  narrowSuggestions,
  SUGGEST_CACHE_TTL_MS,
  SUGGEST_DEBOUNCE_MS,
  suggestCacheKey,
  suggestDirectorySchema,
  suggestFromDirectory,
  suggestQueryOf,
  suggestQueryReady,
  suggestResponseSchema,
  type SuggestDirectory,
  type SuggestLine,
} from "@/entities/creator/model/creator-suggest";

// 상단 바 검색칸 자동완성의 읽기 상태(스펙 sidebar-follow-autocomplete INV-CQ3·CQ6·CQ7·CQ8).
// - 공백을 뺀 1자 이상이면 「불러오는 중」으로 바꾸고, 마지막 입력 SUGGEST_DEBOUNCE_MS(150ms) 뒤 한 번 부른다(그 사이 입력은 앞 예약을 지운다).
// - 요청마다 번호를 붙여 지금 검색어의 응답만 받는다 — 먼저 보낸 요청이 늦게 와도 버린다(INV-CQ7). 앞 요청은 취소도 한다.
// - 읽기 실패는 결과 없음과 다른 상태(error)다(INV-CQ8).
// - 받은 결과는 1분 동안 기억한다. 같은 검색어로 돌아오거나, 기억한 결과 안에서 이어 친 검색어로 좁힐 수 있으면 기다리지 않고 바로 보인다(INV-CQ10).
//   실패는 기억하지 않는다.
// - 검색칸에 초점이 가면 찾기 목록 전체(앞 500명까지)를 한 번 받아 둔다(prefetch). 받아 둔 목록으로 결과를 만들 수 있으면 첫 글자부터 기다리지 않고 바로 보인다(INV-CQ11).
//   목록이 1분 지났으면 다시 받는다. 목록 읽기가 실패하거나 아직 안 왔으면 위 길(기억 → 서버)을 그대로 쓴다. 기다리는 중에 목록이 오면 그 자리에서 결과로 바꾼다.

export type SuggestState =
  | { status: "idle" }
  | { status: "loading"; query: string }
  | { status: "results"; query: string; items: readonly SuggestLine[] }
  | { status: "error"; query: string };

/** 검색어 하나로 자동완성을 읽는다. 실패하면 던진다. */
export type SuggestFetcher = (query: string, signal: AbortSignal) => Promise<readonly SuggestLine[]>;

export const fetchCreatorSuggestions: SuggestFetcher = async (query, signal) => {
  const res = await fetch(`/api/creators/suggest?q=${encodeURIComponent(query)}`, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`자동완성 응답 ${res.status}`);
  return suggestResponseSchema.parse(await res.json()).creators;
};

/** 검색칸 초점 때 찾기 목록 전체를 읽는다(INV-CQ11). 실패하면 던진다. */
export type SuggestDirectoryFetcher = (signal: AbortSignal) => Promise<SuggestDirectory>;

export const fetchSuggestDirectory: SuggestDirectoryFetcher = async (signal) => {
  const res = await fetch("/api/creators/suggest/directory", { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`크리에이터 목록 응답 ${res.status}`);
  const body = suggestDirectorySchema.parse(await res.json());
  return { items: body.creators, complete: body.complete };
};

export function useCreatorSuggest(
  fetcher: SuggestFetcher = fetchCreatorSuggestions,
  /** null 이면 목록을 받아 두지 않는다 */
  directoryFetcher: SuggestDirectoryFetcher | null = fetchSuggestDirectory,
): {
  state: SuggestState;
  /** 검색칸에 초점이 갈 때 — 찾기 목록을 받아 둔다(이미 있고 1분 안이면 아무것도 안 한다) */
  prefetch: () => void;
  /** 입력칸 글자가 바뀔 때 */
  update: (raw: string) => void;
  /** 목록을 비우고 진행 중인 읽기를 버린다(지우기·닫기) */
  reset: () => void;
} {
  const [state, setState] = useState<SuggestState>({ status: "idle" });
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<AbortController | null>(null);
  /** 지금 목록(불러오는 중·결과·실패)이 어느 검색어 것인지 — 잘라 낸 검색어가 같으면 다시 부르지 않는다 */
  const shownQuery = useRef<string | null>(null);
  /** 받아 둔 결과 — 열쇠는 suggestCacheKey(검색어), 값은 받은 검색어·결과·받은 시각 */
  const cache = useRef(new Map<string, { query: string; items: readonly SuggestLine[]; at: number }>());
  /** 받아 둔 찾기 목록과 받은 시각(INV-CQ11) */
  const directory = useRef<(SuggestDirectory & { at: number }) | null>(null);
  /** 찾기 목록을 받는 중인가 — 겹쳐 부르지 않는다 */
  const directoryLoading = useRef<AbortController | null>(null);

  /** 받아 둔 목록이 1분 안이면 돌려준다 — 지났으면 버린다 */
  const freshDirectory = useCallback((): SuggestDirectory | null => {
    const d = directory.current;
    if (d && Date.now() - d.at >= SUGGEST_CACHE_TTL_MS) directory.current = null;
    return directory.current;
  }, []);

  /** 기억한 결과로 지금 검색어의 결과를 바로 만든다 — 못 만들면 null */
  const fromCache = useCallback((query: string): readonly SuggestLine[] | null => {
    const dir = freshDirectory();
    const listed = dir ? suggestFromDirectory(dir, query) : null;
    if (listed) return listed;
    const now = Date.now();
    for (const [k, v] of cache.current) if (now - v.at >= SUGGEST_CACHE_TTL_MS) cache.current.delete(k);
    const exact = cache.current.get(suggestCacheKey(query));
    if (exact) return exact.items;
    for (const v of cache.current.values()) {
      const narrowed = narrowSuggestions(v.query, v.items, query);
      if (narrowed) return narrowed;
    }
    return null;
  }, [freshDirectory]);

  const cancel = useCallback(() => {
    seq.current += 1;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    inflight.current?.abort();
    inflight.current = null;
  }, []);

  const reset = useCallback(() => {
    cancel();
    shownQuery.current = null;
    setState({ status: "idle" });
  }, [cancel]);

  const prefetch = useCallback(() => {
    if (!directoryFetcher || directoryLoading.current || freshDirectory()) return;
    const ctrl = new AbortController();
    directoryLoading.current = ctrl;
    directoryFetcher(ctrl.signal).then(
      (d) => {
        if (ctrl.signal.aborted) return;
        directoryLoading.current = null;
        directory.current = { ...d, at: Date.now() };
        // 기다리는 중(입력 지연·서버 응답 전)이면 받은 목록으로 바로 바꾼다 — 지금 검색어의 결과라 INV-CQ7 안이다
        const query = shownQuery.current;
        if (query === null || (!timer.current && !inflight.current)) return;
        const listed = suggestFromDirectory(d, query);
        if (!listed) return;
        cancel();
        setState({ status: "results", query, items: listed });
      },
      () => {
        if (directoryLoading.current === ctrl) directoryLoading.current = null;
      },
    );
  }, [cancel, directoryFetcher, freshDirectory]);

  const update = useCallback(
    (raw: string) => {
      const query = suggestQueryOf(raw);
      // 앞뒤 공백만 더 친 경우(잘라 낸 검색어가 같음) — 진행 중인 읽기·지금 결과를 그대로 둔다
      if (suggestQueryReady(query) && query === shownQuery.current) return;
      cancel();
      if (!suggestQueryReady(query)) {
        shownQuery.current = null;
        setState({ status: "idle" });
        return;
      }
      shownQuery.current = query;
      // 초점이 간 채 1분이 지나 목록이 낡았으면 다시 받기 시작한다(오는 동안은 아래 길). 읽기에 실패했으면 글자마다 다시 받지 않고 다음 초점 때 받는다
      if (directory.current && Date.now() - directory.current.at >= SUGGEST_CACHE_TTL_MS) prefetch();
      const known = fromCache(query);
      if (known) {
        setState({ status: "results", query, items: known });
        return;
      }
      // 기다리는 동안 앞 검색어의 결과를 남기지 않는다(INV-CQ7)
      setState({ status: "loading", query });
      const mine = seq.current;
      timer.current = setTimeout(() => {
        timer.current = null;
        const ctrl = new AbortController();
        inflight.current = ctrl;
        fetcher(query, ctrl.signal).then(
          (items) => {
            cache.current.set(suggestCacheKey(query), { query, items, at: Date.now() });
            if (seq.current !== mine) return;
            inflight.current = null;
            setState({ status: "results", query, items });
          },
          () => {
            if (seq.current !== mine) return;
            inflight.current = null;
            setState({ status: "error", query });
          },
        );
      }, SUGGEST_DEBOUNCE_MS);
    },
    [cancel, fetcher, fromCache, prefetch],
  );

  // 화면을 떠나면 진행 중인 읽기(자동완성·목록)를 모두 취소한다
  useEffect(
    () => () => {
      cancel();
      directoryLoading.current?.abort();
    },
    [cancel],
  );

  return { state, prefetch, update, reset };
}
