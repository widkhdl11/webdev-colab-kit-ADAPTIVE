import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { NO_CARD_LOOK, type CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { CreatorCardActions, CreatorCardFoot, CreatorCardHead, CreatorCardLine, creatorCardClass } from "@/entities/creator/ui/creator-card-head";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { earlyBoardState, earlyFaces, earlySeatsLeft, type EarlyBoardData } from "../model/early-board";
import { EarlyFoldRow } from "./early-fold-row";
import s from "./early-creator-board.module.css";

// 메인 초기 크리에이터 판(docs/ux/pages/home.md 요소 5 「안 A + 펼치기」, 시안 home-main-carousel-20261206 mockup.css 2026-12-07 블록 「B」·안 A·펼치기).
// 크림 면, 판 위 끝 오른쪽에 선물 든 고양이가 걸쳐 앉는다. 왼쪽 한 줄기: 칩 「오픈 이벤트」 → 제목·설명 → 얼굴 6개 겹침 + 「+n」 · 「n / 50명 참여」 · 「남은 자리」 알약 → 「내 팬꾹 만들기」.
// 아래 카드 줄: 들어온 순서, 카드마다 「초기 크리에이터」 표시, 끝에 남은 자리 칸(버튼 없음 — 머리 버튼과 같은 일, 13-1).
// 상태(home.md 상태표): empty 0명 — 머리 + 남은 자리 칸 하나 · open — 위 전부 · full — 「50 / 50명」, 남은 자리·가입 버튼·남은 자리 칸 없음.
// 판이 읽는 값은 찬 자리 수와 찾기 목록에 나오는 초기 크리에이터뿐이다(revgift-box INV-GB24). 카드 칸은 찾기 목록이 이미 공개하는 값이다.
// 카드 아래 버튼 줄은 「팔로우」·「팔로우 취소」 하나(action — 메인 「신규 크리에이터」와 같은 버튼, 「선물 보내기」 없음, 2026-12-08 사용자 「팔로우 버튼은 넣는다」).
// 카드 부품은 찾기·팬 홈과 같은 것을 그대로 쓰고, 「초기 크리에이터」 표시는 판에서 카드 위에 얹는다(카드 부품을 바꾸지 않는다).

export const EARLY_BOARD_ID = "early";

export function EarlyCreatorBoard({
  data,
  cards,
  looks,
  join,
  action,
}: {
  data: EarlyBoardData;
  /** 판에 그릴 초기 크리에이터 카드 — 들어온 순서(earlyBoardCards) */
  cards: readonly CreatorCard[];
  looks: Readonly<Record<string, CardLook>>;
  /** 「내 팬꾹 만들기」 주소 — 크리에이터에게는 null(버튼 없음) */
  join: string | null;
  /** 카드 아래 버튼(팔로우·팔로우 취소) — 없거나 null 이면 그 카드는 버튼 줄이 없다(운영자·본인 카드) */
  action?: (c: CreatorCard) => ReactNode;
}) {
  const state = earlyBoardState(data);
  const left = earlySeatsLeft(data);
  const faces = earlyFaces(cards, data.taken);
  const actionRow = (c: CreatorCard) => {
    const node = action?.(c);
    return node ? <CreatorCardActions>{node}</CreatorCardActions> : null;
  };
  return (
    <section className={s.board} id={EARLY_BOARD_ID} aria-labelledby="early-title" data-early={state}>
      <img className={s.mascot} src="/images/mascot-gift.png" alt="" aria-hidden="true" width={1024} height={1024} loading="lazy" decoding="async" />
      <div className={s.head}>
        <span className={s.chip}>오픈 이벤트</span>
        <h2 className={s.title} id="early-title">
          초기 크리에이터
        </h2>
        <p className={s.desc}>팬꾹과 처음부터 함께하는 크리에이터 {data.max}명입니다.</p>
        <div className={s.count}>
          {faces.shown.length > 0 ? (
            // 같은 정보(참여 인원)는 숫자와 카드 줄이 읽어 준다 — 얼굴 묶음은 꾸밈
            <div className={s.faces} aria-hidden="true">
              {faces.shown.map((c) => (
                <span key={c.id} style={{ "--ring": c.colors?.personal ?? "var(--white)" } as CSSProperties}>
                  <CreatorPhoto photoUrl={looks[c.id]?.photoUrl ?? null} tone={c.faceTone} className={s.face} />
                </span>
              ))}
              {faces.more > 0 ? <b>+{faces.more}</b> : null}
            </div>
          ) : null}
          <p className={s.num}>
            <b>{data.taken}</b>
            <span>/ {data.max}명 참여</span>
          </p>
          {state === "full" ? null : (
            <p className={s.left}>
              남은 자리 <b>{left}</b>
            </p>
          )}
        </div>
        {join && state !== "full" ? (
          <Link className={`btn ${s.join}`} href={join}>
            내 팬꾹 만들기
          </Link>
        ) : null}
      </div>
      <EarlyFoldRow id="early-row" label="초기 크리에이터" boardId={EARLY_BOARD_ID}>
        {cards.map((c) => (
          <li key={c.id} className={creatorCardClass}>
            <span className={s.cardChip}>초기 크리에이터</span>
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
            {actionRow(c)}
          </li>
        ))}
        {state === "full" ? null : (
          <li className={s.slot} data-empty="">
            <p className={s.slotNum}>
              남은 자리 <b>{left}</b>
            </p>
            <p className={s.slotText}>다음 초기 크리에이터를 기다리고 있어요</p>
          </li>
        )}
      </EarlyFoldRow>
    </section>
  );
}
