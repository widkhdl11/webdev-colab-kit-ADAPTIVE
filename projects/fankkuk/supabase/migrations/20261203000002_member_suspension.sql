-- 운영자 이용 정지·해제 (docs/specs/member-suspension.md INV-MS1~MS11, 2026-12-03 승인).
--
-- 무엇을 바꾸나
--   1) member_suspensions — 지금 정지된 회원 한 줄(사유 갈래·사유 글·정지한 대표·시각). 해제하면 지운다. 정지 안내(INV-MS8)는 이 줄의 사유를 읽는다.
--      member_suspension_actions — 정지·해제 조치 기록(누가·언제·무엇을·왜). 추가만 된다. 3년 지나면 지운다(INV-MS11).
--      두 표 모두 화면 키로 직접 읽지 못한다 — 아래 함수로만.
--   2) account_suspended(계정 ID) — 정지 여부 하나. 아래 처리들이 같이 쓴다. 서버 키(service_role)는 알림 링크 로그인에서 부른다.
--   3) admin_suspend_member · admin_unsuspend_member — 대표만(INV-MS1). 사유 1~200자, 숫자 10자리 이상 이어지면 거부(INV-MS10 — 환불 메모와 같은 검사).
--      정지하면 한 처리 안에서 로그인 계정을 막고(auth.users.banned_until) 열린 세션을 지운다 — 세션을 지우면 그 세션의 갱신 토큰도 함께 지워진다(INV-MS3).
--      진행 중인 주문은 건드리지 않는다 — 계정 상태와 기록만 쓴다(INV-MS6).
--   4) 이미 받은 접근 토큰(최대 1시간)이 남아 있어도 선물 등록 · 결제 · 팬에게 보내기 · 선물함 신청은 DB 가 다시 본다(INV-MS3).
--      등록·보내기·신청은 줄을 넣는 순간 트리거가, 결제는 승인 시작 함수(claim_*)가 거부한다. 결제는 내는 사람만 본다 —
--      받는 크리에이터가 정지돼도 정지 전에 등록된 주문의 결제는 막지 않는다(INV-MS9). 새 주문 등록은 받는 크리에이터가 정지면 거부한다(INV-MS5).
--   5) 정지된 크리에이터는 승인 취소된 크리에이터와 같이 보인다(INV-MS5) — 공개 읽기 함수의 「확인된 크리에이터」 판정에 「정지 아님」을 더한다.
--      확인 중 링크 페이지(verifying_creator_by_handle)도 정지면 없는 페이지다. 팔로우(set_follow)도 같은 판정이다.
--   6) 회원 목록 상태 「이용 정지」(admin_members — 상태 칸 suspended, 거르기 p_status='suspended'), 상세의 정지 상태·조치 기록 읽기.
--   7) suspended_login_notice(로그인 주소, 비밀번호) — 서버 키 전용. 비밀번호가 맞고 정지된 계정일 때만 사유를 돌려준다(INV-MS8).
--      인증 서버는 막힌 계정이면 비밀번호를 보기 전에 거부하므로, 비밀번호 확인은 여기서 같은 해시로 한다.
--   8) purge_member_suspension_actions() — 매일 3년 지난 조치 기록을 지운다(INV-MS11). 탈퇴 때는 탈퇴 처리가 계정을 가리키는 칸을
--      가명 계정으로 옮기는 기존 반복이 조치 기록의 회원 칸도 옮긴다(1:1 문의와 같은 규칙) — 그래서 회원 칸은 「지우면 함께 지움」이 아니다.
--
-- 기한 자동 처리(INV-MS4)는 바꾸지 않는다 — 정지 여부를 보지 않는다.

set check_function_bodies = off;

-- ── 1) 표 ────────────────────────────────────────────

