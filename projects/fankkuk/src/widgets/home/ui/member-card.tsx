import Link from "next/link";
import { ACTION_CENTER_HREF, byUrgency, fanTodoCopy, giftDetailHref, type ActionItem } from "@/entities/action-item/model/action-items";
import { CREATOR_ACTION_CENTER_HREF, creatorActionHref, isAccountItem, type CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import type { FanGiftView } from "@/entities/order/model/fan-view";
import { sentGiftCounts } from "@/entities/order/ui/fan-stage-copy";
import { ALL_GIFTS_PATH } from "@/entities/together/model/together-path";
import { creatorActionRow } from "./creator-home-page";
import s from "./member-card.module.css";

// 메인(`/`) 첫 화면 오른쪽 개인 카드 — 로그인한 팬·크리에이터에게(home.md 요소 1-1 · 결정 3·5, 상태 `todo-none`).
// 제목 칸은 따로 두지 않고 인사 한 줄 → 지금 할 일 첫 줄(없으면 칸째 없음) → 숫자 칸 셋.
// 읽기는 새로 만들지 않는다 — 역할 홈이 쓰는 읽기 결과를 라우트가 넘긴다. 숫자 칸 이름은 두 역할이 같고 링크는 각자 화면(결정 5).
// 할 일 줄의 글: 팬은 지금 할 일 화면과 같은 글(fanTodoCopy), 크리에이터는 크리에이터 홈 「지금 할 일」 줄과 같은 글(creatorActionRow). 버튼은 지금 할 일 화면과 같은 「확인하기」.

export type MemberStat = { label: "진행 중" | "받은 선물" | "보낸 선물"; href: string; /** 못 읽었으면 null — 숫자만 비우고 칸은 둔다 */ count: number | null };
export type MemberTodo = { count: number; line: string; href: string; allHref: string };
export type MemberCardData = { nickname: string; /** 할 일 0건이거나 못 읽었으면 null(칸째 없음) */ todo: MemberTodo | null; stats: readonly MemberStat[] };

/** 받은 선물 화면 — 상수가 없는 주소(BACKLOG) */
const FAN_RECEIVED_HREF = "/me/revgifts";
/** 크리에이터 받은 선물 — 같은 값의 상수(CREATOR_BOXES_HREF)가 사이드바 위젯 안에 있어 가져올 수 없다(BACKLOG) */
const CREATOR_RECEIVED_HREF = "/creator/boxes";

/** 팬 — 할 일은 가장 급한 줄(지금 할 일 화면 맨 위 줄과 같은 순서). 진행 중·보낸 선물은 선물 내역(/gifts)의 「진행 중」 탭·머리 숫자와 같은 셈 */
export function fanMemberCard(input: {
  nickname: string;
  actions: readonly ActionItem[] | null;
  gifts: readonly FanGiftView[] | null;
  receivedCount: number | null;
}): MemberCardData {
  const actions = input.actions ?? [];
  const first = byUrgency(actions)[0];
  const sent = input.gifts ? sentGiftCounts(input.gifts, actions) : null;
  return {
    nickname: input.nickname,
    todo: first ? fanTodo(first, actions.length) : null,
    stats: [
      { label: "진행 중", href: ALL_GIFTS_PATH, count: sent ? sent.ongoing : null },
      { label: "받은 선물", href: FAN_RECEIVED_HREF, count: input.receivedCount },
      { label: "보낸 선물", href: ALL_GIFTS_PATH, count: sent ? sent.all : null },
    ],
  };
}

function fanTodo(first: ActionItem, count: number): MemberTodo {
  const copy = fanTodoCopy(first);
  return { count, line: `${copy.title} · ${copy.meta}`, href: giftDetailHref(first.orderNo, true), allHref: ACTION_CENTER_HREF };
}

/** 크리에이터 — 할 일은 크리에이터 홈 「지금 할 일」 첫 줄. 계정 줄(채널 만들기·인증·배송지·서명)은 제목만, 선물 줄은 「상태 · 누구」. 보낸 선물은 /gifts 머리 숫자와 같은 셈 */
export function creatorMemberCard(input: {
  nickname: string;
  actions: readonly CreatorActionItem[] | null;
  ongoingCount: number | null;
  receivedCount: number | null;
  sentGifts: readonly FanGiftView[] | null;
}): MemberCardData {
  const actions = input.actions ?? [];
  const first = actions[0];
  return {
    nickname: input.nickname,
    todo: first ? creatorTodo(first, actions.length) : null,
    stats: [
      { label: "진행 중", href: CREATOR_GIFT_PROGRESS_HREF, count: input.ongoingCount },
      { label: "받은 선물", href: CREATOR_RECEIVED_HREF, count: input.receivedCount },
      { label: "보낸 선물", href: ALL_GIFTS_PATH, count: input.sentGifts ? sentGiftCounts(input.sentGifts, actions).all : null },
    ],
  };
}

function creatorTodo(first: CreatorActionItem, count: number): MemberTodo {
  const row = creatorActionRow(first);
  return { count, line: isAccountItem(first) ? row.title : `${row.status} · ${row.title}`, href: creatorActionHref(first), allHref: CREATOR_ACTION_CENTER_HREF };
}

export function MemberCard({ data }: { data: MemberCardData }) {
  const { nickname, todo, stats } = data;
  return (
    <section className={s.card} aria-labelledby="me-title">
      <h2 className={s.hi} id="me-title">
        {/* 이름이 아직 없으면(닉네임을 정하기 전) 팬 홈과 같은 인사 */}
        {nickname ? `${nickname}님, 반가워요` : "팬꾹에 오신 걸 환영해요"}
      </h2>
      {todo ? (
        <div className={s.todo}>
          <p className={s.todoHead}>
            <span>
              지금 할 일 <b>{todo.count}건</b>
            </span>
            <Link href={todo.allHref} aria-label="지금 할 일 모두 보기">
              모두 보기
            </Link>
          </p>
          <p className={s.todoLine}>{todo.line}</p>
          <Link className="btn btn--sm" href={todo.href} aria-label={`${todo.line} 확인하기`}>
            확인하기
          </Link>
        </div>
      ) : null}
      <ul className={s.stats} aria-label="내 선물 현황">
        {stats.map((st) => (
          <li key={st.label}>
            <Link href={st.href} aria-label={st.count === null ? st.label : `${st.label} ${st.count}건`}>
              {/* 못 읽은 수는 비워 두되 자리는 남긴다 — 세 칸의 이름 줄 높이가 같게 */}
              <b>{st.count ?? "\u00a0"}</b>
              <span>{st.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
