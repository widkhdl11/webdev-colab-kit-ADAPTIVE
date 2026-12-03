-- 크리에이터 멈춤 기록 (creator-verification INV-V23, 2026-12-03).
-- 채널 확인 앞에서 멈춘 일을 남긴다 — 가입 마지막 화면의 「나중에 하기」, 거절된 확인 요청의 거절 코드.
-- 계정·시각·무슨 일·코드만. 입력한 채널 주소 원문·오류 문장은 남기지 않는다(남의 채널 주소일 수 있다).
-- 쓰기: record_creator_signup_stop 하나 — 로그인 토큰의 크리에이터 자신으로만, 한 시간 30줄까지(넘으면 조용히 버림).
-- 읽기: admin_creator_signup_stops(운영자만). 테이블에는 정책이 없어 직접 읽기·쓰기가 없다.
-- 여러 번 돌려도 같은 결과가 되는 문장만 쓴다(create … if not exists · create or replace).

create table if not exists public.creator_signup_stops (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  -- later_channel_new: 채널 만들기 전 「나중에 하기」 · later_channel_made: 채널을 만든 뒤(확인 칸) 「나중에 하기」 · verify_refused: 확인 요청 거절
  event text not null check (event in ('later_channel_new', 'later_channel_made', 'verify_refused')),
  -- 거절 코드(url_shape · url_unsupported · fkv06 …). 나중에 하기는 null
  code text check (code is null or code ~ '^[a-z0-9_]{1,40}$'),
  check ((event = 'verify_refused') = (code is not null))
);

create index if not exists creator_signup_stops_account_at on public.creator_signup_stops (account_id, at desc);

alter table public.creator_signup_stops enable row level security;
revoke all on public.creator_signup_stops from public, anon, authenticated;

-- 한 시간에 남기는 줄의 한도 — 화면을 되풀이해 눌러도 기록이 한없이 늘지 않게
create or replace function public.creator_signup_stop_hourly_limit()
returns integer
language sql immutable set search_path = ''
as $$ select 30 $$;

create or replace function public.record_creator_signup_stop(p_event text, p_code text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := nullif(lower(btrim(coalesce(p_code, ''))), '');
begin
  if v_uid is null then
    raise exception '로그인이 필요하다' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.role = 'creator') then
    raise exception '크리에이터만 남긴다' using errcode = '42501';
  end if;
  if p_event not in ('later_channel_new', 'later_channel_made', 'verify_refused') then
    raise exception '모르는 멈춤 종류' using errcode = '22023';
  end if;
  if p_event <> 'verify_refused' then
    v_code := null;
  elsif v_code is null or v_code !~ '^[a-z0-9_]{1,40}$' then
    raise exception '거절 코드 꼴이 아니다' using errcode = '22023';
  end if;
  if (select count(*) from public.creator_signup_stops s
       where s.account_id = v_uid and s.at > now() - interval '1 hour') >= public.creator_signup_stop_hourly_limit() then
    return;
  end if;
  insert into public.creator_signup_stops (account_id, event, code) values (v_uid, p_event, v_code);
end;
$$;

revoke all on function public.record_creator_signup_stop(text, text) from public, anon;
grant execute on function public.record_creator_signup_stop(text, text) to authenticated;
revoke all on function public.creator_signup_stop_hourly_limit() from public, anon, authenticated;

-- 운영자 읽기 — 한 계정의 최근 기록(운영자가 아니면 0줄)
create or replace function public.admin_creator_signup_stops(p_account_id uuid, p_limit integer default 20)
returns table (at timestamptz, event text, code text)
language sql stable security definer set search_path = ''
as $$
  select s.at, s.event, s.code
    from public.creator_signup_stops s
   where public.is_operator() and s.account_id = p_account_id
   order by s.at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;

revoke all on function public.admin_creator_signup_stops(uuid, integer) from public, anon;
grant execute on function public.admin_creator_signup_stops(uuid, integer) to authenticated;