create table if not exists public.member_suspensions (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  ground text not null check (ground in ('prohibited_items', 'creator_impersonation', 'payment_abuse')),
  reason text not null check (char_length(reason) between 1 and 200 and not public.refund_memo_has_long_number(reason)),
  suspended_by uuid not null references public.profiles (id),
  suspended_at timestamptz not null default now()
);
alter table public.member_suspensions enable row level security;
revoke all on public.member_suspensions from public, anon, authenticated, service_role;

create table if not exists public.member_suspension_actions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id),
  actor_id uuid not null references public.profiles (id),
  action text not null check (action in ('suspend', 'unsuspend')),
  -- 약관 제16조 세 사유(INV-MS7). 정지에만 있다.
  ground text check (ground in ('prohibited_items', 'creator_impersonation', 'payment_abuse')),
  reason text not null check (char_length(reason) between 1 and 200 and not public.refund_memo_has_long_number(reason)),
  at timestamptz not null default now(),
  check ((action = 'suspend') = (ground is not null))
);
create index if not exists member_suspension_actions_member on public.member_suspension_actions (member_id, at desc);
create index if not exists member_suspension_actions_at on public.member_suspension_actions (at);
alter table public.member_suspension_actions enable row level security;
revoke all on public.member_suspension_actions from public, anon, authenticated, service_role;

-- 추가만 된다. 탈퇴 처리·보관 기한 지우기는 이름에 append 가 든 트리거를 그 처리 동안만 끈다(withdrawal_toggle_append_only).
create or replace function public.member_suspension_actions_append_only()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception '조치 기록은 고치거나 지울 수 없다' using errcode = '42501';
end $$;
drop trigger if exists member_suspension_actions_append_only on public.member_suspension_actions;
create trigger member_suspension_actions_append_only before update or delete on public.member_suspension_actions
  for each row execute function public.member_suspension_actions_append_only();

-- ── 2) 정지 여부 ──────────────────────────────────────

create or replace function public.account_suspended(p_account uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_account is not null and exists (select 1 from public.member_suspensions s where s.profile_id = p_account);
$$;
revoke all on function public.account_suspended(uuid) from public, anon, authenticated;
grant execute on function public.account_suspended(uuid) to service_role;

-- ── 3) 정지·해제 ──────────────────────────────────────
-- 거부 코드: 42501 대표 아님 · 22023 목록에 없는 사유 갈래 · P0026 사유 1~200자 아님 · P0027 숫자 10자리 이상
--           P0002 정지할 수 있는 회원이 아님(없음·운영자·탈퇴) · P0023 이미 정지됨(정지) / 정지되지 않음(해제)

create or replace function public.admin_suspend_member(p_member uuid, p_ground text, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_owner() then
    raise exception '이용 정지는 대표만 한다' using errcode = '42501';
  end if;
  if p_ground is null or p_ground not in ('prohibited_items', 'creator_impersonation', 'payment_abuse') then
    raise exception '정지 사유는 약관 제16조 세 사유 중 하나' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 1 and 200 then
    raise exception '사유는 1~200자' using errcode = 'P0026';
  end if;
  if public.refund_memo_has_long_number(v_reason) then
    raise exception '사유에 연락처·계좌번호를 쓰지 않는다' using errcode = 'P0027';
  end if;
  -- 믿지 않는 값 — 대상의 존재·역할·상태를 다시 본다. 운영자 계정은 정지하지 않는다(member-admin INV-MA3)
  perform 1 from public.profiles p where p.id = p_member and p.withdrawn_at is null and p.role in ('fan', 'creator') for update;
  if not found then
    raise exception '정지할 수 있는 회원이 아니다' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.member_suspensions s where s.profile_id = p_member) then
    raise exception '이미 이용 정지된 회원' using errcode = 'P0023';
  end if;

  insert into public.member_suspensions (profile_id, ground, reason, suspended_by) values (p_member, p_ground, v_reason, auth.uid());
  insert into public.member_suspension_actions (member_id, actor_id, action, ground, reason) values (p_member, auth.uid(), 'suspend', p_ground, v_reason);
  -- INV-MS2·MS3: 로그인 막기 — 인증 서버는 이 시각 전까지 비밀번호 로그인·링크 로그인·토큰 갱신을 모두 거부한다. 기간을 두지 않으니 먼 날짜로 둔다.
  update auth.users set banned_until = timestamptz '3000-01-01 00:00:00+00' where id = p_member;
  -- 열린 세션을 지운다 — 갱신 토큰은 세션을 따라 지워진다
  delete from auth.sessions where user_id = p_member;
