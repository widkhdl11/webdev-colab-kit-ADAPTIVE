"use client";

import Link from "next/link";
import type { LegalDoc } from "../model/legal-doc";
import type { VersionedKind, VersionLink } from "../model/legal-versions";
import { DocPage } from "./doc-page";
import d from "./doc-page.module.css";
import s from "./policy-page.module.css";

// 버전이 있는 세 글(이용약관·개인정보처리방침·취소·환불 규정) 화면. 시안: docs/design/mockups/site/v26-terms/index.html
// 공통 틀(doc-page)에 세 글 탭 · 사실 한 줄(버전·시행일·운영) · 지난 버전 알림 · 버전 기록 · 고객센터 판을 끼운다.
// 왼쪽 따라오는 목차는 없앴다 — 모든 폭에서 위에 붙는 목차 줄(차이 목록 D1 ②).
// 클라이언트 부품이다 — 서버에서 만든 여러 자식 JSX 를 클라이언트 틀(DocPage)에 넘기면 정적 자식이 key 없는 배열로 바뀌어 경고가 난다(2026-10-23 화면 확인). 받는 값은 모두 데이터다.

const TABS: readonly (readonly [VersionedKind, string, string])[] = [
  ["terms", "/terms", "이용약관"],
  ["privacy", "/privacy", "개인정보처리방침"],
  ["refund", "/refund", "취소·환불 규정"],
];

type Props = { kind: VersionedKind; doc: LegalDoc; history: readonly VersionLink[] };

/** 시행 전 알림의 글 이름 — 「이 방침은 …부터 시행됩니다」 */
const DOC_NOUN: Readonly<Record<VersionedKind, string>> = { terms: "약관", privacy: "방침", refund: "규정" };

/** "2027-01-11" → "2027년 1월 11일". 날짜 모양이 아니면(출시 전 기재 등) 그대로 */
function koreanDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : ymd;
}

// 판 꼬리표 — 시행일이 지난 가장 최근 판 「지금 시행 중」, 시행일 전 판 「시행 예정」, 옛 판은 꼬리표 없음(상태는 legal-versions 의 versionStatuses).
// 「이전 버전입니다」 알림은 보고 있는 판이 옛 판일 때만 — 시행 중인 판으로 잇는다(최신 판이 시행 전이면 그 판이 최신 판이 아니다).
export function PolicyPage({ kind, doc, history }: Props) {
  const viewed = history.find((h) => h.viewed);
  const pastVersion = viewed?.status === "past";
  // 보고 있는 판이 시행 전(시행일이 오늘 서울 날짜보다 뒤 — resolveLegal 이 매 요청 versionStatuses 로 가른 값)이면 맨 위에 시행일 알림 한 줄.
  // 시행일 당일부터 그 판이 「지금 시행 중」이 되어 알림이 저절로 사라진다(2026-12-12 code-reviewer 지적 · 사용자 「추천대로」).
  const upcoming = viewed?.status === "upcoming" ? viewed : undefined;
  const nowVersion = history.find((h) => h.status === "now");
  const inForce = nowVersion ?? history.find((h) => h.current);

  return (
    <DocPage
      doc={doc}
      variant="policy"
      ask
      tabs={{ label: "약관과 정책", current: kind, items: TABS.map(([key, href, name]) => ({ key, href, name })) }}
      meta={
        <p className={s.facts}>
          {doc.facts.map(([k, v]) => (
            <span key={k}>
              {k} <strong>{v}</strong>
            </span>
          ))}
          <a href="#versions">버전 기록 보기</a>
        </p>
      }
      notice={
        upcoming ? (
          <p className={s.past} role="note" data-notice="upcoming">
            이 {DOC_NOUN[kind]}은 {koreanDate(upcoming.effective)}부터 시행됩니다.
            {nowVersion ? (
              <>
                {" "}
                지금 시행 중인 {DOC_NOUN[kind]}은 <Link href={nowVersion.href}>버전 {nowVersion.version}</Link>에서 볼 수 있습니다.
              </>
            ) : null}
          </p>
        ) : pastVersion ? (
          <p className={s.past} role="note" data-notice="past">
            {viewed?.neverInForce ? "시행되지 않은 버전입니다. 시행일 전에 더 새 버전이 먼저 시행됐습니다." : "이전 버전입니다."} 현재 시행 중인 내용은 <Link href={inForce?.href ?? "/"}>{inForce?.current ? "최신 버전" : `버전 ${inForce?.version ?? ""}`}</Link>에서 확인해 주세요.
          </p>
        ) : null
      }
      after={
        <section id="versions" className={d.art} aria-labelledby="versions-h">
          <h2 className={d.artT} id="versions-h">
            버전 기록
          </h2>
          <ul className={s.versions}>
            {history.map((v) => (
              <li key={v.version} className={s.version}>
                <span>
                  <Link href={v.href} aria-current={v.viewed ? "page" : undefined}>
                    버전 {v.version}
                  </Link>{" "}
                  <span className={d.sub}>
                    · 시행일 {v.effective}
                    {v.neverInForce ? " · 시행되지 않음" : ""}
                  </span>
                </span>
                {v.status === "now" ? <span className={s.nowTag}>지금 시행 중</span> : v.status === "upcoming" ? <span className={s.soonTag}>시행 예정</span> : null}
              </li>
            ))}
          </ul>
          {history.length === 1 ? <p className={s.note}>이전 버전이 없습니다.</p> : null}
        </section>
      }
    />
  );
}
