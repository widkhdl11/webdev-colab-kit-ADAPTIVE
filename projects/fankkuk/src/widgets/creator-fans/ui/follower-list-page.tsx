import Link from "next/link";
import { fanImageUrl } from "@/entities/fan/model/fan-profile";
import {
  creatorFanHref,
  FOLLOWER_LIST_HREF,
  FOLLOWER_QUERY_MAX,
  followerListHref,
  followerPageCount,
  type FollowerListQuery,
  type FollowerPage,
} from "@/entities/fan/model/creator-fan-profile";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { CopyPageLink } from "./copy-page-link";
import { SortSelect } from "./sort-select";
import s from "./creator-fans.module.css";

// 팔로워 전체 목록(스펙 creator-fan-profile INV-CP3 · CP4, 승인 시안 creator-fan-page-20261212 「팔로워 전체 목록」).
// 수천 명 중 한 명을 찾는 화면 — 닉네임 찾기와 순서를 맨 위에, 결과는 20명씩 쪽으로. 줄에는 사진과 닉네임만(선물 수 없음), 누르면 팬 프로필.
// 찾기·순서·쪽은 모두 주소 뒤 값이라(GET 양식과 링크) 팬 프로필에서 뒤로 오면 같은 쪽이다.

const TITLE = "나를 팔로우한 팬";
const nf = (n: number) => n.toLocaleString("ko-KR");

export function FollowerListPage({
  query,
  page,
  storageBase,
  myPageHref,
}: {
  query: FollowerListQuery;
  page: FollowerPage;
  storageBase: string;
  /** 「내 팬꾹」 공개 페이지 경로 — 0명일 때 복사할 주소. 없으면 복사 버튼을 두지 않는다 */
  myPageHref: string | null;
}) {
  // 팔로워 0명(찾기 없이 0명) — 찾기·순서는 쓸 데가 없어 두지 않는다(design-prompt 6-6), 다음 행동은 링크 복사(9-2)
  if (page.total === 0 && !query.q) {
    return (
      <div className={s.list}>
        <div className={s.lhead}>
          <h1>{TITLE}</h1>
          <span className={s.count}>0명</span>
        </div>
        <div className={`${s.box} ${s.empty}`}>
          <h2>아직 나를 팔로우한 팬이 없습니다</h2>
          {myPageHref ? <CopyPageLink href={myPageHref} /> : null}
        </div>
      </div>
    );
  }

  const pages = followerPageCount(page.total);
  return (
    <div className={s.list}>
      <div className={s.lhead}>
        <h1>{TITLE}</h1>
      </div>
      <form className={s.lctl} role="search" action={FOLLOWER_LIST_HREF} method="get">
        <label className={s.fld}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">닉네임 검색</span>
          <input type="search" name="q" placeholder="닉네임 검색" defaultValue={query.q ?? ""} maxLength={FOLLOWER_QUERY_MAX} autoComplete="off" />
        </label>
        <SortSelect value={query.sort} />
      </form>
      <div className={s.res}>
        {page.total === 0 ? (
          <>
            <p className="sr-only" aria-live="polite">
              검색 결과 0명
            </p>
            <div className={`${s.box} ${s.empty}`}>
              <h2>‘{query.q}’에 맞는 팬이 없습니다</h2>
              <Link className="btn btn--line" href={followerListHref({ q: null, sort: query.sort, page: 1 })}>
                검색 지우기
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className={s.count} aria-live="polite">
              {query.q ? `검색 결과 ${nf(page.total)}명` : `${nf(page.total)}명`}
            </p>
            <div className={s.box}>
              <ul className={s.flist}>
                {page.fans.map((f) => {
                  const photoUrl = fanImageUrl(storageBase, f.photoPath);
                  return (
                    <li key={f.id}>
                      <Link className={s.frow} href={creatorFanHref(f.id)}>
                        {photoUrl ? <img className={`face ${s.av}`} src={photoUrl} alt="" width={240} height={240} /> : <FaceAvatar className={`face ${s.av}`} />}
                        <span className={s.n} title={f.nickname}>
                          {f.nickname}
                        </span>
                        <svg className={s.go} viewBox="0 0 24 24" aria-hidden="true">
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            {pages > 1 ? <Pager query={query} pages={pages} /> : null}
          </>
        )}
      </div>
    </div>
  );
}

/** 쪽 이동 — 이전 · 1 · … · 앞뒤 · … · 마지막 · 다음. 휴대폰은 이전·1·현재·마지막·다음 다섯 칸(시안) */
function Pager({ query, pages }: { query: FollowerListQuery; pages: number }) {
  const p = query.page;
  const href = (n: number) => followerListHref({ ...query, page: n });
  const num = (n: number, hideSm = false) => (
    <Link key={n} className={`${s.pgb}${hideSm ? ` ${s.hideSm}` : ""}`} href={href(n)} aria-label={`${n}쪽`} aria-current={n === p ? "page" : undefined}>
      {n}
    </Link>
  );
  const edge = (label: string, to: number, off: boolean) =>
    off ? (
      <span className={s.pgb} aria-disabled="true">
        {label}
      </span>
    ) : (
      <Link className={s.pgb} href={href(to)}>
        {label}
      </Link>
    );
  return (
    <nav className={s.pg} aria-label="쪽 이동">
      {edge("이전", p - 1, p <= 1)}
      {num(1)}
      {p > 3 ? (
        <span className={`${s.gap} ${s.hideSm}`} aria-hidden="true">
          …
        </span>
      ) : null}
      {p > 2 ? num(p - 1, true) : null}
      {p > 1 && p < pages ? num(p) : null}
      {p < pages - 1 ? num(p + 1, true) : null}
      {p < pages - 2 ? (
        <span className={`${s.gap} ${s.hideSm}`} aria-hidden="true">
          …
        </span>
      ) : null}
      {pages > 1 ? num(pages) : null}
      {edge("다음", p + 1, p >= pages)}
    </nav>
  );
}
