"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FOLLOW_ZONE_MAX } from "@/entities/creator/model/follow-order";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { FOLLOW_ZONE_VISIBLE, type FanZone } from "../model/follow-zone";
import { Icon } from "./app-icons";
import { useStableOrder, useZoneClosed } from "./follow-zone";

// 크리에이터 사이드바 「나를 팔로우한 팬」 구역(스펙 sidebar-follow-autocomplete INV-FF2~FF6, UX 명세 signed-in-shell 2단계 상태표, 시안 CA-3).
// 팬 구역(follow-zone.tsx)과 같은 틀 — 제목 줄 + 꺾쇠(닫기·열기, 같은 저장 키) · 앞 5명 · 「더보기」(최대 10명) · 같은 화면 순서 유지.
// 다른 점: 제목은 글자뿐(전체 목록 화면이 없다), 팬 줄은 누를 수 없다(팬별 화면이 생기면 링크를 붙일 자리 — INV-FF5),
// 사진이 없거나 공개 시행일 전(DB 가 비워 보낸다)이면 사이트 기본 그림, 0명이면 「내 팬꾹 링크 복사」 한 줄(그 자리에서 복사).
// 읽기 실패면 제목 줄만(0명 모양으로 바꾸지 않는다 — INV-FF6).

const LIST_ID = "sb-fans";
const TITLE = "나를 팔로우한 팬";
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
}: {
  fans: FanZone;
  /** 「내 팬꾹」 공개 페이지 경로 — 0명일 때 복사할 주소. 공개 페이지가 없으면 null(복사 줄 없음) */
  pageHref: string | null;
  /** 사이드바가 접힘(64)인지 — 접힘에서는 이름 말풍선(data-tip)이 있으므로 브라우저 기본 말풍선(title)을 달지 않는다 */
  railed?: boolean;
}) {
  const [closed, setClosed] = useZoneClosed();
  const [more, setMore] = useState(false);
  const pathname = usePathname();
  const items = useStableOrder(fans.status === "ok" ? { items: fans.items } : null, pathname);
  // 펼쳐도 FOLLOW_ZONE_MAX 명까지(DB 도 그만큼만 돌려준다 — INV-FF4). 「전체 보기」 줄은 없다
  const shown = items ? items.slice(0, more ? FOLLOW_ZONE_MAX : FOLLOW_ZONE_VISIBLE) : [];
  const hasMore = items !== null && items.length > FOLLOW_ZONE_VISIBLE;
  const hasList = items !== null && (items.length > 0 || pageHref !== null);

  return (
    <div className="fz">
      <div className="sb-group fz-head">
        <span className="sb-group-t">
          <span className="fz-t">{TITLE}</span>
        </span>
        {hasList ? (
          <button className="fz-tog" type="button" aria-label={`${TITLE} 목록`} aria-expanded={!closed} aria-controls={LIST_ID} onClick={() => setClosed(!closed)}>
            {/* 방향은 CSS 가 html[data-follow-closed] 로 뒤집는다 */}
            <Icon name="chevron-up" />
          </button>
        ) : null}
      </div>
      {hasList ? (
        <ul id={LIST_ID} className="fz-list" aria-label={TITLE}>
          {items.length === 0 && pageHref !== null ? (
            <li>
              <CopyPageLink href={pageHref} />
            </li>
          ) : (
            shown.map((f) => (
              <li key={f.id}>
                <span className="fz-row fz-fan" data-tip={f.name} title={railed ? undefined : f.name}>
                  {f.photoUrl ? (
                    <img className="face fz-av fz-photo" src={f.photoUrl} alt="" aria-hidden="true" width={240} height={240} />
                  ) : (
                    <FaceAvatar className="face fz-av" />
                  )}
                  <span className="sb-label">{f.name}</span>
                </span>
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
