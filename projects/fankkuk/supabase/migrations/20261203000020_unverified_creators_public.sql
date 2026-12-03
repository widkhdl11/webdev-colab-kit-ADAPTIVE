-- 확인 전 크리에이터도 공개한다 (docs/specs/creator-verification.md INV-V22 — 2026-12-03 다시 씀 · signup INV-U5 · creator-link INV-E5).
--
-- 확인됨(identity_verified)은 더 이상 보이게 하거나 선물을 받게 하는 조건이 아니다. 공개 조건은 셋이다 —
--   채널이 있음(이름 = 닉네임이 빈 값이 아님, signup INV-U21) · 탈퇴하지 않음(withdrawn_at 비어 있음) · 이용 정지 아님(member-suspension INV-MS5),
--   그리고 사칭·규칙 위반으로 승인이 취소된 채가 아님(creator_verification_sanctioned — INV-V10, 2026-12-04 카드 fankkuk-20261203-4-d2 「추천대로」).
-- 예전 조건 「c.identity_verified」 자리를 이 넷으로 바꾼다. 탈퇴 처리가 identity_verified 를 끄던 것이 탈퇴 숨김을 겸했으므로 withdrawn_at 으로 옮겨 본다.
--
-- 무엇을 바꾸나
--   1) creator_rows — 확인됨 값(verified)을 끝 칸으로 돌려준다(반환 모양이 바뀌어 지우고 다시 만든다). 그 위의 list_creators · find_creators ·
--      creator_by_id · list_other_creators 도 같은 칸을 더해 다시 만든다(권한은 20261016000004 와 같게).
--      find_creators 만 확인된 크리에이터를 앞에 세운다(INV-V22 ②) — 같은 묶음 안은 creator_rows 의 원래 순서(만든 때·id).
--   2) 공개 읽기 resolve_creator_handle · find_creators_look · creator_looks · creator_link_extras · creator_receiving · creator_hard_items ·
--      creator_reply_wall · creator_month_fan_total · my_together, 팔로우 set_follow — 20261203000002 의 정의에서 조건만 바꿨다.
--      creator_link_extras 의 채널 칸(플랫폼·키·주소·확인 날짜)은 확인된 크리에이터에게만 준다 — 확인 전이면 빈 값(확인된 채널 아이콘을 그리지 않게).
--   3) register_order — 20261108000001 의 정의에서 「확인됨이 아니면 거부」를 「공개 조건이 아니면 거부」로만 바꿨다. 이용 정지는 줄 넣기 트리거
--      (reject_for_suspended)가 따로 거부한다. 채널 이사 중 거부(cv_moving)·승인 서명 연결 전 거부는 그대로다.
--   4) verifying_creator_by_handle(「채널 확인 중」 페이지 읽기)을 지운다 — 그 페이지가 없어졌다.
--
-- 그대로 두는 것: moving_creator_ids·cv_moving(이사는 확인된 크리에이터만의 일) · 운영자 목록·확인 관리(cv_*) · 탈퇴 처리 · early_creators_backfill.

set check_function_bodies = off;

-- ── 0) 사칭·규칙 위반 취소 판정 (INV-V10, 2026-12-04) ─────────
-- 가장 최근 승인 취소(승인된 신청 가운데 revoked_at 이 가장 늦은 줄)의 사유가 「채널 주인이 아니라는 문의가 확인됨」(not_owner_confirmed)
-- 또는 「규칙 위반」(policy_violation)이고 지금 확인됨이 거짓이면 참 — 공개 읽기·팔로우·새 선물 등록이 막힌다(이용 정지와 같은 자리).
-- 다시 승인되면(확인됨 참) 풀린다. 다른 사유의 취소는 확인 전과 같다(체크만 빠지고 공개). 이미 등록된 주문은 건드리지 않는다.

create index if not exists cva_account_revoked on public.creator_verification_applications (account_id, revoked_at desc)
  where status = 'approved' and revoked_at is not null;

