import Link from "next/link";
import type { ReactNode } from "react";
import type { CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { FAN_STEP_LABEL } from "@/entities/order/ui/fan-stage-copy";
import type { PublicPriceTable } from "@/entities/payment/model/price-table";
import { FollowButton, type FollowMode } from "@/features/creator-follow/ui/follow-button";
import { PROMISE } from "@/shared/config/site-copy";
import type { EarlyBoardData } from "../model/early-board";
import { EarlyCreatorBoard } from "./early-creator-board";
import { CreatorsSlot } from "./creator-tabs";
import { CreatorCardRow, guestTiles, NoticesSlot, PriceSlot, STEPS, type FrontNotice } from "./front-slots";
import f from "./front.module.css";
import s from "./landing.module.css";
import { SlashShortcut } from "./slash-shortcut";

// 메인(`/`) — 재구성 명세 docs/ux/pages/home.md(2026-12-07, 지시문 workspace/prompts/home-main-apply-20261207). 그 전 모양은 시안 4(design-rules 34절).
// 순서: 검색 구역 → ① 첫 화면 → 바로가기 넷 → 배너 넘김 칸 → 신규 크리에이터 줄 → 초기 크리에이터 판(이벤트 기간) → 「주소 공개 없이 전하는 선물」 띠 → 배송 요금 + 옆 카드 → 팬꾹 소식.
// 끝 검색 띠는 뺐다(검색은 맨 위 구역 하나). 옆에 떠 있는 세로 배너는 화면에 고정되므로 main 밖(라우트)에 그린다.
// 로그인 전(손님·운영자)의 메인이자, 로그인한 팬·크리에이터 홈의 배너부터 아래다 — 2026-12-09 사용자 「메인배너 아래 디자인은 다 통일시켜. 같은 화면을 공유하는거다」.
// 로그인한 홈은 top 칸에 역할별 구역(MemberHome)을 넣어 검색·첫 화면·바로가기를 대신하고, 배너 아래는 이 화면 그대로(크리에이터 구역에 「팔로우」 탭, 요금 옆 카드에 가입 권유 없음만 다르다).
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
  /** 「신규 크리에이터」 카드의 팔로우 버튼 — 로그인 전은 로그인으로 보내는 「팔로우」, 운영자는 없음(followModeOf). 기본 로그인 전 */
  followMode?: FollowMode;
  /** 팔로우 중인 카드에 「선물 보내기」를 그릴지 — 찾기 화면과 같은 판정(giftSendOpenFor). 기본 그린다(2026-12-09 사용자 「선물 보내기 버튼은 왜 없어졌지?」 — 기본형태로 돌린 뒤 찾기와 같게) */
  canSend?: boolean;
  /** 로그인한 홈 — 검색·첫 화면·바로가기 대신 맨 위에 둘 역할별 구역. 없으면 로그인 전 첫 화면 */
  top?: ReactNode;
  /** 크리에이터 구역 「팔로우」 탭 카드 줄(로그인한 홈만). 없으면 「신규 크리에이터」 하나 */
  follow?: ReactNode;
  /** 카드 버튼을 라우트가 정할 때(로그인한 홈 — 자기 카드에는 버튼 없음, INV-L8). 없으면 followMode 로 그린다 */
  action?: (c: CreatorCard) => ReactNode;
  /** 초기 크리에이터 판 카드 버튼 — 판 카드는 오른쪽 위 팔로우 하나라 「선물 보내기」가 없다(canSend=false). 없으면 로그인 전 기본 팔로우 */
  earlyAction?: (c: CreatorCard) => ReactNode;
};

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

/** 요금 옆 카드(home.md 요소 7) — 로그인 전 첫 화면.
 *  가입은 유형을 고르는 /signup 으로 — /signup/creator 는 로그인 전이면 로그인 화면으로 보낸다. 로그인한 홈은 가입 권유 없이 찾기 하나 */
