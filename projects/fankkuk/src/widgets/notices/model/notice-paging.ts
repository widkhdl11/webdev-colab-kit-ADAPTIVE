// 공지 목록의 쪽 번호와 대표 주소(canonical).
// 2026-12-01 사용자: 1쪽은 /notices(?page=1 로 열어도), 2쪽부터는 /notices?page=N. page 외의 쿼리(?ref= 등)는 대표 주소에 넣지 않는다.
// 쪽 번호는 「1 이상의 정수 글자」만 받는다 — 2abc·2.5 를 2쪽으로 읽으면 같은 쪽이 여러 주소로 갈린다. 그 밖은 1쪽.
// 공지 수를 넘는 쪽은 마지막 쪽을 보여 준다(지금 동작). exists 는 그 쪽이 실제로 있는지다 — 없는 쪽의 응답을 바꿀지는 사용자 결정 대기.

export const NOTICE_PAGE_SIZE = 8;

export type NoticePaging = { page: number; pageCount: number; canonical: string; exists: boolean };

export function noticePaging(raw: string | string[] | undefined, total: number): NoticePaging {
  const pageCount = Math.max(1, Math.ceil(total / NOTICE_PAGE_SIZE));
  const asked = typeof raw === "string" && /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : 1;
  const page = Math.min(asked, pageCount);
  return { page, pageCount, canonical: page === 1 ? "/notices" : `/notices?page=${page}`, exists: asked <= pageCount };
}