create or replace function public.creator_verification_sanctioned(p_creator_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select not c.identity_verified
           and coalesce((select a.reason_code in ('not_owner_confirmed', 'policy_violation')
                           from public.creator_verification_applications a
                          where a.account_id = c.profile_id and a.status = 'approved' and a.revoked_at is not null
                          order by a.revoked_at desc, a.id desc
                          limit 1), false)
    from public.creators c
    where c.id = p_creator_id), false);
$$;
revoke all on function public.creator_verification_sanctioned(uuid) from public, anon, authenticated;

-- ── 1) 찾기·목록 본체 ─────────────────────────────────

drop function if exists public.list_creators();
drop function if exists public.find_creators();
drop function if exists public.creator_by_id(uuid);
drop function if exists public.list_other_creators(uuid, integer);
drop function if exists public.creator_rows(uuid);

create function public.creator_rows(p_only uuid default null)
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, searchable boolean, profile_id uuid, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.slug, c.name, c.channel, c.channel_title,
         coalesce((select array_agg(o.name order by o.position, o.created_at, o.id)
                     from public.creator_tags t
                     join public.creator_tag_options o on o.id = t.option_id
                    where t.creator_id = c.id and not o.hidden), '{}'::text[])
         || coalesce((select array_agg(x.tag)
                        from public.creator_custom_tags x
                       where x.creator_id = c.id and public.creator_tag_text_problem(x.tag) is null
                         and not exists (select 1 from public.creator_tag_options h
                                         where h.hidden and public.creator_tag_key(h.name) = public.creator_tag_key(x.tag))), '{}'::text[]),
         c.intro, c.alias, c.avg_approval_hours, c.face_tone,
         (select round(avg(extract(epoch from (o.approved_at - o.registered_at)) / 60))::integer
            from public.orders o
           where o.creator_id = c.id and o.approved_at is not null and o.registered_at is not null),
         c.searchable, c.profile_id,
         (select h.handle from public.creator_handles h where h.creator_id = c.id and h.retired_until is null),
         c.photo_path,
         c.personal_color, c.fan_color,
         c.identity_verified
  from public.creators c
  where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
    and (p_only is null or c.id = p_only)
  order by c.created_at, c.id;
$$;

create function public.list_creators()
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color, r.verified
  from public.creator_rows() r
  where r.searchable
     or r.profile_id = auth.uid()
     or exists (select 1 from public.follows f where f.creator_id = r.id and f.fan_id = auth.uid());
$$;

-- INV-V22 ②: 확인된 크리에이터가 앞. 같은 묶음 안은 creator_rows 가 낸 순서(ordinality) 그대로
create function public.find_creators()
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color, r.verified
  from public.creator_rows() with ordinality r
  where r.searchable
  order by r.verified desc, r.ordinality;
$$;

create function public.creator_by_id(p_id uuid)
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color, r.verified
  from public.creator_rows(p_id) r;
$$;

create function public.list_other_creators(p_exclude uuid, p_limit integer)
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color, r.verified
  from (
    select c.id, c.created_at
    from public.creators c
    where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
      and c.id is distinct from p_exclude
      and (c.searchable
           or c.profile_id = auth.uid()
           or exists (select 1 from public.follows f where f.creator_id = c.id and f.fan_id = auth.uid()))
    order by c.created_at, c.id
    limit greatest(1, least(coalesce(p_limit, 6), 12))
  ) pick
  cross join lateral public.creator_rows(pick.id) r
  order by pick.created_at, pick.id;
$$;

revoke all on function public.creator_rows(uuid) from public, anon, authenticated;
revoke all on function public.list_creators() from public;
revoke all on function public.find_creators() from public;
revoke all on function public.creator_by_id(uuid) from public;
revoke all on function public.list_other_creators(uuid, integer) from public;
grant execute on function public.list_creators() to anon, authenticated;
grant execute on function public.find_creators() to anon, authenticated;
grant execute on function public.creator_by_id(uuid) to anon, authenticated;
grant execute on function public.list_other_creators(uuid, integer) to anon, authenticated;

