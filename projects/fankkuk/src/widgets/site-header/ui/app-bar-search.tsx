"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { queryMatchRange, subLineKind, SUGGEST_QUERY_MAX, type SuggestLine } from "@/entities/creator/model/creator-suggest";
import { ChannelVerifiedMark } from "@/entities/creator/ui/channel-badge-icon";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { useCreatorSuggest, type SuggestDirectoryFetcher, type SuggestFetcher } from "../model/use-creator-suggest";
import { Icon } from "./app-icons";

// 로그인 뒤 상단 바 검색칸 + 크리에이터 자동완성(스펙 sidebar-follow-autocomplete INV-CQ1~CQ9, UX 명세 signed-in-shell 「상단 바 검색창 자동완성」, 시안 mockups/fan-sidebar-follow-20261212 A).
// 입력칸은 combobox, 목록은 listbox, 고른 줄은 aria-activedescendant. ↑↓ 로 고르고(끝에서 처음으로 돈다) Enter 로 간다. 고른 줄 없이 Enter = 지금처럼 /creators?q= (빈 채로면 찾기 목록 전체).
// Esc 는 목록만 닫는다(글자는 남는다). 목록 줄 = 사진 32 + 이름(맞은 글자 굵게) + 인증 표시(찾기 카드와 같은 표시) + 작은 줄(로마자 이름으로 맞았으면 로마자, 아니면 태그).
// 마지막 줄은 늘 「‘q’ 검색」(→ /creators?q=). 불러오는 중 · 결과 없음 · 읽기 실패는 서로 다른 모양이다(INV-CQ7·CQ8).
// 768 이하는 상단 바의 돋보기 버튼이 이 칸을 검색 줄(← · 입력칸 · ✕)로 연다(mobileOpen) — CSS(site-header.css 「자동완성」).
// 손님 첫 화면·크리에이터 찾기 화면·선물 보내기 이름 검색에는 붙이지 않는다(INV-CQ9) — 이 부품은 로그인 뒤 상단 바에만 있다.

const LIST_ID = "app-bar-ac";
const optionId = (i: number) => `app-bar-ac-o${i}`;

/** 맞은 글자를 굵게 — 맞지 않으면 글자 그대로 */
function Marked({ text, query }: { text: string; query: string }): ReactNode {
  const r = queryMatchRange(text, query);
  if (!r) return text;
  return (
    <>
      {text.slice(0, r[0])}
      <b>{text.slice(r[0], r[1])}</b>
      {text.slice(r[1])}
    </>
  );
}

/** 이름 아래 작은 줄 — 이름이 아니라 로마자 이름으로 맞았으면 로마자, 아니면 태그(맞은 태그의 글자 굵게). 둘 다 없으면 없다 */
function SubLine({ c, query }: { c: SuggestLine; query: string }): ReactNode {
  const kind = subLineKind(c, query);
  if (kind === "alias") return <Marked text={c.alias} query={query} />;
  if (kind === "none") return null;
  return c.tags.map((t, i) => (
    <span key={`${i}-${t}`}>
      {i > 0 ? " " : null}#<Marked text={t} query={query} />
    </span>
  ));
}

