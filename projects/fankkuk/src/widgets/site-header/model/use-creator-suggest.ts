"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SUGGEST_DEBOUNCE_MS,
  suggestQueryOf,
  suggestQueryReady,
  suggestResponseSchema,
  type SuggestLine,
} from "@/entities/creator/model/creator-suggest";

// 상단 바 검색칸 자동완성의 읽기 상태(스펙 sidebar-follow-autocomplete INV-CQ3·CQ6·CQ7·CQ8).
// - 공백을 뺀 1자 이상이면 「불러오는 중」으로 바꾸고, 마지막 입력 250ms 뒤 한 번 부른다(그 사이 입력은 앞 예약을 지운다).
// - 요청마다 번호를 붙여 지금 검색어의 응답만 받는다 — 먼저 보낸 요청이 늦게 와도 버린다(INV-CQ7). 앞 요청은 취소도 한다.
// - 읽기 실패는 결과 없음과 다른 상태(error)다(INV-CQ8).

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
      // 기다리는 동안 앞 검색어의 결과를 남기지 않는다(INV-CQ7)
      setState({ status: "loading", query });
      const mine = seq.current;
      timer.current = setTimeout(() => {
        timer.current = null;
        const ctrl = new AbortController();
        inflight.current = ctrl;
        fetcher(query, ctrl.signal).then(
          (items) => {
            if (seq.current === mine) setState({ status: "results", query, items });
          },
          () => {
            if (seq.current === mine) setState({ status: "error", query });
          },
        );
      }, SUGGEST_DEBOUNCE_MS);
    },
    [cancel, fetcher],
  );

  useEffect(() => cancel, [cancel]);

  return { state, update, reset };
}