-- ── 2) 공개 읽기·팔로우 — 조건만 바꾼다 ─────────────────

create or replace function public.resolve_creator_handle(p_handle text)
returns table (creator_id uuid, handle text)
language sql stable security definer set search_path = ''
as $$
  select h.creator_id, cur.handle
  from public.creator_handles h
  join public.creators c on c.id = h.creator_id
    and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
  join public.creator_handles cur on cur.creator_id = h.creator_id and cur.retired_until is null
  where h.handle = lower(coalesce(p_handle, ''))
    and (h.retired_until is null or h.retired_until > now());
$$;

drop function if exists public.verifying_creator_by_handle(text);

create or replace function public.find_creators_look()
returns table (id uuid, bg_path text, symbol_path text, fan_name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.bg_path, c.symbol_path, c.fan_name
  from public.creators c
  where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) and c.searchable;
$$;

create or replace function public.creator_looks(p_ids uuid[])
returns table (id uuid, bg_path text, symbol_path text, fan_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(cardinality(p_ids), 0) > 200 then
    raise exception 'creator_looks: 한 번에 200개까지' using errcode = '22023';
  end if;
  return query
    select c.id, c.bg_path, c.symbol_path, c.fan_name
    from public.creators c
    where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) and c.id = any (p_ids);
end;
$$;

-- 채널 칸은 확인된 크리에이터에게만(INV-V22 ① — 확인된 채널 아이콘·풀이는 확인됨일 때만 그린다)
create or replace function public.creator_link_extras(p_creator_id uuid)
returns table (fan_name text, platform text, channel_key text, channel_url text, verified_on date, bg_path text, symbol_path text, preview_pick text)
language sql stable security definer set search_path = ''
as $$
  select c.fan_name,
         case when c.identity_verified then c.platform end,
         case when c.identity_verified then c.channel_key end,
         case when c.identity_verified then c.channel_url end,
         case when c.identity_verified then
           (select (max(e.at) at time zone 'Asia/Seoul')::date
              from public.creator_verification_events e
             where e.creator_id = c.id and e.action = 'approve') end,
         c.bg_path, c.symbol_path, c.preview_pick
  from public.creators c
  where c.id = p_creator_id and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id);
$$;

create or replace function public.creator_receiving(p_ids uuid[])
returns table (id uuid, resume_on date, birthday_month integer, birthday_day integer, anniversaries jsonb)
language sql stable security definer set search_path = ''
as $$
  select c.id,
         case when c.resume_on > public.receiving_today() then c.resume_on end,
         c.birthday_month::integer, c.birthday_day::integer,
         coalesce((select jsonb_agg(jsonb_build_object('name', a.name, 'month', a.month, 'day', a.day) order by a.position)
                     from public.creator_anniversaries a
                    where a.creator_id = c.id and public.creator_tag_text_problem(a.name) is null), '[]'::jsonb)
  from public.creators c
  where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) and c.id = any(p_ids)
  order by c.created_at, c.id;
$$;

create or replace function public.creator_hard_items(p_ids uuid[])
returns table (id uuid, categories text[], reason text, action text)
language sql stable security definer set search_path = ''
as $$
  select c.id, h.categories, h.reason, h.action
  from public.creator_hard_items h
  join public.creators c on c.id = h.creator_id
  where c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) and c.id = any(p_ids)
    and public.hard_items_live(h.ends_on, public.receiving_today())
  order by c.created_at, c.id;
$$;

create or replace function public.creator_reply_wall(p_creator_id uuid)
returns table (phrase text, line text, replied_on date, fan_nickname text)
language sql stable security definer set search_path = ''
as $$
  select r.phrase, r.line,
         public.receiving_today_at(r.replied_at),
         case when r.fan_show_nickname then f.nickname end
  from public.gift_replies r
  join public.orders o on o.id = r.order_id
  join public.creators c on c.id = o.creator_id
  join public.profiles f on f.id = o.fan_id
  where o.creator_id = p_creator_id
    and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) and c.profile_id is not null
    and c.reply_wall_visible
    and r.fan_public
    and r.phrase is not null
    and public.receiving_today_at(r.received_at) + 3 <= public.receiving_today()
  order by r.replied_at desc, r.box_id
  limit 20;
