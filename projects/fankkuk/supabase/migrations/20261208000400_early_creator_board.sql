-- 메인 초기 크리에이터 판의 공개 읽기(revgift-box INV-GB24 · S24~S24c, 결정 카드 fankkuk-20261207-4-d2 「추천대로」 2026-12-08).
--
-- 판은 누구나 — 로그인하지 않은 사람도 — 읽는다. 돌려주는 값은 셋뿐이다.
--   max_seats : 초기 크리에이터 한도(규칙 함수 revgift_box_rules 의 early_max_rank — 순번 표의 check 와 같은 값)
--   taken     : 찬 자리 수 = 순번 카운터의 마지막 순번. 탈퇴한 계정의 순번도 센다(빈 자리를 채우지 않는다 — INV-GB14 Q14)
--   ids       : 초기 크리에이터 가운데 크리에이터 찾기 목록에 나오는 사람의 크리에이터 ID, 순번 순서
--               (creator_rows 가 탈퇴·이용 정지·사칭 제재를 먼저 거르고, 찾기 노출(searchable)이 켜진 사람만 — find_creators 와 같은 조건).
--               list_creators 와 달리 팔로우·본인 예외를 두지 않는다 — 누가 읽든 같은 결과다.
-- 크리에이터마다의 순번 숫자·순번 받은 시각·월 사용량은 돌려주지 않는다. 순번 표·카운터 표·월 사용 표는 지금처럼 누구도 직접 읽지 못한다(권한을 바꾸지 않는다).
-- create or replace — 로컬에서 이 파일만 먼저 넣어 둔 뒤 마이그레이션을 한꺼번에 적용해도 깨지지 않게.

create or replace function public.early_creator_board()
returns table (max_seats integer, taken integer, ids uuid[])
language sql stable security definer set search_path = ''
as $$
  select (public.revgift_box_rules() ->> 'early_max_rank')::integer,
         coalesce((select k.last_rank::integer from public.early_creator_counter k where k.id), 0),
         coalesce((select array_agg(e.creator_id order by e.rank)
                     from public.early_creators e
                     join public.creator_rows() r on r.id = e.creator_id
                    where r.searchable), '{}'::uuid[]);
$$;

revoke all on function public.early_creator_board() from public;
grant execute on function public.early_creator_board() to anon, authenticated;
