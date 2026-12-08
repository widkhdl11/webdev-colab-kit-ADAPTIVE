import Link from "next/link";
import type { ReactNode } from "react";
import type { CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { FAN_STEP_LABEL } from "@/entities/order/ui/fan-stage-copy";
import type { PublicPriceTable } from "@/entities/payment/model/price-table";
import { FollowButton, type FollowMode } from "@/features/creator-follow/ui/follow-button";
import { PROMISE } from "@/shared/config/site-copy";
import type { EarlyBoardData } from "../model/early-board";
import { CreatorPriceSide } from "./creator-price-side";
import { EarlyCreatorBoard } from "./early-creator-board";
import { CreatorsSlot } from "./creator-tabs";
import { CreatorCardRow, guestTiles, NoticesSlot, PriceSlot, STEPS, type FrontNotice } from "./front-slots";
import f from "./front.module.css";
import s from "./landing.module.css";
import { MemberCard, type MemberCardData } from "./member-card";
import { SlashShortcut } from "./slash-shortcut";

// 메인(`/`) — 재구성 명세 docs/ux/pages/home.md(2026-12-07, 지시문 workspace/prompts/home-main-apply-20261207). 그 전 모양은 시안 4(design-rules 34절).
// 순서: 검색 구역 → ① 첫 화면 → 바로가기 넷 → 배너 넘김 칸 → 신규 크리에이터 줄 → 초기 크리에이터 판(이벤트 기간) → 「주소 공개 없이 전하는 선물」 띠 → 배송 요금 + 옆 카드 → 팬꾹 소식.
// 끝 검색 띠는 뺐다(검색은 맨 위 구역 하나). 옆에 떠 있는 세로 배너는 화면에 고정되므로 main 밖(라우트)에 그린다.
// 로그인 후 세 역할 홈(RoleHome)과 칸 모양이 달라져 따로 짠다. 신규 크리에이터·요금·공지 칸은 같은 부품을 쓴다(카드 모양·넘김·요금표가 한 곳에서 오게).
// 채움 버튼은 검색 하나 — 첫 화면의 「선물 보내기」「크리에이터 찾기」 버튼은 바로가기·검색과 같은 일이라 뺐다.

type Props = {
  prices: PublicPriceTable;
  /** 새로 들어온 크리에이터 — 최근에 들어온 순서로 최대 열둘을 넘겨 본다 */
  newest: readonly CreatorCard[];
  looks: Readonly<Record<string, CardLook>>;
  notices: readonly FrontNotice[];
  /** 바로가기 아래 배너 칸 — 라우트가 배너 넘김 칸(main-banner-carousel)을 넣는다 */
  banner?: ReactNode;
  /** 초기 크리에이터 판(home.md 요소 5) — 이벤트 기간이 아니거나 읽지 못했으면 null(판 없음). cards 는 들어온 순서, join 은 「내 팬꾹 만들기」 주소(로그인한 사람에게는 null — 버튼 없음) */
  early?: { data: EarlyBoardData; cards: readonly CreatorCard[]; looks: Readonly<Record<string, CardLook>>; join: string | null } | null;
  /** 로그인한 사람의 개인 카드(home.md 요소 1-1) — 있으면 첫 화면 그림 자리에. 로그인 전은 null */
  member?: MemberCardData | null;
  /** 요금 옆 카드(요소 7·9) — 기본은 로그인 전 */
  side?: PriceSideKind;
  /** 「신규 크리에이터」 카드의 팔로우 버튼 — 로그인 전은 로그인으로 보내는 「팔로우」, 운영자는 없음(followModeOf). 기본 로그인 전 */
  followMode?: FollowMode;
  /** 팔로우 중인 카드에 「선물 보내기」를 그릴지 — 찾기 화면과 같은 판정(giftSendOpenFor). 기본 그린다(2026-12-09 사용자 「선물 보내기 버튼은 왜 없어졌지?」 — 기본형태로 돌린 뒤 찾기와 같게) */
  canSend?: boolean;
  /** 로그인한 크리에이터 자신 — 자기 카드에는 팔로우 버튼이 없다(INV-L8) */
  ownCreatorId?: string | null;
  /** 로그인한 팬·크리에이터가 팔로우한 크리에이터(home.md 요소 4·6) — 있으면 크리에이터 구역이 「크리에이터」 + 탭(팔로우·신규). 손님·운영자·읽기 실패는 null */
  followed?: { cards: readonly CreatorCard[]; looks: Readonly<Record<string, CardLook>> } | null;
};

/**
 * 요금 옆 카드의 갈래. guest 로그인 전(가입 + 찾기) · fan 로그인한 팬(찾기만 — 번호 하나에 계정 하나(signup INV-U3)라 팬 계정으로 크리에이터 가입을 못 하고, 가입 화면은 로그인한 사람을 홈으로 돌려보낸다) ·
 * creator 팬꾹 링크(아이디)가 있는 크리에이터 · none 아이디가 아직 없는 크리에이터(카드 없음 — 알릴 링크가 없다. 만들기는 개인 카드의 지금 할 일 줄이 안내한다)
 */
export type PriceSideKind = { kind: "guest" } | { kind: "fan" } | { kind: "creator"; handle: string } | { kind: "none" };

function SearchGlyph() {
  return (
    <svg data-icon="line" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** 크리에이터 검색 칸 — 알약 모양, 앞 돋보기, 오른쪽 「/」 표시와 40 하늘 원 단추(home.md 요소 2-1).
 *  안내 글은 「크리에이터 이름」 하나로 고정 — 넘어가는 예시 이름의 출처는 보류(지시문 2-a) */
function LandingSearch({ id }: { id: string }) {
  return (
    <form className={`${s.search} ${s.findForm}`} role="search" action="/creators">
      <span className={s.findIcon} aria-hidden="true">
        <SearchGlyph />
      </span>
      <label className="sr-only" htmlFor={id}>
        크리에이터 검색
      </label>
      <input id={id} type="search" name="q" placeholder="크리에이터 이름" autoComplete="off" aria-keyshortcuts="/" />
      <kbd className={s.findKbd} aria-hidden="true">
        /
      </kbd>
      <button className={s.searchGo} type="submit" aria-label="검색">
        <svg className={s.findGo} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        <span className={s.searchLabel}>검색</span>
      </button>
    </form>
  );
}

/** 요금 옆 카드 — 로그인한 크리에이터(home.md 요소 7 · 상태 `creator`): 「내 팬꾹 알리기」 + 팬꾹 링크 + 「링크 복사」.
 *  링크 표기·복사 값은 채널 인증 화면의 팬꾹 링크와 같다(fankkuk.com/아이디, 복사는 https:// 붙인 주소) */
/** 요금 옆 카드 — 크리에이터가 아닌 사람(로그인 전·팬)에게(home.md 요소 7).
 *  로그인 전 가입은 유형을 고르는 /signup 으로 — /signup/creator 는 로그인 전이면 로그인 화면으로 보낸다 */
function PriceSide({ signedIn }: { signedIn: boolean }) {
  if (signedIn) {
    return (
      <aside className={`${s.side} ${s.sideShort}`} aria-labelledby="side-title">
        <p className={s.sideEyebrow} id="side-title">
          선물을 보내려면
        </p>
        <Link className="btn btn--line" href="/creators">
          선물 보낼 크리에이터 찾기
        </Link>
      </aside>
    );
  }
  return (
    <aside className={s.side} aria-labelledby="side-title">
      <div>
        <p className={s.sideEyebrow}>크리에이터이신가요?</p>
        <p className={s.sideTitle} id="side-title">
          주소를 알리지 않고 팬의 선물을 받아 보세요
        </p>
      </div>
      <Link className="btn" href="/signup">
        내 팬꾹 만들기
      </Link>
      <div className={s.sideFan}>
        <p className={s.sideEyebrow}>선물을 보내려면</p>
        <Link className="btn btn--line" href="/creators">
          선물 보낼 크리에이터 찾기
        </Link>
      </div>
    </aside>
  );
}

function CheckGlyph() {
  return (
    <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m5 12 5 5L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** ③ 소개 — 화면 끝까지 칠한 띠. 무엇이 좋은가(제목) → 어떻게 작동하는가(그림 칸 공통 높이의 가로 흐름, 767 이하 세로) */
function IntroBand() {
  const stepLabels = Object.values(FAN_STEP_LABEL);
  return (
    <section className={s.band} id="how" aria-labelledby="how-title">
      <div className={f.col}>
        <h2 id="how-title" className={s.bandTitle}>
          주소 공개 없이 전하는 <span className={s.seonmul}>선물</span>
        </h2>
        <p className={s.lede}>{PROMISE.approval}</p>
        <ol className={s.flow}>
          {STEPS.map((st, i) => (
            <li key={st.num}>
              <div className={s.art} aria-hidden="true">
                <img src={`/images/home/${st.icon}.webp`} width={64} height={64} alt="" loading="lazy" />
                {i === 0 ? <span className={s.addrChip}>팬꾹 주소</span> : null}
                {i === 1 ? (
                  <span className={s.okBadge}>
                    <CheckGlyph />
                  </span>
                ) : null}
              </div>
              <div className={s.cap}>
                {/* 장식 번호 — 순서는 ol 이 전한다 */}
                <span className={s.no} aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3>{st.title}</h3>
                <p>{st.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className={s.stages}>
          <p id="stages-label">선물 진행 단계</p>
          <ol aria-labelledby="stages-label">
            {stepLabels.map((label) => (
              <li key={label}>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function sideOf(side: PriceSideKind): ReactNode {
  if (side.kind === "creator") return <CreatorPriceSide handle={side.handle} />;
  if (side.kind === "none") return null;
  return <PriceSide signedIn={side.kind === "fan"} />;
}

export function LandingPage({ prices, newest, looks, notices, banner = null, early = null, member = null, side = { kind: "guest" }, followMode = "login", ownCreatorId = null, followed = null, canSend = true }: Props) {
  // 「신규 크리에이터」·초기 크리에이터 판 카드의 버튼 — 팔로우·팔로우 취소 하나(「선물 보내기」 없음). 운영자·본인 카드는 없음
  const followAction = (c: CreatorCard) =>
    followMode === "hidden" || c.id === ownCreatorId ? null : (
      <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode={followMode} receiverVerified={c.verified} canSend={canSend} />
    );
  const aside = sideOf(side);
  return (
    <main id="main" className={`${f.landing} ${s.page}`}>
      {/* 크리에이터 검색 — 상단 바 바로 아래, 칸만 가운데. 제목은 화면 낭독기에만. 「/」를 누르면 칸으로 */}
      <section className={s.find} aria-labelledby="search-title">
        <div className={`${f.col} ${s.findIn}`}>
          <h2 id="search-title" className="sr-only">
            크리에이터 검색
          </h2>
          <LandingSearch id="hero-q" />
        </div>
        <SlashShortcut targetId="hero-q" />
      </section>

      {/* ① 첫 화면 — 문구 묶음과 그림의 세로 중심을 맞춘다. 검색 칸은 위 구역으로 옮겼다 */}
      <section className={`${f.heroBand} ${s.hero} ${s.heroGifts}`} aria-labelledby="hero-title">
        <div className={`${f.col} ${s.heroIn} ${member ? s.heroMember : ""}`}>
          <div className={s.heroCopy}>
            <p className={s.eyebrow}>크리에이터에게 선물을 보낼 때</p>
            <h1 className="t-hero" id="hero-title">
              선물을 보낼
              <br /> 크리에이터 찾기
            </h1>
            {/* 가치 문장 — 무엇을 해 주는 서비스인지 두 줄(S01-3 B안, 2026-11-21). 로그인 후 홈에는 없다 */}
            <p className={s.value}>
              <span>
                <strong>주소를 몰라도</strong> 선물을 보낼 수 있어요.
              </span>
              <span>
                <strong>승인한 선물만</strong> 팬꾹이 검수해 전달해요.
              </span>
            </p>
          </div>
          {/* 로그인 후에는 그림 자리에 개인 카드(home.md 요소 1-1) */}
          {member ? (
            <MemberCard data={member} />
          ) : (
            <img className={s.heroArt} src="/images/home/creator-cat.webp" width={240} height={240} alt="" aria-hidden="true" fetchPriority="high" />
          )}
        </div>
      </section>

      <div className={f.col}>
        {/* 바로가기 넷 — 첫 화면 아래에 걸친 한 단계 낮은 줄 */}
        <ul className={s.tiles} aria-label="바로가기">
          {guestTiles(prices).map((t) => (
            <li key={t.label}>
              <Link className={`card ${s.tile}`} href={t.href}>
                <span className={s.ico} aria-hidden="true">
                  <img src={`/images/home/${t.icon}.webp`} width={28} height={28} alt="" loading="lazy" />
                </span>
                <span className={s.tileLabel}>{t.label}</span>
                <span className={s.tileNote}>{t.note}</span>
              </Link>
            </li>
          ))}
        </ul>
        {banner ? <div className={s.banner}>{banner}</div> : null}
      </div>

      {/* 크리에이터 구역(home.md 요소 4·6, 상태 follow-none) — 1200 이상은 배너 넘김 칸 안쪽 96 까지 넓어진다. 로그인 후 팔로우가 있으면 제목 「크리에이터」 + 탭(팔로우·신규, 처음은 팔로우),
          없으면 「신규 크리에이터」. 어떤 모양일지는 CreatorsSlot 이 정한다(보는 중에 팔로우를 바꿔도 탭이 새로 생기지 않게). 카드는 간소화형태 — 팔로우·팔로우 취소 하나만(design-rules 17-1) */}
      <CreatorsSlot
        className={`${f.col} ${s.creators}`}
        more={{ href: "/creators", label: "크리에이터 찾기" }}
        follow={followed && followed.cards.length > 0 ? <CreatorCardRow id="follow-row" label="팔로우한 크리에이터" creators={followed.cards} looks={followed.looks} scroll main action={followAction} /> : null}
        newest={newest.length > 0 ? <CreatorCardRow id="newest-row" label="신규 크리에이터" creators={newest} looks={looks} scroll main action={followAction} /> : null}
      />

      {/* 초기 크리에이터 판 — 크리에이터 줄과 같은 폭에 판 면만 양옆으로 넓다(home.md 요소 5). 「내 팬꾹 만들기」는 로그인 전에만 가입으로(요금 옆 카드와 같은 주소) */}
      {early ? (
        <div className={`${f.col} ${s.creators}`}>
          <EarlyCreatorBoard data={early.data} cards={early.cards} looks={early.looks} join={early.join} action={followAction} />
        </div>
      ) : null}

      <IntroBand />

      <div className={f.col}>
        <PriceSlot prices={prices} joined aside={aside ?? undefined} />
        <NoticesSlot notices={notices} title="팬꾹 소식" />
      </div>
    </main>
  );
}
