import Link from "next/link";
import type { ReactNode } from "react";
import { NO_CARD_LOOK, type CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { CreatorCardActions, CreatorCardFoot, CreatorCardHead, CreatorCardLine, creatorCardClass } from "@/entities/creator/ui/creator-card-head";
import { INTAKE_LIMIT_TEXT, PARCEL_TIER_GUIDE } from "@/entities/parcel/model/size-tier";
import { lowestPriceKrw, PRICED_TIERS, type PublicPriceTable } from "@/entities/payment/model/price-table";
import { PROMISE } from "@/shared/config/site-copy";
import type { StatusTone } from "@/shared/ui/status-tone";
import { noticeBoard, type BoardNotice } from "../model/notice-board";
import { CardRowScroller } from "./card-row-scroller";
import s from "./front.module.css";
import h from "./home.module.css";

// 홈 칸(design-rules 16절, 시안 docs/design/mockups/site/v27-home-airy/ · 로그인 전 모양은 v29-landing-fix/). 로그인 전 첫 화면(landing-page)과 로그인한 홈(member-home)이
// 같이 쓰는 칸 부품 — 두 화면이 같은 부품을 써야 모양이 어긋나지 않는다.
// ② 광고 배너는 스펙 승인 뒤에 만든다(DECISIONS 2026-10-18) — 그때까지 칸을 두지 않는다.
// 약속 문장은 shared/config/site-copy 의 고정 문구를 그대로 읽는다. 요금 숫자는 결제와 같은 DB 요금표(라우트가 읽어 넘긴다).

/** ① 바로가기 한 칸. note = 그림 아래 작은 글 */
export type FrontTile = { href: string; label: string; note: string; icon: string };

/** ① 로그인 전 바로가기 넷(용어집 12절) */
export function guestTiles(prices: PublicPriceTable): FrontTile[] {
  return [
    { href: "/gifts/new", label: "선물 보내기", note: "상자별 팬꾹 주소 안내", icon: "icon-gift" },
    { href: "/creators", label: "크리에이터 찾기", note: "확인된 채널 먼저", icon: "icon-find" },
    { href: "#price", label: "요금 안내", note: `검수 포함 ${lowestPriceKrw(prices).toLocaleString("ko-KR")}원부터`, icon: "icon-fee" },
    { href: "/faq", label: "자주 묻는 질문", note: "이용 방법·요금·배송", icon: "icon-help" },
  ];
}

/** 진행 상태 뱃지 — 색만이 아니라 점 + 글자(35절). 색 갈래는 각 도메인이 정한 tone 그대로 */
export function StatusBadge({ tone, text }: { tone: StatusTone; text: string }) {
  return (
    <span className={`tag tag--dot ${h.stt}`} data-tone={tone}>
      {text}
    </span>
  );
}

/** ③ 4단계 — 로그인 전 첫 화면(landing-page 의 가로 흐름)도 같은 문구를 읽는다 */
export const STEPS = [
  { icon: "icon-gift", num: "1. 등록", title: "선물 등록·결제", body: "결제 후 상자별 팬꾹 주소가 발급됩니다. 승인 전에는 ‘먼저 보내기’로 주소를 확인할 수 있습니다." },
  { icon: "icon-approve", num: "2. 승인", title: "크리에이터 승인", body: PROMISE.approval },
  { icon: "icon-inspect", num: "3. 검수", title: "팬꾹 검수", body: `팬이 보낸 모든 상자를 검사하고, ${PROMISE.inspectionOpen}` },
  { icon: "icon-truck", num: "4. 배송", title: "크리에이터에게 배송", body: "승인과 검수가 완료된 선물을 출고합니다." },
] as const;

/** 구역 머리 — 제목 왼쪽 + 「모두 보기」 링크 오른쪽(767 이하는 목록 아래 오른쪽) */
/** aside — 제목 바로 오른쪽에 붙는 것(메인 크리에이터 구역의 탭). 없으면 제목만 */
/** focusableHeading — 코드가 제목으로 초점을 옮길 수 있게(tabIndex -1, Tab 순서에는 들지 않는다). 카드가 빠져 초점이 갈 곳을 잃을 때 */
export function SlotSection({ id, title, meta, more, aside, focusableHeading = false, children }: { id: string; title: string; meta?: string; more?: { href: string; label: string }; aside?: ReactNode; focusableHeading?: boolean; children: ReactNode }) {
  const heading = (
    <h2 id={`${id}-title`} tabIndex={focusableHeading ? -1 : undefined}>
      {title}
      {meta ? <span className={s.slotMeta}>{meta}</span> : null}
    </h2>
  );
  return (
    <section className={s.slot} aria-labelledby={`${id}-title`}>
      <div className={`head-row ${s.slotHead}`}>
        {aside ? (
          <div className={s.slotHeadL}>
            {heading}
            {aside}
          </div>
        ) : (
          heading
        )}
        {more ? (
          <Link className={`more-link ${s.moreTop}`} href={more.href}>
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
      {/* 767 이하에서는 목록 아래 오른쪽 — 화면 순서와 Tab 순서가 같게 링크를 목록 뒤에 하나 더 두고 폭에 따라 하나만 보인다 */}
      {more ? (
        <Link className={`more-link ${s.moreBottom}`} href={more.href}>
          {more.label}
        </Link>
      ) : null}
    </section>
  );
}

/** 넘기지 않는 줄의 카드 수 — 카드는 크리에이터 찾기와 같은 카드(design-rules 17절). action = 아래 띠에 놓을 버튼 */
export const CARD_ROW_MAX = 3;
/** 넘기는 줄에 놓는 최대 수 — 넘치면 「모두 보기」(2026-10-19 사용자 「양 옆으로 화살표로」) */
export const SCROLL_ROW_MAX = 12;

/** 제목 칸 없는 카드 줄 하나 — 메인·로그인한 홈 크리에이터 구역(탭 패널)이 쓴다. id 는 줄(ul)의 id.
 *  scroll = 한 줄로 두고 양옆 화살표로 넘긴다. 아니면 카드 셋. main = 메인(`/`) 크리에이터 줄 모양(home.md 요소 4 — 폭별 장수·옆 카드 16 엿보기·흐림 없음) */
export function CreatorCardRow({
  id,
  label,
  creators,
  looks,
  action,
  scroll = false,
  main = false,
}: {
  id: string;
  label: string;
  creators: readonly CreatorCard[];
  looks: Readonly<Record<string, CardLook>>;
  action?: (c: CreatorCard) => ReactNode;
  scroll?: boolean;
  main?: boolean;
}) {
  // 버튼이 없는 카드(본인·운영자 — action 이 null)는 버튼 칸을 그리지 않는다
  const act = (c: CreatorCard) => {
    const node = action?.(c);
    return node ? <CreatorCardActions>{node}</CreatorCardActions> : null;
  };
  const cards = creators.slice(0, scroll ? SCROLL_ROW_MAX : CARD_ROW_MAX).map((c) => (
    // 넘기는 줄(캐러셀)도 기본형태 — 2026-12-09 사용자 「간소화 카드 없애고 기본 카드만 쓰자. 간소화 카드는 나중에 적용」(creatorCardCompactClass 는 그때 다시 쓴다)
    <li key={c.id} className={creatorCardClass}>
      <CreatorCardHead
        name={c.name}
        href={creatorPagePath(c)}
        look={looks[c.id] ?? NO_CARD_LOOK}
        colors={c.colors}
        faceTone={c.faceTone}
        verified={c.verified}
      />
      <CreatorCardLine intro={c.intro} />
      <CreatorCardFoot tags={c.tags} />
      {/* 팔로우 버튼을 주는 화면(로그인한 홈)만 버튼 줄 — 한 줄의 카드가 모두 같은 화면이라 높이가 같다 */}
      {act(c)}
    </li>
  ));
  return scroll ? (
    <CardRowScroller id={id} label={label} main={main}>
      {cards}
    </CardRowScroller>
  ) : (
    <ul className={s.cardRow} aria-label={label}>
      {cards}
    </ul>
  );
}

// 요금 칸 「검수 포함」 아이콘 — lucide circle-check 선 아이콘 경로 그대로
function CheckIcon() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle data-duo="" cx="12" cy="12" r="10" />
      <path d="m16 9-5.5 5.5L8 12" />
    </svg>
  );
}

// 크기별로 제공받은 원본 이미지를 비율을 유지해 표시한다.
const PARCEL_BOX_ART = {
  small: { width: 428, height: 339 },
  medium: { width: 487, height: 499 },
  large: { width: 607, height: 689 },
} as const;

/** ⑥ 요금 — 결제와 같은 DB 요금표, 구간 기준은 size-tier.
 *  joined = 로그인 전 — 카드 셋 대신 경계 카드 한 장을 세 칸으로(칸 사이 세로 1px 선, 767 이하 위아래로)
 *  aside = 요금 칸 오른쪽 카드(메인 home.md 요소 7 — 1023 이하는 요금 칸 아래). 없으면 지금 모양 그대로 */
export function PriceSlot({ prices, joined = false, aside = null }: { prices: PublicPriceTable; joined?: boolean; aside?: ReactNode }) {
  const table = (
    <div className={joined ? s.priceJoined : s.grid3}>
      {PRICED_TIERS.map((tier) => (
        <article key={tier} className={joined ? s.priceTier : `card ${s.priceCard}`}>
          <span className="tag">{PARCEL_TIER_GUIDE[tier].name}</span>
          <div className={s.priceBoxArt}>
            <svg className={s.priceBox} data-size={tier} viewBox={`0 0 ${PARCEL_BOX_ART[tier].width} ${PARCEL_BOX_ART[tier].height}`} width={144} height={136} aria-hidden="true" focusable="false">
              <image href={`/images/home/gift-box-${tier}.png`} width={PARCEL_BOX_ART[tier].width} height={PARCEL_BOX_ART[tier].height} />
            </svg>
          </div>
          <p className={s.amount}>
            {prices[tier].priceKrw.toLocaleString("ko-KR")}
            <span>원</span>
          </p>
          <p className={s.inc}>
            <CheckIcon />
            검수 포함
          </p>
          <p className={s.caption}>{PARCEL_TIER_GUIDE[tier].rule}</p>
        </article>
      ))}
    </div>
  );
  return (
    <section className={s.block} id="price" aria-labelledby="price-title">
      <div className={s.head}>
        <h2 id="price-title">
          배송 요금 안내
        </h2>
        <p className="t-lead">상자 크기·무게 중 더 높은 요금 구간이 적용됩니다.</p>
      </div>
      {aside ? (
        <div className={s.priceRow}>
          {table}
          {aside}
        </div>
      ) : (
        table
      )}
      <ul className={s.notes}>
        <li>접수 한도: {INTAKE_LIMIT_TEXT}</li>
        <li>실측 요금 구간이 선택한 구간을 초과하면 차액이 청구됩니다.</li>
      </ul>
    </section>
  );
}

export type FrontNotice = BoardNotice;

/** "2026-09-28" → "09.28" */
const shortDate = (date: string) => date.slice(5).replace("-", ".");

/** ⑦ 메인(`/` — 로그인 전·로그인한 홈 같은 화면) 「팬꾹 소식 & 공지사항」. 2026-12-09 사용자 — 참고 그림 docs/design/previews 「홈 (크리에이터가 보는 화면)」.
 *  왼쪽 큰 칸(흰 바탕 + 하늘 테두리·꼬리표·그림 — 사용자 「하얀색과 메인색으로」) = 고정한 공지 중 가장 최근 것(없으면 가장 최근 공지),
 *  오른쪽 = 그 밖의 최근 공지 줄. 글은 지금 모두 공지라 꼬리표는 「공지」 하나.
 *  누르면 공지사항 목록(공지마다 따로 주소가 없다 — /notices). 제목은 용어집대로 메인 구역만 「팬꾹 소식 & 공지사항」 */
export function NoticesSlot({ notices, title = "공지사항" }: { notices: readonly FrontNotice[]; title?: string }) {
  const { lead, rest } = noticeBoard(notices);
  return (
    <SlotSection id="notice" title={title} more={{ href: "/notices", label: "전체 보기" }}>
      {lead === null ? (
        <p className="empty">등록된 공지사항이 없습니다.</p>
      ) : (
        <div className={s.noticeBoard} data-single={rest.length === 0 ? "" : undefined}>
          <Link className={s.noticeLead} href="/notices">
            <span className={s.noticeTag}>공지</span>
            <span className={s.noticeIco} aria-hidden="true">
              <svg data-icon="line" viewBox="0 0 24 24" focusable="false">
                <path data-duo="" d="M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1Z" />
                <path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11" />
              </svg>
            </span>
            <span className={s.noticeLeadText}>
              <b>{lead.title}</b>
              <span>{shortDate(lead.date)}</span>
            </span>
            <span className={s.noticeGo} aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
          </Link>
          {rest.length > 0 ? (
            <ul className={s.noticeRows}>
              {rest.map((n) => (
                <li key={n.id}>
                  <Link href="/notices">
                    <span className={s.noticeTag}>공지</span>
                    <b>{n.title}</b>
                    <span className="t-meta">{shortDate(n.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </SlotSection>
  );
}
