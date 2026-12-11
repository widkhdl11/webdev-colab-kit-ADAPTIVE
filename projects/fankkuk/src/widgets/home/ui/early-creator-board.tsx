import Link from "next/link";
import { creatorCardActsClass } from "@/entities/creator/ui/creator-card-head";
import type { CSSProperties, ReactNode } from "react";
import type { CardLook } from "@/entities/creator/model/card-look";
import type { CreatorCard } from "@/entities/creator/model/creator-card";
import { creatorPagePath } from "@/entities/creator/model/creator-handle";
import { ChannelVerifiedMark } from "@/entities/creator/ui/channel-badge-icon";
import { CreatorCardTags } from "@/entities/creator/ui/creator-card-tags";
import { CreatorPhoto } from "@/entities/creator/ui/creator-photo";
import { earlyBoardState, earlyFaces, earlySeatsLeft, type EarlyBoardData } from "../model/early-board";
import { EarlySlideRow } from "./early-slide-row";
import s from "./early-creator-board.module.css";

// 2026-12-11 배치 다시(시안 docs/design/mockups/early-board-layout-20261211/ — ui-design-procedure 로 짠 새 배치, 사용자 「design procedure로 한걸로 다시」):
// 가운데 머리 + 넓은 흰 판 → 왼쪽 머리(왼쪽 정렬) : 오른쪽 카드 줄(두 장 + 셋째가 잘려 보임), 넘김 단추는 줄 오른쪽 끝. 「펼치기」는 한 쪽 4줄 격자 + 같은 단추로 쪽 넘김. 흰 판·원·점 장식은 없앴다. 좁은 폭은 한 줄기.
// 아래는 그 전 기록 —
// 2026-12-10 재디자인(시안 home-redesign-20261210 1안 「가로 파스텔 카드」 — 사용자 선택, design-rules 「메인 세 구역 재디자인」):
// 판은 흰 바탕 + 가장자리 옅은 하늘 원 둘 + 작은 점 셋(사용자 참고 그림 previews/261210_new_시안/초기크리.png), 머리는 가운데 한 줄기.
// 카드는 찾기 카드가 아니라 판 전용 가로 파스텔 카드(얼굴·이름·채널 칩이 왼쪽 아래, 「초기 크리에이터」 왼쪽 위, 팔로우 오른쪽 위)이고, 줄은 옆으로 넘긴다(EarlySlideRow).
// 아래는 바뀌기 전 기록 —
// 메인 초기 크리에이터 판(docs/ux/pages/home.md 요소 5 「안 A + 펼치기」, 시안 home-main-carousel-20261206 mockup.css 2026-12-07 블록 「B」·안 A·펼치기).
// 2026-12-10 사용자 「높이가 너무 높아. 캐릭터 치우고 좀 더 낮게 재배치하고 배경 재디자인」 — 고양이 없음, 옅은 복숭아·연보라 번짐 면.
// 머리는 두 칸: 왼쪽 칩 「오픈 이벤트」 → 제목·설명, 오른쪽 얼굴 6개 겹침 + 「+n」 · 「n / 50명 참여」 · 「남은 자리」 알약 → 「내 팬꾹 만들기」(767 이하는 한 줄기).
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
  const actionBox = (c: CreatorCard) => {
    const node = action?.(c);
    return node ? (
      <div className={`${creatorCardActsClass} ${s.ecAct}`} data-card-actions="">
        {node}
      </div>
    ) : null;
  };
  return (
    <section className={s.board} id={EARLY_BOARD_ID} aria-labelledby="early-title" data-early={state}>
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
      <div className={s.body}>
      <EarlySlideRow id="early-row" label="초기 크리에이터">
        {cards.map((c, i) => (
          // 카드 면은 얼굴 색 여섯 가지(--face-1~6)를 들어온 순서대로 돌려 쓴다 — 테마 색(INV-E13)은 카드 면에 쓰지 않는다
          // 배경 사진을 올린 크리에이터는 카드 면을 그 사진으로 — 없으면 파스텔 면(2026-12-11 사용자 「배경사진 적용이 안됐다」)
          <li
            key={c.id}
            className={s.ec}
            data-photo={looks[c.id]?.backgroundUrl ? "" : undefined}
            style={{ "--c": `var(--face-${(i % 6) + 1})` } as CSSProperties}
          >
            {looks[c.id]?.backgroundUrl ? (
              <img className={s.ecBg} src={looks[c.id]?.backgroundUrl ?? undefined} alt="" width={1200} height={600} loading="lazy" />
            ) : null}
            <div className={s.ecTop}>
              <span className={s.cardChip} data-early-chip="">
                초기 크리에이터
              </span>
              {actionBox(c)}
            </div>
            <div className={s.ecBot}>
              <CreatorPhoto photoUrl={looks[c.id]?.photoUrl ?? null} tone={c.faceTone} className={s.ecFace} />
              <div className={s.ecWho}>
                <p className={s.ecName}>
                  {/* 카드 전체가 크리에이터 페이지 링크 — 이름 링크가 카드를 덮는다. 전체 이름은 title */}
                  <Link href={creatorPagePath(c)} title={c.name}>
                    {c.name}
                  </Link>
                  {c.verified ? <ChannelVerifiedMark className={s.ecMark} /> : null}
                </p>
                <div className={s.ecTags}>
                  <CreatorCardTags tags={c.tags} />
                </div>
              </div>
            </div>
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
      </EarlySlideRow>
      </div>
    </section>
  );
}
