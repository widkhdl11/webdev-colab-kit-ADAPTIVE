"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { FOLLOWING_HREF } from "../model/app-menu";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, followZoneShown, keepFollowOrder, zoneSlice, type FollowOrderMemory, type FollowZone } from "../model/follow-zone";
import { Icon } from "./app-icons";

// 사이드바 「팔로우한 크리에이터」 구역(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7, UX 명세 signed-in-shell 상태표, 시안 mockups/fan-sidebar-follow-20261212 A).
// 제목 줄 = 목록 화면 링크 + 오른쪽 꺾쇠(구역 닫기·열기). 줄 = 사진 28 + 이름. 앞 5명, 더 있으면 그 자리 「더보기」/「접기」(펼쳐도 최대 10명, 기억하지 않는다).
// 0명이면 구역을 그리지 않고(앞 구분선도 — app-sidebar 가 followZoneShown 으로 가른다), 읽기 실패면 제목 줄만(접힘 64 에서는 제목이 숨으므로 목록 화면으로 가는 하트 하나).
// 순서: 서버가 섞어 보낸 순서를 그린다 — 여기서 섞지 않는다. 다만 같은 화면(같은 경로)에서 다시 그려질 때(router.refresh — 팔로우·선물 취소 버튼 등)
// 서버가 새로 섞은 값이 와도, 사람이 같으면 아래쪽은 직전에 그린 순서를 지킨다. 위 고정 칸(fixed)은 늘 서버 순서(INV-FZ8 ②).
// 닫힘은 브라우저 저장소 키 하나에 "1" 만 기억하고, 첫 그림 전에 public/sidebar-boot.js 가 <html data-follow-closed> 를 단다(사이드바 접힘과 같은 방식).
// 접힌 사이드바(64)에서는 닫혀 있어도 사진 줄이 보이고 꺾쇠는 숨는다 — CSS(site-header.css 「팔로우 구역」).

const LIST_ID = "sb-follows";

export function FollowZoneSection({
  follows,
  railed = false,
  current,
  onNavigate,
  viewerId,
}: {
  follows: FollowZone;
  /** 사이드바가 접힘(64)인지 — 접힘에서는 이름 말풍선(data-tip)이 있으므로 브라우저 기본 말풍선(title)을 달지 않는다(둘이 겹친다) */
  railed?: boolean;
  current?: string;
  /** 줄을 눌렀을 때(서랍 닫기 등) */
  onNavigate: () => void;
  /** 로그인한 계정 id — 직전에 그린 구역 기억의 키(다른 계정 목록이 실리지 않게, INV-FZ1 · FZ6). 없으면 기억을 쓰지 않는다 */
  viewerId?: string;
}) {
  const [closed, setClosed] = useZoneClosed();
  const [more, setMore] = useState(false);

  const here = current === FOLLOWING_HREF;
  const items = useStableOrder(follows.status === "ok" ? follows : null, "following", viewerId);
  // 펼쳐도 FOLLOW_ZONE_MAX 명까지(서버도 그만큼만 읽는다 — INV-FZ3). 전원은 구역 제목 링크(팔로우 목록 화면)로 — 「전체 보기」 줄은 따로 두지 않는다
  const { shown, hasMore } = zoneSlice(items, more);

  // 0명 — 큰 메뉴의 「크리에이터 찾기」 줄이 같은 일을 하므로 구역을 그리지 않는다(INV-FZ3)
  if (!followZoneShown(follows)) return null;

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
          {shown.map((c) => (
            <li key={c.id}>
              <Link className="fz-row" href={c.href} data-tip={c.name} title={railed ? undefined : c.name} aria-current={current === c.href ? "page" : undefined} onClick={onNavigate}>
                <CreatorPhoto photoUrl={c.photoUrl} tone={c.faceTone} className="face fz-av" />
                <span className="sb-label">{c.name}</span>
              </Link>
            </li>
          ))}
          {hasMore ? <ZoneMoreRow more={more} onToggle={() => setMore(!more)} /> : null}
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

/** 「더보기」/「접기」 줄 — 메뉴 칸과 같은 모양의 버튼. 같은 자리에서 펼치고 접는다(INV-FZ3 · FF4, 팬·크리에이터 구역이 같이 쓴다) */
export function ZoneMoreRow({ more, onToggle }: { more: boolean; onToggle: () => void }) {
  return (
    <li>
      <button className="fz-more" type="button" aria-expanded={more} data-tip={more ? "접기" : "더보기"} onClick={onToggle}>
        <Icon name={more ? "chevron-up" : "chevron-down"} />
        <span className="sb-label">{more ? "접기" : "더보기"}</span>
      </button>
    </li>
  );
}

/**
 * 구역 닫힘 — 브라우저 저장소 키 하나에 "1" 만(INV-FZ4 · FF6). 팬 구역과 「나를 팔로우한 팬」 구역이 같은 키를 쓴다(한 브라우저에 구역 닫힘 하나).
 * 첫 그림 전에 public/sidebar-boot.js 가 단 <html> 속성을 읽어 꺾쇠 상태(aria-expanded)를 맞춘다.
 */
export function useZoneClosed(): readonly [boolean, (v: boolean) => void] {
  const [closed, setClosedState] = useState(false);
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
  return [closed, setClosed] as const;
}

/**
 * 계정·구역별 직전에 그린 구역 줄 — 모듈 변수라 새로 고침 없는 화면 이동으로 사이드바가 다시 그려져도 남고,
 * 페이지를 새로 불러오면 비어 서버 값을 쓴다(INV-FZ8 ② · FF3, S22). 브라우저 저장소에는 넣지 않는다(INV-FF6).
 * 키에 계정 id 를 넣는다 — 다른 계정으로 로그인하면 앞 사람의 목록이 그 사람 화면에 실리지 않게(INV-FZ1 · FZ6).
 */
const lastDrawn = new Map<string, FollowOrderMemory<{ id: string }>>();
export type StableOrderZone = "following" | "fans";

/** 시험용 — 페이지를 새로 불러온 상태(기억 없음)로 되돌린다 */
export function forgetStableOrders(): void {
  lastDrawn.clear();
}

/**
 * 순서 판단은 model 의 keepFollowOrder(순수 함수) — 여기서는 직전에 그린 값을 계정·구역별로 기억만 한다.
 * 읽기 실패(null)면 null(INV-FZ7 · FF6 모양 그대로, 기억도 지우지 않는다). 계정 id 를 모르면 기억을 쓰지 않는다.
 */
export function useStableOrder<T extends { id: string }>(
  zone: { fixed?: number; items: readonly T[] } | null,
  which: StableOrderZone,
  viewerId: string | undefined,
): readonly T[] | null {
  const key = viewerId ? `${which}:${viewerId}` : null;
  const prev = key ? ((lastDrawn.get(key) as FollowOrderMemory<T> | undefined) ?? null) : null;
  const result = zone ? keepFollowOrder(zone.items, zone.fixed ?? 0, prev) : null;
  const memory = result?.memory ?? null;
  useEffect(() => {
    if (key && memory) lastDrawn.set(key, memory);
  }, [key, memory]);
  return result ? result.items : null;
}