export function AppBarSearch({
  mobileOpen,
  onMobileClose,
  fetcher,
  directoryFetcher,
}: {
  /** 768 이하에서 상단 바가 검색 줄로 바뀌어 있는가 */
  mobileOpen: boolean;
  onMobileClose: () => void;
  /** 시험이 넣는 읽기 함수(기본: /api/creators/suggest) */
  fetcher?: SuggestFetcher;
  /** 시험이 넣는 찾기 목록 읽기 함수(기본: /api/creators/suggest/directory, null 이면 받지 않음 — INV-CQ11) */
  directoryFetcher?: SuggestDirectoryFetcher | null;
}) {
  const router = useRouter();
  const { state, prefetch, update, reset } = useCreatorSuggest(fetcher, directoryFetcher);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  // 휴대폰 검색 줄을 열면 입력칸에 초점
  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus();
  }, [mobileOpen]);

  const query = state.status === "idle" ? "" : state.query;
  const items = state.status === "results" ? state.items : [];
  // 고를 수 있는 줄: 결과 줄들 + 마지막 「‘q’ 검색」(불러오는 중에는 없다)
  const searchAllIndex = state.status === "results" || state.status === "error" ? items.length : -1;
  const optionCount = searchAllIndex >= 0 ? searchAllIndex + 1 : 0;
  const listShown = open && state.status !== "idle";
  const searchAllHref = `/creators?q=${encodeURIComponent(query)}`;

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    if (mobileOpen) onMobileClose();
    router.push(href);
  };

  const choose = (i: number) => {
    if (i === searchAllIndex) go(searchAllHref);
    else if (items[i]) go(items[i].href);
  };

  const clear = () => {
    setValue("");
    setActive(-1);
    reset();
    inputRef.current?.focus();
  };

  const closeMobile = () => {
    setValue("");
    setActive(-1);
    setOpen(false);
    reset();
    onMobileClose();
  };

  return (
    <div className="ab-search">
      <form className="ab-sform" role="search" action="/creators">
        <button className="ab-sback" type="button" aria-label="검색 닫기" onClick={closeMobile}>
          <Icon name="arrow-left" />
        </button>
        <Icon name="search" className="ab-sico" />
        <label className="sr-only" htmlFor="app-bar-q">
          크리에이터 검색
        </label>
        <input
          ref={inputRef}
          id="app-bar-q"
          type="search"
          name="q"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listShown}
          aria-controls={LIST_ID}
          aria-activedescendant={listShown && active >= 0 && active < optionCount ? optionId(active) : undefined}
          placeholder="크리에이터 검색"
          autoComplete="off"
          maxLength={SUGGEST_QUERY_MAX}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setActive(-1);
            setOpen(true);
            update(e.target.value);
          }}
          onFocus={() => {
            setOpen(true);
            prefetch();
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              if (optionCount === 0) return;
              setActive((a) => (e.key === "ArrowDown" ? (a + 1) % optionCount : (a - 1 + optionCount) % optionCount));
            } else if (e.key === "Enter") {
              // 고른 줄이 있으면 그 줄로, 없으면 폼 그대로(/creators?q=)
              if (listShown && active >= 0 && active < optionCount) {
                e.preventDefault();
                choose(active);
              }
            } else if (e.key === "Escape") {
              if (listShown) {
                e.preventDefault();
                setOpen(false);
                setActive(-1);
              } else if (mobileOpen) closeMobile();
            }
          }}
        />
        {value ? (
          <button className="ab-sx" type="button" aria-label="입력 지우기" onClick={clear}>
            <Icon name="x" />
          </button>
        ) : null}
      </form>
      {listShown ? (
        // 목록을 누르는 동안 입력칸 초점이 빠지지 않게(빠지면 목록이 닫힌다)
        <div className="ab-ac" onMouseDown={(e) => e.preventDefault()}>
          {state.status === "loading" ? (
            <p className="ab-ac-msg" role="status">
              찾는 중입니다
            </p>
          ) : null}
          {state.status === "results" && items.length === 0 ? (
            <p className="ab-ac-msg" role="status">
              ‘{query}’에 맞는 크리에이터가 없습니다
            </p>
          ) : null}
          <ul id={LIST_ID} role="listbox" aria-label="크리에이터 자동완성" aria-busy={state.status === "loading" ? true : undefined}>
            {state.status === "loading"
              ? [0, 1, 2].map((i) => (
                  <li key={i} role="presentation" className="ab-ac-sk">
                    <i />
                    <i />
                  </li>
                ))
              : null}
            {items.map((c, i) => (
              <li
                key={c.id}
                id={optionId(i)}
                role="option"
                aria-selected={active === i}
                className="ab-ac-opt"
                onClick={() => choose(i)}
                onMouseMove={() => setActive(i)}
              >
                <CreatorPhoto photoUrl={c.photoUrl} tone={c.faceTone} className="face ab-ac-av" />
                <span className="ab-ac-t">
                  <span className="ab-ac-n" title={c.name}>
                    <span className="ab-ac-name">
                      <Marked text={c.name} query={query} />
                    </span>
                    {c.verified ? <ChannelVerifiedMark className="ab-ac-mark" /> : null}
                  </span>
                  <span className="ab-ac-s">
                    <SubLine c={c} query={query} />
                  </span>
                </span>
              </li>
            ))}
            {searchAllIndex >= 0 ? (
              <li
                id={optionId(searchAllIndex)}
                role="option"
                aria-selected={active === searchAllIndex}
                className="ab-ac-opt ab-ac-all"
                onClick={() => choose(searchAllIndex)}
                onMouseMove={() => setActive(searchAllIndex)}
              >
                <span className="ab-ac-ico">
                  <Icon name="search" />
                </span>
                <span className="ab-ac-t">
                  <span className="ab-ac-n">‘{query}’ 검색</span>
                </span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
