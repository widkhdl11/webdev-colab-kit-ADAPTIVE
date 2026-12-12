"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { creatorFanHref, FOLLOWER_LIST_HREF } from "@/entities/fan/model/creator-fan-profile";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { zoneSlice, type FanZone } from "../model/follow-zone";
import { Icon } from "./app-icons";
import { useStableOrder, useZoneClosed, ZoneMoreRow } from "./follow-zone";

// 크리에이터 사이드바 「나를 팔로우한 팬」 구역(스펙 sidebar-follow-autocomplete INV-FF2~FF6, creator-fan-profile INV-CP6, UX 명세 signed-in-shell 2단계 상태표, 시안 CA-3 · creator-fan-page-20261212).
// 팬 구역(follow-zone.tsx)과 같은 틀 — 제목 줄(팔로워 전체 목록 링크) + 꺾쇠(닫기·열기, 같은 저장 키) · 앞 5명 · 「더보기」(최대 10명) · 같은 화면 순서 유지.
// 팬 줄은 그 팬의 공개 프로필 화면 링크, 구역 끝 「전체 보기」는 팔로워 수와 관계없이 늘 있다(INV-FF5 개정 · CP6 — 10명 밖의 팬에게 가는 길).
// 사진이 없거나 공개 시행일 전(DB 가 비워 보낸다)이면 사이트 기본 그림, 0명이면 「내 팬꾹 링크 복사」 한 줄(그 자리에서 복사) 다음에 「전체 보기」.
// 「전체 보기」 줄은 목록 밖에 따로 두어 구역을 닫아도 보인다(CP6 「늘 보인다」).
// 읽기 실패면 제목 줄만(0명 모양으로 바꾸지 않는다 — INV-FF6). 접힘(64)에서는 제목 줄이 숨으므로 그때만 보이는 「전체 보기」 줄이 목록으로 가는 길이다.

const LIST_ID = "sb-fans";
const TITLE = "나를 팔로우한 팬";
const ALL = "전체 보기";
const COPIED = "링크를 복사했습니다.";
const COPY_FAILED = "링크를 복사하지 못했습니다.";
/**
 * 결과 줄을 비운 뒤 다시 채우기까지의 틈(ms) — 같은 문구를 두 번 넣으면 글자가 바뀌지 않아 화면 낭독기가 다시 읽지 않는다.
 * 비운 상태가 한 번 그려진 뒤 채워야 하므로 짧은 틈을 둔다(ui-reviewer 2026-12-12).
 */
export const COPY_ANNOUNCE_GAP_MS = 100;

