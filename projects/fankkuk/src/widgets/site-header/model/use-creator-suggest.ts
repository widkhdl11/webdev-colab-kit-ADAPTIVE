"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  narrowSuggestions,
  SUGGEST_CACHE_TTL_MS,
  SUGGEST_DEBOUNCE_MS,
  suggestCacheKey,
  suggestQueryOf,
  suggestQueryReady,
  suggestResponseSchema,
  type SuggestLine,
} from "@/entities/creator/model/creator-suggest";

// 상단 바 검색칸 자동완성의 읽기 상태(스펙 sidebar-follow-autocomplete INV-CQ3·CQ6·CQ7·CQ8).
// - 공백을 뺀 1자 이상이면 「불러오는 중」으로 바꾸고, 마지막 입력 SUGGEST_DEBOUNCE_MS(150ms) 뒤 한 번 부른다(그 사이 입력은 앞 예약을 지운다).
// - 요청마다 번호를 붙여 지금 검색어의 응답만 받는다 — 먼저 보낸 요청이 늦게 와도 버린다(INV-CQ7). 앞 요청은 취소도 한다.
// - 읽기 실패는 결과 없음과 다른 상태(error)다(INV-CQ8).
// - 받은 결과는 1분 동안 기억한다. 같은 검색어로 돌아오거나, 기억한 결과 안에서 이어 친 검색어로 좁힐 수 있으면 기다리지 않고 바로 보인다(INV-CQ10).
//   실패는 기억하지 않는다.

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

export function useCreatorSuggest(fetcher: SuggestFetcher = fetchCreatorSuggestions): {
  state: SuggestState;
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

  /** 기억한 결과로 지금 검색어의 결과를 바로 만든다 — 못 만들면 null */
  const fromCache = useCallback((query: string): readonly SuggestLine[] | null => {
    const now = Date.now();
    for (const [k, v] of cache.current) if (now - v.at >= SUGGEST_CACHE_TTL_MS) cache.current.delete(k);
    const exact = cache.current.get(suggestCacheKey(query));
    if (exact) return exact.items;
    for (const v of cache.current.values()) {
      const narrowed = narrowSuggestions(v.query, v.items, query);
      if (narrowed) return narrowed;
    }
    return null;
  }, []);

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
            if (seq.current === mine) setState({ status: "results", query, items });
          },
          () => {
            if (seq.current === mine) setState({ status: "error", query });
          },
        );
      }, SUGGEST_DEBOUNCE_MS);
    },
    [cancel, fetcher, fromCache],
  );

  useEffect(() => cancel, [cancel]);

  return { state, update, reset };
}