$$;

create or replace function public.creator_month_fan_total(p_creator_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(distinct o.fan_id)::integer
  from public.orders o
  join public.creators c on c.id = o.creator_id
    and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
  where o.creator_id = p_creator_id
    and public.gift_was_sent(o.status, o.registered_at)
    and o.registered_at >= (date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
$$;

create or replace function public.my_together(p_creator_id uuid default null)
returns table (creator_id uuid, creator_name text, creator_handle text, creator_photo_path text, gift_count integer, reply_count integer, first_gift_on date, day_count integer)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select o.id, o.creator_id, o.registered_at
    from public.orders o
    where o.fan_id = auth.uid()
      and public.together_counted(o.registered_at, o.status)
      and (p_creator_id is null or o.creator_id = p_creator_id)
  ), per as (
    select m.creator_id,
           count(*)::integer as gift_count,
           min(m.registered_at) as first_at,
           max(m.registered_at) as last_at,
           (select count(*)::integer from public.gift_replies r
             where r.order_id in (select x.id from mine x where x.creator_id = m.creator_id)
               and r.phrase is not null and r.deleted_at is null) as reply_count
    from mine m
    group by m.creator_id
  )
  select p.creator_id, c.name,
         case when c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id) then
           (select h.handle from public.creator_handles h where h.creator_id = c.id and h.retired_until is null) end,
         c.photo_path,
         p.gift_count, p.reply_count,
         public.receiving_today_at(p.first_at),
         (public.receiving_today() - public.receiving_today_at(p.first_at) + 1)::integer
  from per p
  join public.creators c on c.id = p.creator_id
  order by p.last_at desc, p.creator_id;
$$;

create or replace function public.set_follow(p_creator_id uuid, p_following boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '로그인이 필요하다' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.role in ('fan', 'creator')) then
    raise exception '팬·크리에이터 계정만 팔로우한다' using errcode = '42501';
  end if;
  if p_following then
    -- INV-V22: 확인 전이어도 채널이 있고 정지가 아니면 팔로우를 받는다
    if not exists (select 1 from public.creators c
                   where c.id = p_creator_id and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)) then
      raise exception '팔로우할 수 없는 크리에이터다' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.creators c where c.id = p_creator_id and c.profile_id = v_uid) then
      raise exception '자기 자신은 팔로우할 수 없다' using errcode = 'P0011';
    end if;
    begin
      insert into public.follows (fan_id, creator_id) values (v_uid, p_creator_id);
    exception when unique_violation then
      null; -- 이미 팔로우 중
    end;
  else
    delete from public.follows f where f.fan_id = v_uid and f.creator_id = p_creator_id;
  end if;
  return p_following;
end;
$$;

-- ── 3) 선물 등록 — 확인됨 판정을 공개 조건으로 ─────────────
-- 20261108000001 의 정의 그대로에서 받는 크리에이터 검사 한 줄만 바꿨다.

