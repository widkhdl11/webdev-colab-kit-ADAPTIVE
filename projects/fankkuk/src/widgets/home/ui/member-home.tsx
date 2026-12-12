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
// (인사 + 수 세 칸 + 지금 할 일 · 진행 중인 선물). 배너부터 아래는 로그인 전 메인과 같은 화면이다 — 라우트가 LandingPage 의 top 칸에 이 구역을 넣는다
// (2026-12-09 사용자 「메인배너 아래 디자인은 다 통일시켜. 같은 화면을 공유하는거다」).
// 비어 있는 목록은 한 줄로 줄어 아래 구역을 밀지 않는다(구조 A). 폭은 본문 기둥 --col-list.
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

function Chev() {
  return (
    <svg data-icon="line" className={h.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** 목록 하나 — 머리(제목 · 모두 보기) + 줄들. 줄 모양은 옛 역할 홈 목록 그대로(home.module.css .rows) — 줄 전체가 누르는 칸, 상태는 색 뱃지(design-rules 35절) */
function ListBlock({ id, title, list, empty, failed, emptyAction }: { id: string; title: (n: number) => string; list: HomeList; empty: string; failed: string; emptyAction?: ReactNode }) {
  const n = list.count;
  return (
    <section className={m.list} aria-labelledby={`${id}-title`}>
      <div className={m.listHead}>
        <h2 id={`${id}-title`}>{n && n > 0 ? title(n) : title(0)}</h2>
        {n && n > 0 ? (
          <Link className={m.all} href={list.all.href}>
            {list.all.label} ({n}건)
          </Link>
        ) : null}
      </div>
      {n && n > 0 ? (
        <ul className={`${h.rows} ${m.rows}`} aria-labelledby={`${id}-title`}>
          {list.rows.map((row) => (
            <li key={row.id}>
              <Link href={row.href} className={row.security ? `${h.row} ${h.secRow}` : h.row} data-security={row.security ? "" : undefined}>
                {row.security ? <ShieldIcon className={h.shield} /> : null}
                <span className={h.w}>
                  <b>
                    <KeepTail text={row.title} keep={row.titleKeep} />
                  </b>
                  {row.description ? <span>{row.description}</span> : null}
                </span>
                {row.status ? <StatusBadge tone={row.tone ?? "plain"} text={row.status} /> : null}
                <Chev />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        // 비었을 때 — 목록 자리가 한 줄로 줄어든다. 못 읽었으면 「0건」처럼 보이지 않게 따로 쓴다
        <p className={m.emptyLine}>
          <span>{n === null ? failed : empty}</span>
          {n === 0 ? emptyAction : null}
        </p>
      )}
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
      {showTodo ? (
        <ListBlock
          id="todo"
          title={(n) => (n > 0 ? `지금 할 일 ${n}건` : "지금 할 일")}
          list={todo}
          empty="지금 할 일이 없습니다."
          failed="지금 할 일을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
        />
      ) : null}
      <ListBlock
        id="progress"
        title={() => "진행 중인 선물"}
        list={progress}
        empty="진행 중인 선물이 없습니다."
        failed={role === "fan" ? "보낸 선물을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "선물 현황을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."}
        emptyAction={
          role === "fan" ? (
            <Link className="btn btn--line btn--sm" href="/gifts/new">
              선물 보내기
            </Link>
          ) : undefined
        }
      />
    </section>
  );
}
