-- 크리에이터 사이드바 「나를 팔로우한 팬」 구역 읽기 (스펙 sidebar-follow-autocomplete INV-FF1 · FF2 · FF3 · FF4 · FF7).
-- 더하기만 한다: follows(creator_id) 색인과 새 함수 셋. 역조공 팔로워 목록 함수(my_revgift_followers)는 건드리지 않는다.

-- 크리에이터 쪽에서 팔로워를 찾는 읽기 — 기본 키(fan_id, creator_id)는 팬 쪽에서만 빠르다.
create index if not exists follows_creator_id_idx on public.follows (creator_id);

-- 팬 프로필(사진)이 팔로우한 크리에이터에게 보이기 시작하는 때 — 개인정보처리방침 2026-12-12 판 시행일(카드 d3, 2026-12-12 결정).
-- 처음 값은 2027-01-11 이었고, 2026-12-12 사용자 「바로 시행」으로 공지 당일 서울 0시로 당겼다(운영 적용 전이라 이 파일을 고쳤다).
-- 앱 상수 FAN_PROFILE_VISIBLE_FROM(src/entities/fan/model/fan-profile-visibility.ts)과 같아야 한다 — 통합 시험이 맞대어 본다.
create or replace function public.fan_profile_visible_from()
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select timestamptz '2026-12-12 00:00:00+09';
$$;

-- 크리에이터 한 명의 구역 줄 — 기준 시각을 받아서 시험이 시행 전후를 볼 수 있다. 로그인 키로는 부를 수 없다(아래 revoke).
-- 대상: 지금 팔로우하는 팬 계정 중 탈퇴·이용 정지가 아닌 사람. 위 3명 = 나에게 보낸 세는 선물이 많은 순(1번 이상만, 같으면 더 최근 → id),
-- 나머지는 부를 때마다 무작위로 골라 섞는다. 최대 10행(앱 FOLLOW_ZONE_MAX). 반환 칸은 셋과 순서(ord) — 바깥 함수가 ord 로 정렬한다(행 순서는 정렬 없이 보장되지 않는다).
-- 선물 수는 이 크리에이터에게 온 주문을 한 번만 팬별로 묶어 붙인다(팔로워마다 주문을 다시 훑지 않는다 — code-reviewer 2026-12-12).
-- 탈퇴·정지 거르기는 자르기(limit) 전에 둔다 — 자른 뒤 거르면 10명이 안 될 수 있다. 싼 조건(role·withdrawn_at)을 앞에 쓴다.
create or replace function public.follower_fans_rows(p_creator uuid, p_now timestamptz)
returns table (id uuid, nickname text, photo_path text, ord bigint)
language sql
volatile
security definer
set search_path = ''
as $$
  with gifts as (
    select o.fan_id, count(*)::integer as n, max(o.registered_at) as last_at
    from public.orders o
    where o.creator_id = p_creator
      and public.follow_gift_counted(o.registered_at, o.status, o.inspection_result)
    group by o.fan_id
  ),
  fans as (
    select p.id, p.nickname, p.fan_photo_path, coalesce(g.n, 0) as n, g.last_at
    from public.follows f
    join public.profiles p on p.id = f.fan_id
    left join gifts g on g.fan_id = f.fan_id
    where f.creator_id = p_creator
      and p.role = 'fan' and p.withdrawn_at is null and not public.account_suspended(p.id)
  ),
  top as (
    select fans.id, fans.nickname, fans.fan_photo_path,
           row_number() over (order by fans.n desc, fans.last_at desc nulls last, fans.id) as ord
    from fans
    where fans.n > 0
    order by fans.n desc, fans.last_at desc nulls last, fans.id
    limit 3
  ),
  rest as (
    select fans.id, fans.nickname, fans.fan_photo_path
    from fans
    where not exists (select 1 from top t where t.id = fans.id)
    order by random()
    limit 10 - (select count(*) from top)
  ),
  chosen as (
    select top.id, top.nickname, top.fan_photo_path, top.ord from top
    union all
    select rest.id, rest.nickname, rest.fan_photo_path, 3 + row_number() over () from rest
  )
  select chosen.id,
         chosen.nickname,
         case when p_now >= public.fan_profile_visible_from() then chosen.fan_photo_path end,
         chosen.ord
  from chosen
  order by chosen.ord;
$$;

revoke all on function public.fan_profile_visible_from() from public, anon, authenticated;
revoke all on function public.follower_fans_rows(uuid, timestamptz) from public, anon, authenticated;

-- 로그인한 크리에이터 본인의 구역 줄. 인자를 받지 않는다 — 누구의 목록인지는 로그인 세션으로만 정한다.
-- 크리에이터가 아닌 계정(팬)이 부르면 빈 목록이다.
create or replace function public.my_follower_fans()
returns table (id uuid, nickname text, photo_path text)
language sql
volatile
security definer
set search_path = ''
as $$
  select r.id, r.nickname, r.photo_path
  from public.creators c
  join public.profiles me on me.id = c.profile_id
  cross join lateral public.follower_fans_rows(c.id, now()) as r
  where c.profile_id = auth.uid()
    and me.role = 'creator'
    -- 탈퇴·이용 정지된 크리에이터는 세션이 남아 있어도 팔로워 닉네임·사진을 읽지 못한다(security-reviewer 2026-12-12)
    and me.withdrawn_at is null
    and not public.account_suspended(me.id)
  order by r.ord;
$$;

revoke all on function public.my_follower_fans() from public, anon;
grant execute on function public.my_follower_fans() to authenticated;