export function FanZoneSection({
  fans,
  pageHref,
  railed = false,
  current,
  onNavigate,
  viewerId,
}: {
  fans: FanZone;
  /** 「내 팬꾹」 공개 페이지 경로 — 0명일 때 복사할 주소. 공개 페이지가 없으면 null(복사 줄 없음) */
  pageHref: string | null;
  /** 사이드바가 접힘(64)인지 — 접힘에서는 이름 말풍선(data-tip)이 있으므로 브라우저 기본 말풍선(title)을 달지 않는다 */
  railed?: boolean;
  /** 지금 화면 경로 — 보고 있는 팬의 줄·「전체 보기」에 현재 위치 표시 */
  current?: string;
  /** 줄을 눌렀을 때(서랍 닫기 등) */
  onNavigate: () => void;
  /** 로그인한 계정 id — 직전에 그린 구역 기억의 키(다른 계정 목록이 실리지 않게, INV-FZ1 · FZ6). 없으면 기억을 쓰지 않는다 */
  viewerId?: string;
}) {
  const [closed, setClosed] = useZoneClosed();
  const [more, setMore] = useState(false);
  const items = useStableOrder(fans.status === "ok" ? { items: fans.items } : null, "fans", viewerId);
  // 펼쳐도 FOLLOW_ZONE_MAX 명까지(DB 도 그만큼만 돌려준다 — INV-FF4). 나머지는 「전체 보기」로(INV-CP6)
  const { shown, hasMore } = zoneSlice(items, more);
  const cur = (href: string) => (current === href ? "page" : undefined);
  const allRow = (
    <li>
      <Link href={FOLLOWER_LIST_HREF} data-tip={ALL} aria-current={cur(FOLLOWER_LIST_HREF)} onClick={onNavigate}>
        <Icon name="layout-grid" />
        <span className="sb-label">{ALL}</span>
      </Link>
    </li>
  );

  return (
    <div className="fz">
      <div className="sb-group fz-head">
        <span className="sb-group-t">
          <Link className="fz-t" href={FOLLOWER_LIST_HREF} onClick={onNavigate}>
            {TITLE}
          </Link>
        </span>
        {items ? (
          <button className="fz-tog" type="button" aria-label={`${TITLE} 목록`} aria-expanded={!closed} aria-controls={LIST_ID} onClick={() => setClosed(!closed)}>
            {/* 방향은 CSS 가 html[data-follow-closed] 로 뒤집는다 */}
            <Icon name="chevron-up" />
          </button>
        ) : null}
      </div>
      {items ? (
        <ul id={LIST_ID} className="fz-list" aria-label={TITLE}>
          {items.length === 0 ? (
            pageHref !== null ? (
              <li>
                <CopyPageLink href={pageHref} />
              </li>
            ) : null
          ) : (
            shown.map((f) => {
              const href = creatorFanHref(f.id);
              return (
                <li key={f.id}>
                  <Link className="fz-row" href={href} data-tip={f.name} title={railed ? undefined : f.name} aria-current={cur(href)} onClick={onNavigate}>
                    {f.photoUrl ? (
                      <img className="face fz-av fz-photo" src={f.photoUrl} alt="" aria-hidden="true" width={240} height={240} />
                    ) : (
                      <FaceAvatar className="face fz-av" />
                    )}
                    <span className="sb-label">{f.name}</span>
                  </Link>
                </li>
              );
            })
          )}
          {hasMore ? <ZoneMoreRow more={more} onToggle={() => setMore(!more)} /> : null}
        </ul>
      ) : null}
      {items ? (
        // 「전체 보기」는 목록(ul.fz-list) 밖 — 꺾쇠로 구역을 닫아 목록이 숨어도 이 줄은 남는다(INV-CP6 · FF5 「늘 보인다」)
        <ul className="fz-all">{allRow}</ul>
      ) : (
        // 읽기 실패: 펼침·서랍에서는 제목 줄이 목록으로 가는 길이고, 접힘(64)에서는 제목이 숨으므로 「전체 보기」 줄을 둔다(CSS 가 접힘에서만 보인다)
        <ul className="fz-list fz-fail">{allRow}</ul>
      )}
    </div>
  );
}

/** 0명일 때 한 줄 — 누르면 내 팬꾹 주소(이 사이트 주소 + 공개 페이지 경로)를 복사하고 결과를 그 아래 한 줄로 알린다 */
function CopyPageLink({ href }: { href: string }) {
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // 누를 때마다 결과 줄을 비웠다가 다시 채운다 — 두 번째 눌러도 낭독기가 다시 읽는다
  const announce = (text: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(text), COPY_ANNOUNCE_GAP_MS);
  };
  const copy = () => {
    setMessage("");
    // http 주소·오래된 브라우저에는 navigator.clipboard 자체가 없다
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      announce(COPY_FAILED);
      return;
    }
    navigator.clipboard.writeText(`${window.location.origin}${href}`).then(
      () => announce(COPIED),
      () => announce(COPY_FAILED),
    );
  };
  return (
    <>
      <button className="fz-more fz-copy" type="button" data-tip="내 팬꾹 링크 복사" onClick={copy}>
        <Icon name="link" />
        <span className="sb-label">내 팬꾹 링크 복사</span>
      </button>
      <p className="fz-note" role="status">
        {message}
      </p>
    </>
  );
}
