import Link from "next/link";
import type { ReactNode } from "react";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { ShieldIcon } from "@/shared/ui/shield-icon";
import { KeepTail } from "@/shared/ui/keep-tail";
import type { HomeList } from "../model/member-home";
import { StatusBadge } from "./front-slots";
import type { MemberStat } from "./member-card";
import h from "./home.module.css";
import m from "./member-home.module.css";

// 홈(`/`, 로그인한 팬·크리에이터 — DECISIONS 2026-12-09 로그인 뒤 화면 틀, UX 명세 home.md 「로그인 뒤」, 시안 signed-in-shell-20261209)의 맨 위 역할별 구역 카드 한 장
// (인사 + 수 세 칸 + 지금 할 일 · 진행 중인 선물 두 칸 — 2026-12-12 줄 목록을 둥근 두 칸으로, 시안 home-notice-tiles-20261212 compact). 배너부터 아래는 로그인 전 메인과 같은 화면이다 — 라우트가 LandingPage 의 top 칸에 이 구역을 넣는다
// (2026-12-09 사용자 「메인배너 아래 디자인은 다 통일시켜. 같은 화면을 공유하는거다」).
// 비어 있는 칸은 한 줄로 줄어 아래 구역을 밀지 않는다(구조 A). 폭은 본문 기둥 --col-list.
// 팬은 할 일이 없으면 할 일 칸째 없다(진행 중인 선물이 중심), 크리에이터는 할 일이 중심이라 0건이어도 「지금 할 일이 없습니다」 한 줄을 둔다.

type Props = {
  role: "fan" | "creator";
  nickname: string;
  stats: readonly MemberStat[];
  todo: HomeList;
  progress: HomeList;
  /** 초기 크리에이터 혜택 한 줄의 조각(home.md `member-early` · revgift-box INV-GB25). 대상이 아니거나 못 읽으면 null — 줄 자체가 없다 */
  early?: readonly string[] | null;
  /** 프로필 사진 주소(팬 fan_photo_path · 크리에이터 photo_path). 없으면 기본 얼굴 */
  photoUrl?: string | null;
  /** 배경 사진 — PC(1024 이상)·휴대폰 주소. 크리에이터는 PC 2.8:1·휴대폰 2:1 두 구역, 팬은 한 장이라 둘이 같다. 없으면 null(기본 배너 면) */
  background?: { wide: string; narrow: string } | null;
};

/** 배경 사진이 PC 구역으로 바뀌는 폭 — 크리에이터 페이지 표지(profile-cover.tsx COVER_WIDE_MEDIA)와 같은 경계(다른 위젯이라 가져오지 않고 같은 값을 둔다) */
const WIDE_MEDIA = "(min-width: 1024px)";