function PriceSide({ signedIn }: { signedIn: boolean }) {
  if (signedIn) {
    return (
      <aside className={s.side} aria-labelledby="side-title">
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

export function LandingPage({ prices, newest, looks, notices, banner = null, early = null, followMode = "login", canSend = true, top = null, follow = null, action, earlyAction }: Props) {
  // 카드 버튼 — 로그인 전은 팔로우 하나, 로그인한 홈은 라우트가 넘긴 action(선물 보내기 + 팔로우). 운영자는 없음
  const followAction =
    action ??
    ((c: CreatorCard) =>
      followMode === "hidden" ? null : (
        <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode={followMode} receiverVerified={c.verified} canSend={canSend} />
      ));
  const earlyFollow =
    earlyAction ??
    ((c: CreatorCard) =>
      followMode === "hidden" ? null : (
        <FollowButton creatorId={c.id} creatorName={c.name} initialFollowing={c.following} variant="card" mode={followMode} receiverVerified={c.verified} canSend={false} />
      ));
  const signedIn = top !== null;
  return (
    <main id="main" className={`${f.landing} ${s.page}`}>
      {signedIn ? (
        <>
          {/* 로그인 뒤 맨 위 띠 — 파스텔 그라데이션 + 유리 오브젝트(기둥 바깥 여백). 흰 바탕만이면 880 기둥이 좁아 보인다(2026-12-10 사용자) */}
          <div className={`${s.hero} ${s.memberBand}`}>
            <span className={s.glass} aria-hidden="true">
              <i className={s.orbBig} />
              <i className={s.orbSmall} />
              <i className={s.ring} />
            </span>
            <div className={`${f.col} ${s.memberIn}`}>{top}</div>
          </div>
          {banner ? (
            <div className={f.col}>
              <div className={s.banner}>{banner}</div>
            </div>
          ) : null}
        </>
      ) : (
        <>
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
            <div className={`${f.col} ${s.heroIn}`}>
              <div className={s.heroCopy}>
                {/* 윗라벨 「크리에이터에게 선물을 보낼 때」는 헤드라인과 같은 말이라 뺐다(2026-12-10 메인 다듬기, design-rules 34-1) */}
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
              <img className={s.heroArt} src="/images/home/creator-cat.webp" width={240} height={240} alt="" aria-hidden="true" fetchPriority="high" />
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
        </>
      )}

      {/* 크리에이터 구역(home.md 요소 4·6, 상태 follow-none) — 1200 이상은 배너 넘김 칸 안쪽 96 까지 넓어진다. 로그인 전은 팔로우 탭 없이
          「신규 크리에이터」 하나, 로그인한 홈은 follow 가 오면 「팔로우」 탭이 붙는다. 카드는 기본형태(design-rules 17-1) */}
      <CreatorsSlot
        className={`${f.col} ${s.creators}`}
        more={{ href: "/creators", label: "크리에이터 찾기" }}
        follow={follow}
        newest={newest.length > 0 ? <CreatorCardRow id="newest-row" label="신규 크리에이터" creators={newest} looks={looks} scroll main action={followAction} /> : null}
      />

      {/* 초기 크리에이터 판 — 크리에이터 줄과 같은 폭에 판 면만 양옆으로 넓다(home.md 요소 5). 「내 팬꾹 만들기」는 로그인 전에만 가입으로(요금 옆 카드와 같은 주소) */}
      {early ? (
        <div className={`${f.col} ${s.creators}`}>
          <EarlyCreatorBoard data={early.data} cards={early.cards} looks={early.looks} join={early.join} action={earlyFollow} />
        </div>
      ) : null}

      <IntroBand />

      <div className={f.col}>
        <PriceSlot prices={prices} joined aside={<PriceSide signedIn={signedIn} />} />
        <NoticesSlot notices={notices} title="팬꾹 소식 & 공지사항" />
      </div>
    </main>
  );
}
