"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { FOLLOWING_HREF } from "../model/app-menu";
import { FOLLOW_ZONE_CLOSED_ATTR, FOLLOW_ZONE_CLOSED_KEY, FOLLOW_ZONE_VISIBLE, type FollowZone } from "../model/follow-zone";
import { Icon } from "./app-icons";

// 사이드바 「팔로우한 크리에이터」 구역(스펙 sidebar-follow-autocomplete INV-FZ3·FZ4·FZ7, UX 명세 signed-in-shell 상태표, 시안 mockups/fan-sidebar-follow-20261212 A).
// 제목 줄 = 목록 화면 링크 + 오른쪽 꺾쇠(구역 닫기·열기). 줄 = 사진 28 + 이름. 앞 5명, 더 있으면 그 자리 「더보기」/「접기」(기억하지 않는다).
// 0명이면 「크리에이터 찾기」 한 줄, 읽기 실패면 제목 줄만. 순서는 서버가 정해 넘긴 그대로 그린다 — 여기서 섞거나 다시 세우지 않는다(INV-FZ8 ②).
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
  const items = follows.status === "ok" ? follows.items : null;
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
            <Icon name={closed ? "chevron-down" : "chevron-up"} />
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
      ) : null}
    </div>
  );
}