end $$;

create or replace function public.admin_unsuspend_member(p_member uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_owner() then
    raise exception '이용 정지 해제는 대표만 한다' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 1 and 200 then
    raise exception '사유는 1~200자' using errcode = 'P0026';
  end if;
  if public.refund_memo_has_long_number(v_reason) then
    raise exception '사유에 연락처·계좌번호를 쓰지 않는다' using errcode = 'P0027';
  end if;
  perform 1 from public.profiles p where p.id = p_member and p.withdrawn_at is null and p.role in ('fan', 'creator') for update;
  if not found then
    raise exception '해제할 수 있는 회원이 아니다' using errcode = 'P0002';
  end if;
  delete from public.member_suspensions s where s.profile_id = p_member;
  if not found then
    raise exception '이용 정지된 회원이 아니다' using errcode = 'P0023';
  end if;

  insert into public.member_suspension_actions (member_id, actor_id, action, reason) values (p_member, auth.uid(), 'unsuspend', v_reason);
  update auth.users set banned_until = null where id = p_member;
end $$;

revoke all on function public.admin_suspend_member(uuid, text, text) from public, anon;
revoke all on function public.admin_unsuspend_member(uuid, text) from public, anon;
grant execute on function public.admin_suspend_member(uuid, text, text) to authenticated;
grant execute on function public.admin_unsuspend_member(uuid, text) to authenticated;

-- ── 4) 줄을 넣는 순간 다시 본다 (INV-MS3·MS5) ─────────────
-- 선물 등록(orders) · 팬에게 보내기(revgift_sends·revgift_shares) · 선물함 신청(revgift_box_applications — 새 신청과 신청 취소 뒤 다시 신청).
-- 받는 크리에이터가 정지면 승인 취소된 크리에이터와 같은 거부(22023 「받을 수 없는 크리에이터」 — 서버가 같은 안내로 바꾼다).

create or replace function public.reject_for_suspended()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'orders' then
    if public.account_suspended(new.fan_id) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
    if exists (select 1 from public.creators c where c.id = new.creator_id and public.account_suspended(c.profile_id)) then
      raise exception '받을 수 없는 크리에이터' using errcode = '22023';
    end if;
  elsif tg_table_name = 'revgift_sends' then
    if public.account_suspended(new.sender_id)
       or exists (select 1 from public.creators c where c.id = new.creator_id and public.account_suspended(c.profile_id)) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  elsif tg_table_name = 'revgift_shares' then
    -- 스펙에 정한 것이 없어 더 막는 쪽으로 — 정지된 팬 앞으로 새 몫을 만들지 않는다
    if public.account_suspended(new.fan_id) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  elsif tg_table_name = 'revgift_box_applications' then
    -- 새 신청, 또는 신청 취소(withdrawn)한 줄을 다시 신청으로 바꿀 때만. 대기 → 신청 같은 자동 처리는 그대로(INV-MS4·MS6)
    if tg_op = 'UPDATE' and old.status is distinct from 'withdrawn' then
      return new;
    end if;
    if new.status in ('applied', 'waitlisted') and (
         public.account_suspended(new.fan_id)
         or exists (select 1 from public.revgift_boxes b join public.creators c on c.id = b.creator_id
                    where b.id = new.box_id and public.account_suspended(c.profile_id))) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.reject_for_suspended() from public, anon, authenticated;

