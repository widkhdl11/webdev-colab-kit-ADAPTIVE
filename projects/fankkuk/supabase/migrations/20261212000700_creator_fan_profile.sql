-- 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 (스펙 creator-fan-profile INV-CP1 · CP2 · CP3 · CP4).
-- 더하기만 한다: 새 함수 셋(안쪽 판정 하나 + 로그인 키로 부르는 읽기 둘). 기존 함수·행·칸은 지우거나 바꾸지 않는다.
-- 본인만 읽는 fan_profile(my-account INV-A13)과 사이드바 구역 함수(my_follower_fans · follower_fans_rows)는 그대로다.
-- 볼 수 있는 팬의 범위는 사이드바 구역과 같다(INV-FF1 · FF3): 로그인한 크리에이터 본인을 지금 팔로우하는 팬 계정,
-- 탈퇴(withdrawn_at)·이용 정지(account_suspended) 제외. 부르는 크리에이터도 탈퇴·정지면 아무것도 읽지 못한다.

-- 로그인한 사람이 활동 중인 크리에이터면 그 크리에이터 id, 아니면 null. 로그인 키로는 부를 수 없다(아래 revoke).
create or replace function public.active_creator_of_session()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.creators c
  join public.profiles me on me.id = c.profile_id
  where c.profile_id = auth.uid()
    and me.role = 'creator'
    and me.withdrawn_at is null
    and not public.account_suspended(me.id);
$$;

revoke all on function public.active_creator_of_session() from public, anon, authenticated;

-- INV-CP1 · CP2: 팬 한 명의 프로필. 인자는 팬 id 하나, 누가 읽는지는 로그인 세션으로만 정한다.
-- 볼 수 없는 경우(로그인 안 함 · 팬 · 운영자 · 다른 크리에이터 · 팔로우 끊음 · 정지 · 탈퇴 · 없는 id)는 모두 빈 결과 — 오류로 구별하지 않는다.
-- 칸은 여섯뿐: id · 닉네임 · 프로필 사진 경로 · 배경 사진 경로 · 자기소개 · 가입일(서울 날짜).
-- 사진은 개인정보처리방침 시행일(fan_profile_visible_from) 전이면 주지 않는다 — 사이드바 구역(INV-FF2)과 같다.
create or replace function public.creator_fan_profile(p_fan uuid)
returns table (id uuid, nickname text, photo_path text, bg_path text, intro text, joined_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         p.nickname,
         case when now() >= public.fan_profile_visible_from() then p.fan_photo_path end,
         case when now() >= public.fan_profile_visible_from() then p.fan_bg_path end,
         p.fan_intro,
         (p.created_at at time zone 'Asia/Seoul')::date
  from public.profiles p
  join public.follows f on f.fan_id = p.id and f.creator_id = public.active_creator_of_session()
  where p.id = p_fan
    and p.role = 'fan'
    and p.withdrawn_at is null
    and not public.account_suspended(p.id);
$$;

revoke all on function public.creator_fan_profile(uuid) from public, anon;
grant execute on function public.creator_fan_profile(uuid) to authenticated;

-- INV-CP3 · CP4: 로그인한 크리에이터 본인의 팔로워 전체 목록 한 쪽(20명)과 전체 수.
-- 인자: 찾을 닉네임(null 이거나 앞뒤 공백을 빼고 비면 전체, 1~12자) · 순서('gifts' 선물 많은 순 | 'name' 닉네임순) · 쪽 번호(1부터).
-- 돌려주는 모양: {"total": 전체 수, "fans": [{"id","nickname","photo_path"}, …]} — 줄의 칸은 셋. 선물 횟수는 정렬에만 쓰고 내보내지 않는다(INV-FF3 과 같은 이유).
-- 같은 순서 값이면 닉네임, 그다음 팬 id 로 정해 쪽을 넘겨도 겹치거나 빠지지 않는다. 닉네임순은 DB 기본 정렬.
-- 찾기는 「들어 있는지」(대소문자 무시)를 strpos 로 본다 — like 를 쓰지 않아 % _ \ 가 글자 그대로다(INV-CP4).
-- 크리에이터가 아니거나 정지·탈퇴면 {"total":0,"fans":[]}.
create or replace function public.my_follower_fans_page(p_q text, p_sort text, p_page integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_creator uuid;
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_size constant integer := 20; -- 앱 FOLLOWER_PAGE_SIZE 와 같은 값
  v_total integer;
  v_fans jsonb;
begin
  if v_q is not null and char_length(v_q) > 12 then
    raise exception 'my_follower_fans_page: 찾을 닉네임은 12자까지입니다' using errcode = '22023';
  end if;
  if p_sort is null or p_sort not in ('gifts', 'name') then
    raise exception 'my_follower_fans_page: 순서 값이 틀렸습니다' using errcode = '22023';
  end if;
  if p_page is null or p_page < 1 then
    raise exception 'my_follower_fans_page: 쪽 번호는 1부터입니다' using errcode = '22023';
  end if;

  v_creator := public.active_creator_of_session();
  if v_creator is null then
    return jsonb_build_object('total', 0, 'fans', '[]'::jsonb);
  end if;

  with fans as (
    select p.id, p.nickname, p.fan_photo_path
    from public.follows f
    join public.profiles p on p.id = f.fan_id
    where f.creator_id = v_creator
      and p.role = 'fan' and p.withdrawn_at is null and not public.account_suspended(p.id)
      and (v_q is null or strpos(lower(p.nickname), lower(v_q)) > 0)
  ),
  gifts as (
    select o.fan_id, count(*)::integer as n
    from public.orders o
    where p_sort = 'gifts'
      and o.creator_id = v_creator
      and public.follow_gift_counted(o.registered_at, o.status, o.inspection_result)
    group by o.fan_id
  ),
  ranked as (
    select fans.id, fans.nickname, fans.fan_photo_path,
           row_number() over (
             order by case when p_sort = 'gifts' then coalesce(g.n, 0) else 0 end desc, fans.nickname, fans.id
           ) as ord
    from fans
    left join gifts g on g.fan_id = fans.id
  )
  select (select count(*) from ranked)::integer,
         coalesce(
           (select jsonb_agg(
                     jsonb_build_object(
                       'id', r.id,
                       'nickname', r.nickname,
                       'photo_path', case when now() >= public.fan_profile_visible_from() then r.fan_photo_path end
                     ) order by r.ord)
            from ranked r
            where r.ord > (p_page - 1)::bigint * v_size and r.ord <= p_page::bigint * v_size),
           '[]'::jsonb)
    into v_total, v_fans;

  return jsonb_build_object('total', v_total, 'fans', v_fans);
end;
$$;

revoke all on function public.my_follower_fans_page(text, text, integer) from public, anon;
grant execute on function public.my_follower_fans_page(text, text, integer) to authenticated;
