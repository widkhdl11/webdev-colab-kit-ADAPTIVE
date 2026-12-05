"use client";

import { useState } from "react";
import { NOTICE_SIZES, noticeImagePath, type NoticeSize } from "@/entities/creator/model/link-images";
import { CopyButton } from "@/shared/ui/copy-button";
import s from "./creator-customize.module.css";

// 공지 이미지 받기 — 정사각 · 세로(스토리용) · 가로 세 크기(creator-link INV-E10).
// 2026-12-06 v3(시안 profile-edit-20261205-v3 .size-fold · .notice-row): 크기 하나를 고르면 그 크기의 그림 하나와 「다운로드」(채운 버튼) · 「링크 복사」.
// 세 크기를 늘 펼쳐 두지 않는다 — 한 번에 하나만 받는다(design-prompt 9-5). 고르기는 브라우저 기본 고르기 칸(select) — 시안의 펼침 목록과 같은 일을 하고 키보드·화면 낭독이 그대로 된다.
// 스토리 링크 스티커 안내는 세로를 골랐을 때만 보인다.
// 공지 이미지는 링크용 아이디가 있을 때만 만든다(채널 인증 여부는 보지 않는다 — canDownloadNotice) — 아니면 안내 한 줄, 그 속 링크는 같은 채널 탭의 링크 구역(링크 주소를 정하는 곳)으로 간다(INV-E5·E10).

const SIZE_NAMES: Readonly<Record<NoticeSize, string>> = { square: "정사각", story: "세로 · 스토리용", wide: "가로" };
const ORDER: readonly NoticeSize[] = ["square", "story", "wide"];

/** 링크 주소를 정하는 곳 — 같은 「채널」 탭 안.
 *  「link」: 팬꾹 링크 판(id=link). 「verify」: 링크용 아이디가 아직 없어 링크 판이 빠지고 본인 채널 인증 판(id=verify) 안 ① 팬꾹 링크 만들기가 대신 그려진 단계. */
export type NoticeLinkPlace = "link" | "verify";

const sizeText = (size: NoticeSize) => `${SIZE_NAMES[size]} · ${NOTICE_SIZES[size].width} × ${NOTICE_SIZES[size].height}`;

/** verified — 채널 인증을 마쳤는가. 인증 전에는 같은 탭의 「채널 인증 요청」이 채운 버튼이라 다운로드는 테두리 버튼(design-prompt 1-2 — 한 화면에 채운 버튼 하나) */
export function NoticeSizes({ creatorId, ready, verified, siteOrigin, linkPlace }: { creatorId: string; ready: boolean; verified: boolean; siteOrigin: string; linkPlace: NoticeLinkPlace }) {
  const [size, setSize] = useState<NoticeSize>("square");
  if (!ready)
    return linkPlace === "verify" ? (
      <p className={s.lock}>
        ‘<a href="#verify">본인 채널 인증</a>’에서 팬꾹 링크를 만들면 다운로드할 수 있습니다.
      </p>
    ) : (
      <p className={s.lock}>
        ‘<a href="#link">내 팬꾹 링크</a>’에서 링크 주소를 등록하면 다운로드할 수 있습니다.
      </p>
    );
  const path = noticeImagePath(creatorId, size);
  const { width, height } = NOTICE_SIZES[size];
  const name = SIZE_NAMES[size];
  return (
    <div className={s.notice}>
      <div className={s.sizeRow}>
        <label className={s.k} htmlFor="cz-size">
          크기
        </label>
        <select className={`field ${s.sizeSel}`} id="cz-size" value={size} onChange={(e) => setSize(e.currentTarget.value as NoticeSize)}>
          {ORDER.map((k) => (
            <option key={k} value={k}>
              {sizeText(k)}
            </option>
          ))}
        </select>
      </div>
      <div className={s.noticeRow}>
        {/* 고른 크기의 그림 — 비율대로 자리를 먼저 잡는다(늦게 그려져도 아래가 밀리지 않게) */}
        <div className={s.stage} data-notice-preview="" data-size={size}>
          <img src={path} alt={`${name} 공지 이미지 미리보기`} width={width} height={height} loading="lazy" />
        </div>
        <div className={s.noticeSide}>
          {size === "story" ? <p className={s.sub}>스토리에서는 이미지 속 주소를 누를 수 없으니 링크 스티커를 추가해 주세요.</p> : null}
          <div className={s.szBtns}>
            <a className={verified ? "btn btn--sm" : "btn btn--line btn--sm"} href={noticeImagePath(creatorId, size, { download: true })} download={`fankkuk-notice-${size}.png`} aria-label={`${name} 공지 이미지 다운로드`}>
              다운로드
            </a>
            <CopyButton
              className="btn btn--line btn--sm"
              text={`${siteOrigin}${path}`}
              label="링크 복사"
              ariaLabel={`${name} 공지 이미지 링크 복사`}
              copiedMessage={`‘${name}’ 이미지 링크가 복사되었습니다.`}
              failedMessage="링크를 복사하지 못했습니다. 이미지를 다운로드해 주세요."
            />
          </div>
        </div>
      </div>
    </div>
  );
}
