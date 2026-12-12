"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { FOLLOWING_HREF } from "../model/app-menu";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, FOLLOW_ZONE_VISIBLE, type FollowZone, type FollowZoneItem } from "../model/follow-zone";
import { Icon } from "./app-icons";

// 사이드바 「팔로우한 크리에이터」 구역(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7, UX 명세 signed-in-shell 상태표, 시안 mockups/fan-sidebar-follow-20261212 A).
// 제목 줄 = 목록 화면 링크 + 오른쪽 꺾쇠(구역 닫기·열기). 줄 = 사진 28 + 이름. 앞 5명, 더 있으면 그 자리 「더보기」/「접기」(기억하지 않는다).
// 0명이면 「크리에이터 찾기」 한 줄, 읽기 실패면 제목 줄만(접힘 64 에서는 제목이 숨으므로 목록 화면으로 가는 하트 하나).
// 순서: 서버가 섞어 보낸 순서를 그린다 — 여기서 섞지 않는다. 다만 같은 화면(같은 경로)에서 다시 그려질 때(router.refresh — 팔로우·선물 취소 버튼 등)
// 서버가 새로 섞은 값이 와도, 사람이 같으면 아래쪽은 직전에 그린 순서를 지킨다. 위 고정 칸(fixed)은 늘 서버 순서(INV-FZ8 ②).
// 닫힘은 브라우저 저장소 키 하나에 "1" 만 기억하고, 첫 그림 전에 public/sidebar-boot.js 가 <html data-follow-closed> 를 단다(사이드바 접힘과 같은 방식).
// 접힌 사이드바(64)에서는 닫혀 있어도 사진 줄이 보이고 꺾쇠는 숨는다 — CSS(site-header.css 「팔로우 구역」).

const LIST_ID = "sb-follows";

export function FollowZoneSection({
  follows,
  current,
  onNavigate,
}: {
  follows: FollowZone;
  current?: string;
  /** 줄을 눌렀을 때(서랍 닫기 등) */
  onNavigate: () => void;
}) {
  const [closed, setClosedState] = useState(false);
  const [more, setMore] = useState(false);
  const pathname = usePathname();

  // 그리기 전 스크립트가 단 값을 읽어 꺾쇠 상태(aria-expanded)를 맞춘다
  useEffect(() => {
    setClosedState(document.documentElement.getAttribute(FOLLOW_ZONE_CLOSED_ATTR) === "1");
  }, []);

  const setClosed = useCallback((v: boolean) => {
    setClosedState(v);
    if (v) document.documentElement.setAttribute(FOLLOW_ZONE_CLOSED_ATTR, "1");
    else document.documentElement.removeAttribute(FOLLOW_ZONE_CLOSED_ATTR);
    try {
      if (v) localStorage.setItem(FOLLOW_ZONE_CLOSED_KEY, "1");
      else localStorage.removeItem(FOLLOW_ZONE_CLOSED_KEY);
    } catch {
      // 저장이 막힌 브라우저에서는 이번 화면에서만 유지한다
    }
  }, []);

  const here = current === FOLLOWING_HREF;
  const items = useStableOrder(follows, pathname);
  const shown = items ? (more ? items : items.slice(0, FOLLOW_ZONE_VISIBLE)) : [];
  const hasMore = items !== null && items.length > FOLLOW_ZONE_VISIBLE;

  return (
    <div className="fz">
      <div className="sb-group fz-head">
        <span className="sb-group-t">
          <Link className="fz-t" href={FOLLOWING_HREF} aria-current={here ? "page" : undefined} onClick={onNavigate}>
            팔로우한 크리에이터
          </Link>
        </span>
        {items ? (
          <button
            className="fz-tog"
            type="button"
            aria-label="팔로우한 크리에이터 목록"
            aria-expanded={!closed}
            aria-controls={LIST_ID}
            onClick={() => setClosed(!closed)}
          >
            {/* 방향은 CSS 가 html[data-follow-closed] 로 뒤집는다 — 그리기 전 스크립트가 단 값으로 첫 그림부터 맞다 */}
            <Icon name="chevron-up" />
          </button>
        ) : null}
      </div>
      {items ? (
        <ul id={LIST_ID} className="fz-list" aria-label="팔로우한 크리에이터">
          {items.length === 0 ? (
            <li>
              <Link href="/creators" data-tip="크리에이터 찾기" onClick={onNavigate}>
                <Icon name="search" />
                <span className="sb-label">크리에이터 찾기</span>
              </Link>
            </li>
          ) : (
            shown.map((c) => (
              <li key={c.id}>
                <Link className="fz-row" href={c.href} data-tip={c.name} title={c.name} aria-current={current === c.href ? "page" : undefined} onClick={onNavigate}>
                  <CreatorPhoto photoUrl={c.photoUrl} tone={c.faceTone} className="face fz-av" />
                  <span className="sb-label">{c.name}</span>
                </Link>
              </li>
            ))
          )}
          {hasMore ? (
            <li>
              <button className="fz-more" type="button" aria-expanded={more} data-tip={more ? "접기" : "더보기"} onClick={() => setMore(!more)}>
                <Icon name={more ? "chevron-up" : "chevron-down"} />
                <span className="sb-label">{more ? "접기" : "더보기"}</span>
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        // 읽기 실패: 펼침에서는 제목 줄이 목록 화면으로 가는 길이고, 접힘(64)에서는 제목이 숨으므로 하트 하나를 둔다(CSS 가 접힘에서만 보인다)
        <ul className="fz-list fz-fail">
          <li>
            <Link href={FOLLOWING_HREF} data-tip="팔로우한 크리에이터" aria-current={here ? "page" : undefined} onClick={onNavigate}>
              <Icon name="heart" />
              <span className="sb-label">팔로우한 크리에이터</span>
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}

/**
 * 같은 경로에서 다시 그려질 때 아래쪽(fixed 다음) 순서를 직전에 그린 대로 지킨다(INV-FZ8 ②).
 * 경로가 바뀌었거나 아래쪽 사람이 달라졌으면 받은 순서를 쓴다. 위 fixed 줄은 늘 받은 순서.
 */
function useStableOrder(follows: FollowZone, pathname: string): readonly FollowZoneItem[] | null {
  const last = useRef<{ pathname: string; rest: readonly string[] } | null>(null);
  const items = follows.status === "ok" ? follows.items : null;
  let ordered = items;
  if (items && follows.status === "ok") {
    const top = items.slice(0, follows.fixed);
    const rest = items.slice(follows.fixed);
    const prev = last.current;
    if (prev && prev.pathname === pathname && sameSet(prev.rest, rest.map((r) => r.id))) {
      const byId = new Map(rest.map((r) => [r.id, r]));
      ordered = [...top, ...prev.rest.map((id) => byId.get(id)!)];
    }
  }
  const restIds = ordered && follows.status === "ok" ? ordered.slice(follows.fixed).map((r) => r.id) : null;
  const restKey = restIds?.join(",") ?? "";
  const ok = restIds !== null;
  // 배열은 그릴 때마다 새로 만들어지므로 내용을 이은 글자(restKey)로 바뀜을 본다
  useEffect(() => {
    last.current = ok ? { pathname, rest: restKey ? restKey.split(",") : [] } : null;
  }, [pathname, restKey, ok]);
  return ordered;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((id) => s.has(id));
}
