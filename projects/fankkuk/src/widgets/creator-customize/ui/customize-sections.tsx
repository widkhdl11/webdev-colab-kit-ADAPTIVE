import { canDownloadNotice } from "@/entities/creator/model/creator-handle";
import panel from "@/shared/ui/settings-panel.module.css";
import { NoticeSizes, type NoticeLinkPlace } from "./notice-sizes";
import s from "./creator-customize.module.css";

// 공지 이미지 다운로드 (스펙 creator-link INV-E10).
// 2026-11-14 사용자 결정 — 「꾸미기」 메뉴를 없애고 프로필 수정 「채널」 탭으로 옮겼다(DECISIONS 같은 날, UX 명세 creator-profile).
// 2026-12-06 v3(UX 명세 「2026-12-05 바뀌는 것 — v3」, 카드 fankkuk-20261205-11-d1): 링크 미리보기 이미지 고르기 구역을 없앴다 — 링크 미리보기는 늘 프로필 사진이다(INV-E10 S10b).
// 공지 이미지는 크기 하나를 골라 그 그림과 다운로드 · 링크 복사만 보인다(notice-sizes.tsx). 묶음 부제 문장은 뺐다 — 스토리 링크 스티커 안내만 세로를 골랐을 때 남는다.

export type NoticeSectionProps = {
  creatorId: string;
  verified: boolean;
  handle: string | null;
  /** 사이트 주소 — 공지 이미지 링크 복사에 붙인다 */
  siteOrigin: string;
  /** 못 받을 때 안내가 가리킬 곳 — 팬꾹 링크 판이 그려졌으면 「link」, 빠졌으면(링크용 아이디 없음) 「verify」 */
  linkPlace: NoticeLinkPlace;
};

export function NoticeSection(p: NoticeSectionProps) {
  return (
    // 2026-12-06 v4(design-rules 58절): 채널 탭의 카드 하나 「공지 이미지」 — 크기 고르기 · 그림 · 「다운로드」·「링크 복사」
    <section id="notice" className={`${panel.card} ${s.root}`} aria-labelledby="h-notice">
      <h2 className={panel.cardTitle} id="h-notice">
        공지 이미지
      </h2>
      <NoticeSizes creatorId={p.creatorId} ready={canDownloadNotice({ handle: p.handle, verified: p.verified })} verified={p.verified} siteOrigin={p.siteOrigin} linkPlace={p.linkPlace} />
    </section>
  );
}