drop trigger if exists orders_reject_suspended on public.orders;
create trigger orders_reject_suspended before insert on public.orders for each row execute function public.reject_for_suspended();
drop trigger if exists revgift_sends_reject_suspended on public.revgift_sends;
create trigger revgift_sends_reject_suspended before insert on public.revgift_sends for each row execute function public.reject_for_suspended();
drop trigger if exists revgift_shares_reject_suspended on public.revgift_shares;
create trigger revgift_shares_reject_suspended before insert on public.revgift_shares for each row execute function public.reject_for_suspended();
drop trigger if exists revgift_box_applications_reject_suspended on public.revgift_box_applications;
create trigger revgift_box_applications_reject_suspended before insert or update of status on public.revgift_box_applications
  for each row execute function public.reject_for_suspended();

-- ── 결제 승인 시작 — 내는 사람만 본다 (INV-MS3·MS9) ──────────

create or replace function public.claim_payment(p_toss_order_id text)
returns boolean
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.payments as p set status = 'confirming', confirming_at = now()
    where p.toss_order_id = p_toss_order_id and p.status = 'pending'
      -- 팬 선물 첫 결제 줄만 24시간을 본다. 다른 줄은 지금 그대로(차액·역조공은 각자의 확정 시작 함수가 판정)
      and (p.kind <> 'initial' or now() < p.created_at + interval '24 hours')
      -- member-suspension INV-MS3: 내는 팬이 이용 정지면 승인하지 않는다. 받는 크리에이터의 정지는 보지 않는다(INV-MS9)
      and not exists (select 1 from public.orders o where o.id = p.order_id and public.account_suspended(o.fan_id))
    returning 1
  )
  select exists (select 1 from claimed);
$$;

create or replace function public.claim_difference_payment(p_toss_order_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_pay public.payments;
  v_state public.office_state;
begin
  select * into v_pay from public.payments p
  where p.toss_order_id = p_toss_order_id and p.kind = 'difference'
  for update;
  if v_pay.id is null or v_pay.status <> 'pending'
     or v_pay.expired_at is not null or now() >= public.difference_due_at(v_pay.box_id) then
    return false;
  end if;
  if exists (select 1 from public.orders o where o.id = v_pay.order_id and o.status in ('rejected', 'expired', 'canceled')) then
    return false;
  end if;
  -- member-suspension INV-MS3: 내는 팬이 이용 정지면 승인하지 않는다
  if exists (select 1 from public.orders o where o.id = v_pay.order_id and public.account_suspended(o.fan_id)) then
    return false;
  end if;
  select x.state into v_state from public.office_parcels x where x.box_id = v_pay.box_id for share;
  if v_state in ('return_waiting', 'return_printed', 'returned', 'dispose_due', 'disposed', 'label_printed', 'shipped', 'tracker_held', 'report_held', 'police_handed') then
    return false;
  end if;
  update public.payments set status = 'confirming', confirming_at = now() where id = v_pay.id;
  return true;
end $$;

create or replace function public.claim_revgift_payment(p_toss_order_id text)
returns boolean
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.revgift_sends as d set status = 'confirming', confirming_at = now()
    where d.toss_order_id = p_toss_order_id and d.status = 'pending'
      -- member-suspension INV-MS3: 보내는 크리에이터가 이용 정지면 승인하지 않는다
      and not public.account_suspended(d.sender_id)
    returning 1
  )
  select exists (select 1 from claimed);
$$;

create or replace function public.claim_revgift_box_payment(p_toss_order_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_pay public.revgift_box_payments;
  v public.revgift_boxes;
begin
  select * into v_pay from public.revgift_box_payments where toss_order_id = p_toss_order_id;
  if not found then
    return false;
  end if;
  select * into v from public.revgift_boxes b where b.id = v_pay.box_id for update;
  if v.status not in ('invoiced', 'overdue')
     or clock_timestamp() >= v.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'unpaid_return_hours')::integer) then
    return false;
  end if;
  -- member-suspension INV-MS3: 내는 크리에이터(선물함 주인)가 이용 정지면 승인하지 않는다
  if public.account_suspended(v.owner_id) then
    return false;
  end if;
  update public.revgift_box_payments p set status = 'confirming', confirming_at = now()
  where p.id = v_pay.id and p.status = 'pending'
    and not exists (select 1 from public.revgift_box_payments x where x.invoice_id = v_pay.invoice_id and x.status in ('confirming', 'done'));
  return found;