function BellIcon() {
  return (
    <svg data-icon="line" className={m.ic} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

function BoxIcon() {
  return (
    <svg data-icon="line" className={m.ic} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 8l9-5 9 5v8l-9 5-9-5z" />
      <path d="M3 8l9 5 9-5M12 13v8" />
    </svg>
  );
}

function GoIcon() {
  return (
    <svg data-icon="line" className={`${h.chev} ${m.go}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** 비었거나 못 읽었을 때 — 칸이 한 줄로 줄어든다. 제목은 낭독기에만 */
function PlainCell({ id, title, text, action }: { id: string; title: string; text: string; action?: ReactNode }) {
  return (
    <section className={m.cell} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">
        {title}
      </h2>
      <p className={m.plain}>
        <span>{text}</span>
        {action}
      </p>
    </section>
  );
}

/**
 * 지금 할 일 칸(2026-12-12 — 줄 목록 대신 한 칸): 건수 + 가장 급한 한 건. 한 건뿐이면 그 처리 화면으로 바로, 여러 건이면 지금 할 일 화면으로.
 * 가장 급한 것이 채널 인증이면 보안 줄 그대로(연초록 면 + 방패 · 제목 + 보조 한 줄 · 뱃지, signup INV-U23) 채널 탭으로 간다.
 */
function TodoCell({ list }: { list: HomeList }) {
  const n = list.count;
  if (n === null) return <PlainCell id="todo" title="지금 할 일" text="지금 할 일을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." />;
  const first = list.rows[0];
  if (n === 0 || !first) return <PlainCell id="todo" title="지금 할 일" text="지금 할 일이 없습니다." />;
  const direct = first.security === true || n === 1;
  return (
    <section className={m.cell} aria-labelledby="todo-title">
      <Link href={direct ? first.href : list.all.href} className={`${m.box} ${m.todoBox}`} data-security={first.security ? "" : undefined}>
        {first.security ? <ShieldIcon className={m.ic} /> : <BellIcon />}
        <h2 id="todo-title">지금 할 일 {n}건</h2>
        {first.security ? (
          <span className={m.sec}>
            <b>
              <KeepTail text={first.title} keep={first.titleKeep} />
            </b>
            {first.description ? <span>{first.description}</span> : null}
            {first.status ? <StatusBadge tone={first.tone ?? "plain"} text={first.status} /> : null}
          </span>
        ) : (
          <span className={m.desc}>
            {first.status ? `${first.title} · ${first.status}` : first.title}
            {n > 1 ? <span className={m.more}> 외 {n - 1}건</span> : null}
          </span>
        )}
        <GoIcon />
      </Link>
    </section>
  );
}

/** 진행 중인 선물 칸 — 건수 + 단계별 건수(0건인 단계는 테두리만). 누르면 보낸 선물 · 선물 현황으로 */
function ProgressCell({ list, failed, emptyAction }: { list: HomeList; failed: string; emptyAction?: ReactNode }) {
  const n = list.count;
  if (n === null) return <PlainCell id="progress" title="진행 중인 선물" text={failed} />;
  if (n === 0) return <PlainCell id="progress" title="진행 중인 선물" text="진행 중인 선물이 없습니다." action={emptyAction} />;
  return (
    <section className={`${m.cell} ${m.cellWide}`} aria-labelledby="progress-title">
      <Link href={list.all.href} className={`${m.box} ${m.stageBox}`}>
        <BoxIcon />
        <h2 id="progress-title">진행 중인 선물 {n}건</h2>
        {list.stages && list.stages.length > 0 ? (
          <ol className={m.cells}>
            {list.stages.map((st) => (
              <li key={st.label} data-zero={st.count === 0 ? "" : undefined}>
                <span>{st.label}</span>
                <b>{st.count}</b>
              </li>
            ))}
          </ol>
        ) : null}
        <GoIcon />
      </Link>
    </section>
  );
}

export function MemberHome({ role, nickname, stats, todo, progress, early = null, photoUrl = null, background = null }: Props) {
  // 팬은 할 일이 0건이면 칸째 뺀다. 못 읽었으면(null) 0건처럼 보이지 않게 칸을 남기고 「불러오지 못했습니다」를 보인다
  const showTodo = role === "creator" || todo.count !== 0;
  return (
    <section className={m.mine} aria-labelledby="hi">
      {/* 2026-12-10 재디자인 2안(사진 위 글자형, 시안 home-redesign-20261210) — 배경 사진이 판 전체, 아래쪽 짙은 덮개 위에 얼굴·인사·수 세 칸.
          휴대폰 폭은 사진을 2:1(팬은 3:1) 그대로 위에 두고 얼굴·인사·수는 그 아래 짙은 면(사진이 글 길이에 맞춰 잘리지 않게). 배경이 없으면 기본 배너 면 + 진한 글자 */}
      <div className={m.hero} data-bg={background ? "on" : "off"} data-role={role}>
        <div className={m.bg} aria-hidden="true">
          {background ? (
            <picture>
              <source media={WIDE_MEDIA} srcSet={background.wide} />
              <img src={background.narrow} alt="" width={1280} height={640} />
            </picture>
          ) : null}
        </div>
      <div className={m.mineHi}>
        {photoUrl ? <img className={m.face} src={photoUrl} alt="" width={96} height={96} /> : <FaceAvatar className={m.face} />}
        {/* 이름이 아직 없으면(닉네임을 정하기 전) 옛 팬 홈과 같은 인사 */}
        <div className={m.hiText}>
          <h1 id="hi">{nickname ? `${nickname}님, 반가워요` : "팬꾹에 오신 걸 환영해요"}</h1>
          {/* 초기 크리에이터만 — 혜택이 붙는지를 선물함 마감 때가 아니라 홈에서 안다(카드 fankkuk-20261210-2-d1). 첫 조각(순번)만 굵게 */}
          {early && early.length > 0 ? (
            <p className={m.early} data-early="">
              {early.map((part, i) => (
                <span key={part}>{i === 0 ? <b>{part}</b> : part}</span>
              ))}
            </p>
          ) : null}
        </div>
        <ul className={m.stats} aria-label="내 선물 현황">
          {stats.map((st) => (
            <li key={st.label}>
              <Link href={st.href} aria-label={st.count === null ? st.label : `${st.label} ${st.count}건`}>
                <span>{st.label}</span>
                {/* 못 읽은 수는 비워 두되 자리는 남긴다 — 세 칸 높이가 같게 */}
                <b>{st.count ?? " "}</b>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      </div>
      <div className={m.brief}>
        {showTodo ? <TodoCell list={todo} /> : null}
        <ProgressCell
          list={progress}
          failed={role === "fan" ? "보낸 선물을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "선물 현황을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."}
          emptyAction={
            role === "fan" ? (
              <Link className="btn btn--line btn--sm" href="/gifts/new">
                선물 보내기
              </Link>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