create or replace function public.register_order(p_fan_id uuid, p_creator_id uuid, p_order_no text, p_item_kind text, p_has_electronics_or_metal boolean, p_tiers public.parcel_tier[], p_toss_order_id text, p_goods_krw integer, p_service_fee_krw integer, p_inspection_fee_krw integer, p_shipping_fee_krw integer, p_amount_krw integer, p_anniversary_name text default null, p_item_category text default 'other', p_hard_notice_category text default null, p_memo_title text default null, p_memo_body text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_n integer := coalesce(array_length(p_tiers, 1), 0);
  v_role public.user_role;
  c record;
  v_today date := public.receiving_today();
  v_limit smallint;
  v_mark text;
  v_item_name text;
  v_metal boolean;
  v_notice text;
  v_memo_title text := nullif(public.app_trim(p_memo_title), '');
  v_memo_body text := nullif(public.app_trim(p_memo_body), '');
  v_region text;
  v_fee integer := 0;
begin
  if v_n = 0 or v_n > 10 then
    raise exception '상자는 1~10개 (입력 경계와 같다)' using errcode = '22023';
  end if;
  -- together INV-F7: 나만 보는 메모 — 이름은 앞뒤 공백을 뺀 한 줄 20자까지, 내용은 200자까지(줄바꿈 허용). 틀리면 주문도 만들지 않는다
  if v_memo_title is not null and (char_length(v_memo_title) > 20 or v_memo_title ~ '[\r\n]') then
    raise exception '선물 이름은 한 줄 20자까지' using errcode = '22023';
  end if;
  if v_memo_body is not null and char_length(v_memo_body) > 200 then
    raise exception '메모 내용은 200자까지' using errcode = '22023';
  end if;
  -- hard-items INV-H1: 물품 종류는 여덟 가지 중 하나. 기타면 1~30자 글이 물품 이름, 나머지는 글 없이 종류 이름이 물품 이름이다.
  if public.item_category_label(p_item_category) is null then
    raise exception '목록에 없는 물품 종류' using errcode = '22023';
  end if;
  if p_item_category = 'other' then
    v_item_name := public.app_trim(p_item_kind);
    if v_item_name is null or char_length(v_item_name) not between 1 and 30 then
      raise exception '기타 물품은 1~30자로 적는다' using errcode = '22023';
    end if;
  else
    if p_item_kind is not null then
      raise exception '기타가 아닌 물품 종류에는 글을 받지 않는다' using errcode = '22023';
    end if;
    v_item_name := public.item_category_label(p_item_category);
  end if;
  -- hard-items INV-H2: 전자기기를 고르면 신고를 켠다(팬이 「없어요」를 보내도)
  v_metal := coalesce(p_has_electronics_or_metal, false) or p_item_category = 'electronics';
  -- INV-K3: 등록하는 순간의 요금표로 계산한 금액과 칸마다 같아야 한다. 아니면 요금이 바뀐 것이다 — 다시 계산해 오게 한다.
  select * into c from public.fan_charge_of(p_tiers);
  if c.found <> v_n then
    raise exception '받을 수 없는 상자 구간' using errcode = '22023';
  end if;
  if p_goods_krw <> 0 or p_amount_krw <> c.total or p_shipping_fee_krw <> c.carrier or p_inspection_fee_krw <> c.inspection
     or p_service_fee_krw <> c.total - c.carrier - c.inspection then
    raise exception '요금이 바뀌었다 — 다시 계산해야 한다' using errcode = 'P0031';
  end if;

  select p.role into v_role from public.profiles p where p.id = p_fan_id;
  if v_role is null or v_role not in ('fan', 'creator') then
    raise exception '선물을 보낼 수 있는 계정이 아니다' using errcode = '42501';
  end if;
  -- INV-V12: 받는 크리에이터 행을 공유 잠금 — 이사 신청(같은 행 for no key update)이 끝날 때까지 기다리고, 끝난 뒤의 상태로 판단한다
  -- creator-receiving INV-B2·B4: 받는 상태·한도 저장(같은 행 for no key update)도 이 잠금에서 줄을 선다
  -- hard-items INV-H7: 받기 어려운 품목 저장(같은 행 for no key update)도 이 잠금에서 줄을 선다
  -- payment INV-M24: 주소 저장(같은 행 for update)도 이 잠금에서 줄을 선다 — 아래 구분 읽기는 그 저장 앞이나 뒤의 값 하나다
  perform 1 from public.creators cr where cr.id = p_creator_id for share;
  -- INV-V22: 확인됨은 조건이 아니다 — 채널이 있고 탈퇴하지 않았고 사칭·규칙 위반으로 취소된 채가 아니면 받는다(INV-V10, 이용 정지는 줄 넣기 트리거가 거부)
  if not exists (select 1 from public.creators where id = p_creator_id and name is not null and withdrawn_at is null)
     or public.creator_verification_sanctioned(p_creator_id) then
    raise exception '선물을 받을 수 없는 크리에이터' using errcode = '22023';
  end if;
  if public.cv_moving(p_creator_id) then
    raise exception '채널 이사 중인 크리에이터라 지금은 선물을 등록할 수 없다' using errcode = 'FKV10';
  end if;
  -- creator-receiving INV-B2: 쉬는 중(다시 받는 날이 한국 시간 오늘보다 뒤)이면 새 주문을 만들지 않는다. 그날 0시부터는 받는다.
  if exists (select 1 from public.creators cr where cr.id = p_creator_id and cr.resume_on > v_today) then
    raise exception '잠시 선물 받기를 쉬는 크리에이터' using errcode = 'FKR01';
  end if;
  -- hard-items INV-H7: 살아 있는 설정이 「등록 막기」이고 고른 종류가 받기 어려운 품목에 있으면 만들지 않는다. 「안내만」·끝난 설정은 지나간다.
  if exists (select 1 from public.creator_hard_items h
              where h.creator_id = p_creator_id and h.action = 'block' and p_item_category = any(h.categories)
                and public.hard_items_live(h.ends_on, v_today)) then
    raise exception '받기 어려운 품목으로 등록을 막아 둔 크리에이터' using errcode = 'FKR03';
  end if;
  -- metrics INV-Q5: 화면이 보낸 안내 품목은 같은 잠금 안에서 그때 살아 있는 받기 어려운 품목과 다시 맞춰 본다 — 없으면 버린다(거부하지 않는다)
  select p_hard_notice_category into v_notice
  from public.creator_hard_items h
  where h.creator_id = p_creator_id and p_hard_notice_category = any(h.categories) and public.hard_items_live(h.ends_on, v_today);
  if v_role = 'creator' then
    if exists (select 1 from public.creators c2 where c2.id = p_creator_id and c2.profile_id = p_fan_id) then
      raise exception '자기 자신에게는 선물을 보낼 수 없다' using errcode = 'P0011';
    end if;
  end if;
  -- INV-L9: 팬·크리에이터 모두 — 보내는 사람이 받는 크리에이터를 팔로우하고 있어야 한다
  if not exists (select 1 from public.follows f where f.fan_id = p_fan_id and f.creator_id = p_creator_id) then
    raise exception '팔로우한 크리에이터에게만 보낼 수 있다' using errcode = 'P0012';
  end if;
  -- INV-D7: 차단 쓰기와 같은 쌍 잠금을 잡고 확인한다 — 이 등록이 끝날 때까지 차단은 줄을 서고, 차단 뒤에는 이 확인이 막는다.
  -- 차단을 말하지 않고 받을 수 없는 크리에이터(탈퇴·채널 없음)와 같은 오류를 낸다(카드 d26).
  -- creator-receiving INV-B4: 같은 쌍 잠금 안에서 세고 만든다 — 같은 팬의 동시 등록은 여기서 줄을 서서 앞 등록이 만든 주문을 센다.
  perform public.lock_sender_pair(p_creator_id, p_fan_id);
  if public.sender_blocked(p_creator_id, p_fan_id) then
    raise exception '선물을 받을 수 없는 크리에이터' using errcode = '22023';
  end if;
  select cr.monthly_fan_limit into v_limit from public.creators cr where cr.id = p_creator_id;
  if v_limit is not null and public.receiving_counted_orders(p_fan_id, p_creator_id) >= v_limit then
    raise exception '이번 달 한도에 닿았다' using errcode = 'FKR02';
  end if;
  -- creator-receiving INV-B9: 표시는 서버가 그날 다시 계산한다 — 그 크리에이터의 기념일 중 이름이 같고 D-7 ~ D-day 인 것만.
  -- 아니면 표시 없이 저장한다(거부하지 않는다). 이름은 지금 기념일 이름을 복사해 둔다.
  -- 이름은 지금 필터를 다시 거친다 — 저장 뒤 금칙어가 늘어 공개 읽기(creator_receiving)에서 빠진 이름은 표시로도 붙지 않는다.
  if p_anniversary_name is not null then
    select a.name into v_mark
    from public.creator_anniversaries a
    where a.creator_id = p_creator_id and a.name = public.app_trim(p_anniversary_name)
      and public.creator_tag_text_problem(a.name) is null
      and public.receiving_next_date(a.month, a.day, v_today) - v_today between 0 and 7
    order by a.position
    limit 1;
  end if;

  -- payment INV-M24: 결제 순간 그 크리에이터가 등록해 둔 주소의 구분(주소가 없으면 「할증 없음」). 구분 읽기는 이 함수 안에서만(⑤).
  -- 제주·도서면 상자마다 그 할증(설정값)을 배송비 칸에 더한다. 설정값 줄이 없으면 할증을 정할 수 없으니 등록하지 않는다.
  v_region := public.creator_surcharge_region(p_creator_id);
  if v_region in ('jeju', 'island') then
    select f.fee_krw into v_fee from public.surcharge_fees f where f.region = v_region;
    if v_fee is null then
      raise exception '할증 설정값이 없다(%)', v_region using errcode = 'P0032';
    end if;
  elsif v_region is distinct from 'none' then
    raise exception '모르는 할증 구분(%)', v_region using errcode = 'P0032';
  end if;

  insert into public.orders (order_no, fan_id, creator_id, item_kind, item_category, has_electronics_or_metal, anniversary_name, hard_notice_category)
  values (p_order_no, p_fan_id, p_creator_id, v_item_name, p_item_category, v_metal, v_mark, v_notice)
  returning id into v_order_id;

  -- together INV-F7: 메모는 같은 처리에서 따로 된 표에 — 둘 다 비면 줄을 만들지 않는다. 주인은 이 주문의 보낸 사람(p_fan_id)이다
  if v_memo_title is not null or v_memo_body is not null then
    insert into public.gift_memos (order_id, title, body) values (v_order_id, v_memo_title, v_memo_body);
  end if;

  -- INV-M14: 상자마다 등록 순간의 요금(신고 구간)을 적는다. 합은 위에서 검사한 결제 금액과 같다(처리 끝에 DB 가 다시 확인).
  -- INV-M24 ①: 할증은 상자마다 같은 몫을 금액·배송비 칸에 더하고 그 몫을 할증 칸에 적는다.
  insert into public.boxes (order_id, seq, declared_tier, price_krw, shipping_fee_krw, inspection_fee_krw, surcharge_krw)
  select v_order_id, t.ord::smallint, t.tier, tp.price_krw + v_fee, tp.carrier_cost_krw + v_fee, tp.inspection_fee_krw, v_fee
  from unnest(p_tiers) with ordinality as t(tier, ord)
  join public.tier_prices tp on tp.tier = t.tier;

  insert into public.payments (order_id, kind, toss_order_id, amount_krw, goods_krw, service_fee_krw, inspection_fee_krw, shipping_fee_krw, surcharge_krw)
  values (v_order_id, 'initial', p_toss_order_id, p_amount_krw + v_fee * v_n, p_goods_krw, p_service_fee_krw, p_inspection_fee_krw,
          p_shipping_fee_krw + v_fee * v_n, v_fee * v_n);

  return v_order_id;
end $$;

revoke all on function public.register_order(uuid, uuid, text, text, boolean, public.parcel_tier[], text, integer, integer, integer, integer, integer, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.register_order(uuid, uuid, text, text, boolean, public.parcel_tier[], text, integer, integer, integer, integer, integer, text, text, text, text, text) to service_role;

reset check_function_bodies;

notify pgrst, 'reload schema';