end $$;

-- ── 5) 공개 읽기 — 정지된 크리에이터는 승인 취소와 같이 (INV-MS5) ──────
-- 아래는 바로 앞 정의(로컬 DB 의 pg_get_functiondef)에서 「c.identity_verified」를 「c.identity_verified and not public.account_suspended(c.profile_id)」로만 바꾼 것이다.

CREATE OR REPLACE FUNCTION public.creator_rows(p_only uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer, face_tone text, approval_minutes_from_orders integer, searchable boolean, profile_id uuid, handle text, photo_path text, personal_color text, fan_color text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         c.personal_color, c.fan_color
  from public.creators c
  where c.identity_verified and not public.account_suspended(c.profile_id) and (p_only is null or c.id = p_only)
  order by c.created_at, c.id;
$function$
;

CREATE OR REPLACE FUNCTION public.resolve_creator_handle(p_handle text)
 RETURNS TABLE(creator_id uuid, handle text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select h.creator_id, cur.handle
  from public.creator_handles h
  join public.creators c on c.id = h.creator_id and c.identity_verified and not public.account_suspended(c.profile_id)
  join public.creator_handles cur on cur.creator_id = h.creator_id and cur.retired_until is null
  where h.handle = lower(coalesce(p_handle, ''))
    and (h.retired_until is null or h.retired_until > now());
$function$
;

CREATE OR REPLACE FUNCTION public.verifying_creator_by_handle(p_handle text)
 RETURNS TABLE(creator_id uuid, handle text, name text, intro text, photo_path text, face_tone text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, cur.handle, c.name, c.intro, c.photo_path, c.face_tone
  from public.creator_handles h
  join public.creators c on c.id = h.creator_id and not c.identity_verified and c.profile_id is not null and not public.account_suspended(c.profile_id)
  join public.creator_handles cur on cur.creator_id = h.creator_id and cur.retired_until is null
  where h.handle = lower(coalesce(p_handle, ''))
    and (h.retired_until is null or h.retired_until > now())
    and exists (
      select 1 from public.creator_verification_applications a
      where a.account_id = c.profile_id and a.method = 'link' and a.status = 'posted'
    );
$function$
;

CREATE OR REPLACE FUNCTION public.find_creators_look()
 RETURNS TABLE(id uuid, bg_path text, symbol_path text, fan_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.bg_path, c.symbol_path, c.fan_name
  from public.creators c
  where c.identity_verified and not public.account_suspended(c.profile_id) and c.searchable;
$function$
;

CREATE OR REPLACE FUNCTION public.creator_looks(p_ids uuid[])
 RETURNS TABLE(id uuid, bg_path text, symbol_path text, fan_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(cardinality(p_ids), 0) > 200 then
    raise exception 'creator_looks: 한 번에 200개까지' using errcode = '22023';
  end if;
  return query
    select c.id, c.bg_path, c.symbol_path, c.fan_name
    from public.creators c
    where c.identity_verified and not public.account_suspended(c.profile_id) and c.id = any (p_ids);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.list_other_creators(p_exclude uuid, p_limit integer)
 RETURNS TABLE(id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer, face_tone text, approval_minutes_from_orders integer, handle text, photo_path text, personal_color text, fan_color text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color
  from (
    select c.id, c.created_at
    from public.creators c
    where c.identity_verified and not public.account_suspended(c.profile_id)
      and c.id is distinct from p_exclude
      and (c.searchable
           or c.profile_id = auth.uid()
           or exists (select 1 from public.follows f where f.creator_id = c.id and f.fan_id = auth.uid()))
    order by c.created_at, c.id
    limit greatest(1, least(coalesce(p_limit, 6), 12))
  ) pick
  cross join lateral public.creator_rows(pick.id) r
  order by pick.created_at, pick.id;
$function$
;

CREATE OR REPLACE FUNCTION public.creator_link_extras(p_creator_id uuid)
 RETURNS TABLE(fan_name text, platform text, channel_key text, channel_url text, verified_on date, bg_path text, symbol_path text, preview_pick text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.fan_name, c.platform, c.channel_key, c.channel_url,
         (select (max(e.at) at time zone 'Asia/Seoul')::date
            from public.creator_verification_events e
           where e.creator_id = c.id and e.action = 'approve'),
         c.bg_path, c.symbol_path, c.preview_pick
  from public.creators c
  where c.id = p_creator_id and c.identity_verified and not public.account_suspended(c.profile_id);
$function$
;

CREATE OR REPLACE FUNCTION public.creator_receiving(p_ids uuid[])
 RETURNS TABLE(id uuid, resume_on date, birthday_month integer, birthday_day integer, anniversaries jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id,
         case when c.resume_on > public.receiving_today() then c.resume_on end,
         c.birthday_month::integer, c.birthday_day::integer,
         coalesce((select jsonb_agg(jsonb_build_object('name', a.name, 'month', a.month, 'day', a.day) order by a.position)
                     from public.creator_anniversaries a
                    where a.creator_id = c.id and public.creator_tag_text_problem(a.name) is null), '[]'::jsonb)
  from public.creators c
  where c.identity_verified and not public.account_suspended(c.profile_id) and c.id = any(p_ids)
  order by c.created_at, c.id;
$function$
;

CREATE OR REPLACE FUNCTION public.creator_hard_items(p_ids uuid[])
 RETURNS TABLE(id uuid, categories text[], reason text, action text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, h.categories, h.reason, h.action
  from public.creator_hard_items h
  join public.creators c on c.id = h.creator_id
  where c.identity_verified and not public.account_suspended(c.profile_id) and c.id = any(p_ids) and public.hard_items_live(h.ends_on, public.receiving_today())
  order by c.created_at, c.id;
$function$
;

CREATE OR REPLACE FUNCTION public.creator_reply_wall(p_creator_id uuid)
 RETURNS TABLE(phrase text, line text, replied_on date, fan_nickname text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.phrase, r.line,
         public.receiving_today_at(r.replied_at),
         case when r.fan_show_nickname then f.nickname end
  from public.gift_replies r
  join public.orders o on o.id = r.order_id
  join public.creators c on c.id = o.creator_id
  join public.profiles f on f.id = o.fan_id
  where o.creator_id = p_creator_id
    and c.identity_verified and not public.account_suspended(c.profile_id) and c.profile_id is not null
    and c.reply_wall_visible
    and r.fan_public
    and r.phrase is not null
    and public.receiving_today_at(r.received_at) + 3 <= public.receiving_today()
  order by r.replied_at desc, r.box_id
  limit 20;
$function$
;

CREATE OR REPLACE FUNCTION public.creator_month_fan_total(p_creator_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(distinct o.fan_id)::integer
  from public.orders o
  join public.creators c on c.id = o.creator_id and c.identity_verified and not public.account_suspended(c.profile_id)
  where o.creator_id = p_creator_id
    and public.gift_was_sent(o.status, o.registered_at)
    and o.registered_at >= (date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
$function$
;

CREATE OR REPLACE FUNCTION public.my_together(p_creator_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(creator_id uuid, creator_name text, creator_handle text, creator_photo_path text, gift_count integer, reply_count integer, first_gift_on date, day_count integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         case when c.identity_verified and not public.account_suspended(c.profile_id) then
           (select h.handle from public.creator_handles h where h.creator_id = c.id and h.retired_until is null) end,
         c.photo_path,
         p.gift_count, p.reply_count,
         public.receiving_today_at(p.first_at),
         (public.receiving_today() - public.receiving_today_at(p.first_at) + 1)::integer
  from per p
  join public.creators c on c.id = p.creator_id
  order by p.last_at desc, p.creator_id;
$function$
;

CREATE OR REPLACE FUNCTION public.set_follow(p_creator_id uuid, p_following boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if not exists (select 1 from public.creators c where c.id = p_creator_id and c.identity_verified and not public.account_suspended(c.profile_id)) then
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
$function$
;

-- ── 6) 운영자 회원 화면 ─────────────────────────────────
-- 목록(20261203000001 의 admin_members)에 세 번째 상태를 더한다. p_status: active = 탈퇴하지 않은 회원 전부(정상·이용 정지, 상태 칸으로 나뉜다) ·
-- suspended = 이용 정지만 · withdrawn = 탈퇴. 나머지는 그대로.

create or replace function public.admin_members(
  p_role text default null,
  p_status text default null,
  p_joined_from date default null,
  p_joined_to date default null,
  p_waiting_only boolean default false,
  p_query text default null
)
returns table (
  id uuid, role text, login_id text, nickname text, joined_at timestamptz, last_sign_in_at timestamptz,
  status text, withdrawn_at timestamptz,
  verified boolean, verification_waiting boolean, signature_linked boolean, link_handle text
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_status text := coalesce(nullif(btrim(p_status), ''), 'active');
  v_role text := nullif(btrim(coalesce(p_role, '')), '');
  v_query text := btrim(coalesce(p_query, ''));
  v_pattern text;
  v_owner boolean;
  v_from timestamptz := case when p_joined_from is null then null else p_joined_from::timestamp at time zone 'Asia/Seoul' end;
  v_to timestamptz := case when p_joined_to is null then null else (p_joined_to + 1)::timestamp at time zone 'Asia/Seoul' end;
begin
  if not public.is_operator() then
    return;
  end if;
  if v_status not in ('active', 'suspended', 'withdrawn') or (v_role is not null and v_role not in ('fan', 'creator'))
     or char_length(v_query) > 40 then
    return;
  end if;
  v_owner := public.is_owner();
  v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  if v_status = 'withdrawn' then
    return query
      select null::uuid, p.role::text, null::text, '탈퇴한 회원'::text, null::timestamptz, null::timestamptz,
             'withdrawn'::text, p.withdrawn_at, null::boolean, null::boolean, null::boolean, null::text
      from public.profiles p
      where p.withdrawn_at is not null and p.role in ('fan', 'creator')
        and (v_role is null or p.role::text = v_role)
        and not coalesce(p_waiting_only, false)
        and (v_query = '' or '탈퇴한 회원' like v_pattern)
      order by p.withdrawn_at desc, p.id
      limit 500;
    return;
  end if;

  return query
    select p.id, p.role::text, p.login_id, p.nickname, p.created_at,
           case when v_owner then u.last_sign_in_at end,
           case when s.profile_id is null then 'active' else 'suspended' end::text, null::timestamptz,
           case when c.id is null then null else c.identity_verified end,
           case when c.id is null then null else w.waiting end,
           case when c.id is null then null else public.creator_signature_linked(c.id) end,
           h.handle
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join public.member_suspensions s on s.profile_id = p.id
    left join public.creators c on c.profile_id = p.id and p.role = 'creator'
    left join lateral (
      select h0.handle from public.creator_handles h0 where h0.creator_id = c.id and h0.retired_until is null limit 1
    ) h on true
    cross join lateral (
      select exists (select 1 from public.creator_verification_applications a where a.account_id = p.id and a.status = 'posted') as waiting
    ) w
    where p.withdrawn_at is null and p.role in ('fan', 'creator')
      and (v_status = 'active' or s.profile_id is not null)
      and (v_role is null or p.role::text = v_role)
      and (v_from is null or p.created_at >= v_from)
      and (v_to is null or p.created_at < v_to)
      and (not coalesce(p_waiting_only, false) or (p.role = 'creator' and w.waiting))
      and (v_query = '' or p.login_id ilike v_pattern or coalesce(p.nickname, '') ilike v_pattern)
    order by p.created_at desc, p.id
    limit 500;
end $$;

-- 상세의 정지 상태 — 정지 중이면 한 줄(사유 갈래·사유·시각), 아니면 빈 결과. 운영자(직원 포함)가 읽는다.
create or replace function public.admin_member_suspension(p_member uuid)
returns table (suspended_at timestamptz, ground text, reason text)
language sql stable security definer set search_path = ''
as $$
  select s.suspended_at, s.ground, s.reason
  from public.member_suspensions s
  join public.profiles p on p.id = s.profile_id
  where public.is_operator() and s.profile_id = p_member and p.withdrawn_at is null and p.role in ('fan', 'creator');
$$;

-- 상세의 정지·해제 조치 기록 — 최근 것부터. 「누가」는 운영자 닉네임.
create or replace function public.admin_member_actions(p_member uuid)
returns table (at timestamptz, actor_nickname text, action text, ground text, reason text)
language sql stable security definer set search_path = ''
as $$
  select x.at, coalesce(o.nickname, o.login_id), x.action, x.ground, x.reason
  from public.member_suspension_actions x
  join public.profiles p on p.id = x.member_id
  left join public.profiles o on o.id = x.actor_id
  where public.is_operator() and x.member_id = p_member and p.withdrawn_at is null and p.role in ('fan', 'creator')
  order by x.at desc, x.id
  limit 200;
$$;

revoke all on function public.admin_member_suspension(uuid) from public, anon;
revoke all on function public.admin_member_actions(uuid) from public, anon;
grant execute on function public.admin_member_suspension(uuid) to authenticated;
grant execute on function public.admin_member_actions(uuid) to authenticated;

-- ── 7) 정지 안내의 사유 (INV-MS8) ─────────────────────────
-- 서버 키 전용. 그 로그인 주소의 계정이 정지돼 있고 비밀번호가 맞을 때만 한 줄. 아니면 빈 결과(틀린 비밀번호와 없는 계정을 나누지 않는다).

create or replace function public.suspended_login_notice(p_email text, p_password text)
returns table (ground text, reason text)
language sql stable security definer set search_path = ''
as $$
  select s.ground, s.reason
  from auth.users u
  join public.member_suspensions s on s.profile_id = u.id
  where u.email = lower(btrim(coalesce(p_email, '')))
    and coalesce(p_password, '') <> ''
    and coalesce(u.encrypted_password, '') <> ''
    and extensions.crypt(p_password, u.encrypted_password) = u.encrypted_password;
$$;
revoke all on function public.suspended_login_notice(text, text) from public, anon, authenticated;
grant execute on function public.suspended_login_notice(text, text) to service_role;

-- ── 8) 조치 기록 3년 보관 (INV-MS11) ──────────────────────

create or replace function public.purge_member_suspension_actions()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  perform public.withdrawal_toggle_append_only('public.member_suspension_actions'::regclass, false);
  delete from public.member_suspension_actions x where x.at < now() - interval '3 years';
  get diagnostics v_count = row_count;
  perform public.withdrawal_toggle_append_only('public.member_suspension_actions'::regclass, true);
  return v_count;
end $$;
revoke all on function public.purge_member_suspension_actions() from public, anon, authenticated, service_role;

select cron.unschedule('fankkuk-member-actions-retention') where exists (select 1 from cron.job where jobname = 'fankkuk-member-actions-retention');
select cron.schedule('fankkuk-member-actions-retention', '45 18 * * *', 'select public.purge_member_suspension_actions()');

set check_function_bodies = on;
