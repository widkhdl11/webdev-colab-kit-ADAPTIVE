import Link from "next/link";
import { MEMBER_QUERY_MAX, MEMBER_VIEWS, memberViewHref, type AdminMemberRow, type MemberFilter } from "@/entities/member/model/admin-member";
import { formatDotDate } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { formatDayTime, LinkText, NO_NICKNAME, ROLE_LABEL, SignatureTag, StatusTag, VerificationTag } from "./member-cells";
import m from "./members-panel.module.css";

// 운영자 「회원」 목록 (member-admin INV-MA1~MA4). 배치는 운영자 화면의 「상태 탭 + 표」.
// 탭(전체 · 팬 · 크리에이터 · 채널 확인 대기 · 탈퇴)과 가입일·찾기는 주소 값으로 서버가 다시 읽는다 — 거르기는 DB 가 한다.
// 상태 칸은 정상 · 이용 정지(member-suspension). 「최근 로그인」 열은 대표에게만 그린다(INV-MA2 — 직원에게는 DB 가 값을 주지 않는다). 탈퇴 줄은 「탈퇴한 회원」·구분·탈퇴일만(INV-MA4).
// 주소·실명·이메일·전화 칸은 없다(INV-MA1).

type Props = { rows: readonly AdminMemberRow[]; filter: MemberFilter; showLastSignIn: boolean };

function SearchIcon() {
  return (
    <svg data-icon="line" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle data-duo="" cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function WithdrawnTable({ rows }: { rows: readonly Extract<AdminMemberRow, { status: "withdrawn" }>[] }) {
  return (
    <div className={a.tblWrap}>
      <table className={a.tbl} style={{ minWidth: 480 }}>
        <caption className="sr-only">탈퇴한 회원 — 최근 탈퇴 순</caption>
        <thead>
          <tr>
            <th scope="col">닉네임</th>
            <th scope="col">구분</th>
            <th scope="col">탈퇴일</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={3} className={a.empty}>
                탈퇴한 회원이 없어요.
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={`${r.withdrawnAt}-${i}`}>
                <td>탈퇴한 회원</td>
                <td>{ROLE_LABEL[r.role]}</td>
                <td className={`${a.mono} ${a.nowrap}`}>{formatDotDate(r.withdrawnAt)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function ActiveTable({ rows, showLastSignIn }: { rows: readonly Exclude<AdminMemberRow, { status: "withdrawn" }>[]; showLastSignIn: boolean }) {
  const cols = showLastSignIn ? 9 : 8;
  return (
    <div className={a.tblWrap}>
      <table className={a.tbl} style={{ minWidth: 1040 }}>
        <caption className="sr-only">회원 — 최근 가입 순</caption>
        <thead>
          <tr>
            <th scope="col">닉네임</th>
            <th scope="col">구분</th>
            <th scope="col">가입일</th>
            {showLastSignIn && <th scope="col">최근 로그인</th>}
            <th scope="col">상태</th>
            <th scope="col">채널 확인</th>
            <th scope="col">승인 서명 연결</th>
            <th scope="col">팬꾹 링크</th>
            <th scope="col">
              <span className="sr-only">상세</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={cols} className={a.empty}>
                조건에 맞는 회원이 없어요.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className={m.who}>
                    <b>{r.nickname ?? NO_NICKNAME}</b>
                    <span className={`${a.mono} ${a.sub}`}>{r.loginId}</span>
                  </div>
                </td>
                <td>{ROLE_LABEL[r.role]}</td>
                <td className={`${a.mono} ${a.nowrap}`}>{formatDotDate(r.joinedAt)}</td>
                {showLastSignIn && <td className={`${a.mono} ${a.nowrap}`}>{r.lastSignInAt ? formatDayTime(r.lastSignInAt) : <span className={a.faint}>—</span>}</td>}
                <td>
                  <StatusTag status={r.status} />
                </td>
                <td>{r.creator ? <VerificationTag facts={r.creator} /> : <span className={a.faint}>—</span>}</td>
                <td>{r.creator ? <SignatureTag facts={r.creator} /> : <span className={a.faint}>—</span>}</td>
                <td>{r.creator ? <LinkText facts={r.creator} /> : <span className={a.faint}>—</span>}</td>
                <td className={a.act}>
                  <Link className={`${a.btn} ${a.btnSm} ${a.btnLine}`} href={`/admin/members/${r.id}`} aria-label={`${r.nickname ?? r.loginId} 상세`}>
                    상세
                  </Link>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function MembersPanel({ rows, filter, showLastSignIn }: Props) {
  const withdrawnView = filter.view === "withdrawn";
  const active = rows.flatMap((r) => (r.status !== "withdrawn" ? [r] : []));
  const withdrawn = rows.flatMap((r) => (r.status === "withdrawn" ? [r] : []));
  return (
    <>
      <div className={a.pageHead}>
        <div>
          <h1>회원</h1>
        </div>
      </div>

      <div className={a.stack}>
        <div className={a.toolbar}>
          <nav className={a.tabs} aria-label="회원 거르기">
            {MEMBER_VIEWS.map((t) => (
              <Link key={t.key} href={memberViewHref(filter, t.key)} className={`${a.tab} ${m.tabLink}`} aria-current={filter.view === t.key ? "page" : undefined}>
                {t.label}
              </Link>
            ))}
          </nav>
          <form className={m.filters} method="get" action="/admin/members" role="search">
            {filter.view !== "all" && <input type="hidden" name="view" value={filter.view} />}
            {!withdrawnView && (
              <>
                <label className={m.dateField}>
                  <span>가입일</span>
                  <input className={a.input} type="date" name="from" defaultValue={filter.from ?? ""} aria-label="가입일 처음" />
                </label>
                <span aria-hidden="true">~</span>
                <input className={`${a.input} ${m.date}`} type="date" name="to" defaultValue={filter.to ?? ""} aria-label="가입일 끝" />
              </>
            )}
            <div className={a.search}>
              <label className="sr-only" htmlFor="member-search">
                아이디 또는 닉네임 검색
              </label>
              <SearchIcon />
              <input id="member-search" type="search" name="q" placeholder="아이디 · 닉네임 검색" autoComplete="off" maxLength={MEMBER_QUERY_MAX} defaultValue={filter.query} />
            </div>
            <button type="submit" className={`${a.btn} ${a.btnSm} ${a.btnInk}`}>
              찾기
            </button>
          </form>
        </div>

        <section aria-labelledby="h-members">
          <div className={a.sectionH}>
            <h2 id="h-members">
              {MEMBER_VIEWS.find((t) => t.key === filter.view)?.label} <span>{rows.length}명</span>
            </h2>
          </div>
          {withdrawnView ? <WithdrawnTable rows={withdrawn} /> : <ActiveTable rows={active} showLastSignIn={showLastSignIn} />}
        </section>
      </div>
    </>
  );
}
