import { bannerAltOk, bannerLinkKind, isBannerDate } from "@/entities/banner/model/banner-rules";
import { BANNER_MESSAGES } from "./banner-messages";

// 배너 입력 칸 검사 — 서버 저장 경로(save-banner)와 양식의 미리 검사가 같은 함수를 쓴다(docs/specs/banners.md INV-Y6·Y3·Y2).
// 다듬은(trim) 값을 받는다. 글 칸은 「그림 속 글자」 하나(INV-Y6). 이 파일은 서버 전용 모듈(그림 처리 등)을 끌고 오지 않는다 — 브라우저 번들에도 들어간다.

/** link null = 링크 없음(INV-Y3 — 선택 칸) */
export type BannerFields = { altText: string; link: string | null; startsOn: string; endsOn: string | null };

/** 틀린 칸과 그 문구, 맞으면 null. 칸 순서(그림 속 글자 → 누르면 가는 곳 → 시작 → 끝)대로 첫 문제를 돌려준다 */
export function bannerInputProblem(v: BannerFields): { field: string; message: string } | null {
  if (!bannerAltOk(v.altText)) return { field: "altText", message: BANNER_MESSAGES.alt };
  if (v.link !== null && bannerLinkKind(v.link) === null) return { field: "link", message: BANNER_MESSAGES.link };
  if (!isBannerDate(v.startsOn)) return { field: "startsOn", message: BANNER_MESSAGES.start };
  if (v.endsOn !== null && (!isBannerDate(v.endsOn) || v.endsOn < v.startsOn)) return { field: "endsOn", message: BANNER_MESSAGES.period };
  return null;
}
