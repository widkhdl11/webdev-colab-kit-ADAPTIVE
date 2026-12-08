-- 2026-12-08 선물 보내기 「이전 단계」 (스펙 revgift-box INV-GB8b · GB7 · GB8 · GB1 개정, 사용자 「가」)
-- ① 마감은 제외·고르지 않은 대기 신청의 사본을 지우지 않는다(0명 마감만 바로 지운다) — 상자 고르기 「다음」에서 지운다
-- ② closed 동안 주인이 신청을 selected·excluded·waitlisted 사이로 옮긴다(revgift_box_repick) — 사본이 지워진 신청은 selected 불가
-- ③ awaiting_box → closed 「이전 단계」(revgift_box_back_to_tiers) — 입고 0개·6자리 유효일 때만, 6자리·기한 시작 시각·구간 그대로
-- ④ 「다음」은 6자리가 이미 있으면 그대로 쓰고 기한 시작 시각을 바꾸지 않는다
-- ⑤ 탈퇴 처리: 끝나지 않은 closed 선물함의 제외·대기 신청도 신청 취소로 닫고 사본을 지운다
-- ⑥ 주인 읽기에 신청마다 주소 사본이 남았는지(copy_kept, 참/거짓만 — 이름에 address 를 쓰지 않는다: 크리에이터 응답에 주소 낱말이 없어야 한다(INV-GB9 S9b) — INV-GB9 값은 없음)

create or replace function public.revgift_box_close(p_box_id uuid, p_waitlisted uuid[] default '{}')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.revgift_boxes := public.revgift_box_lock_mine(p_box_id);
  v_pick uuid[] := coalesce(p_waitlisted, '{}');
  v_selected integer;
begin
  if v.status <> 'open' then
    raise exception '신청 받는 중인 선물함만 마감한다' using errcode = 'P0022';
  end if;
  if array_position(v_pick, null) is not null then
    raise exception '넣을 신청 꼴이 틀리다' using errcode = '22023';
  end if;
  perform 1 from public.revgift_box_applications a where a.box_id = v.id order by a.id for update;
  -- 넣을 목록은 모두 이 선물함의 대기 신청이어야 한다 — 하나라도 아니면 마감 전체를 거부(INV-GB8)
  if exists (
    select 1 from unnest(v_pick) x(id)
    where not exists (select 1 from public.revgift_box_applications a where a.id = x.id and a.box_id = v.id and a.status = 'waitlisted')
  ) then
    raise exception '넣을 수 없는 대기 신청이 있다' using errcode = 'P0028';
  end if;
  update public.revgift_box_applications set status = 'selected'
  where box_id = v.id and (status = 'applied' or (status = 'waitlisted' and id = any (v_pick)));
  get diagnostics v_selected = row_count;
  update public.revgift_boxes set status = 'closed' where id = v.id;
  -- 0명 마감은 끝이라 「다음」이 없다 — 제외·대기 사본을 여기서 지운다(INV-GB7). 1명 이상이면 「다음」에서 지운다(INV-GB8b 「이전 단계」)
  if v_selected = 0 then
    perform pii.revgift_box_drop_copies(array(
      select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'excluded'), 'excluded_at_close');
    perform pii.revgift_box_drop_copies(array(
      select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'waitlisted'), 'waitlist_at_close');
  end if;
  return v_selected;
end $$;

-- INV-GB8b ① 보낼 팬 다시 고르기
create or replace function public.revgift_box_repick(p_box_id uuid, p_application_id uuid, p_to text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.revgift_boxes := public.revgift_box_lock_mine(p_box_id);
  v_app public.revgift_box_applications;
begin
  if p_to is null or p_to not in ('selected', 'excluded', 'waitlisted') then
    raise exception '옮길 상태가 틀리다' using errcode = '22023';
  end if;
  -- 0명 마감(끝난 시각이 있음)은 끝 — 다시 고르지 않는다
  if v.status <> 'closed' or v.ended_at is not null then
    raise exception '상자를 고르기 전인 선물함에서만 다시 고른다' using errcode = 'P0022';
  end if;
  select * into v_app from public.revgift_box_applications a where a.id = p_application_id and a.box_id = v.id for update;
  if not found or v_app.status not in ('selected', 'excluded', 'waitlisted') then
    raise exception '신청을 찾을 수 없다' using errcode = 'P0002';
  end if;
  if p_to = 'selected' and v_app.status <> 'selected'
     and not exists (select 1 from pii.revgift_box_addresses x where x.application_id = v_app.id) then
    raise exception '주소가 지워져 다시 넣을 수 없다' using errcode = 'P0029';
  end if;
  -- 마지막 보낼 팬은 빼지 못한다 — 보낼 팬 0명인 채 끝나지 않은 선물함이 생기지 않게(그만두려면 선물함 취소). 선물함 줄을 잠근 뒤 세서 동시에 빼도 한 명은 남는다
  if v_app.status = 'selected' and p_to <> 'selected'
     and not exists (select 1 from public.revgift_box_applications a where a.box_id = v.id and a.status = 'selected' and a.id <> v_app.id) then
    raise exception '보낼 팬이 한 명은 있어야 한다' using errcode = 'P0030';
  end if;
  update public.revgift_box_applications set status = p_to where id = v_app.id;
  return p_to;
end $$;

-- INV-GB8b ② 큰 상자 보내기 → 상자 고르기
create or replace function public.revgift_box_back_to_tiers(p_box_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.revgift_boxes := public.revgift_box_lock_mine(p_box_id);
begin
  if v.status <> 'awaiting_box' or v.code_voided_at is not null
     or exists (select 1 from public.revgift_box_cartons c where c.box_id = v.id) then
    raise exception '큰 상자가 들어오기 전에만 돌아간다' using errcode = 'P0022';
  end if;
  -- 6자리·상자를 보내 달라고 한 시각·고른 구간은 그대로 — 다시 「다음」이 같은 6자리를 쓰고 기한이 늘지 않는다
  update public.revgift_boxes set status = 'closed' where id = v.id;
end $$;

create or replace function public.revgift_box_submit_tiers(p_box_id uuid, p_tiers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.revgift_boxes := public.revgift_box_lock_mine(p_box_id);
  v_code text;
  v_try integer := 0;
begin
  if p_tiers is null or jsonb_typeof(p_tiers) <> 'object' then
    raise exception '구간 꼴이 틀리다' using errcode = '22023';
  end if;
  -- 0명 마감(끝난 시각이 있음)은 끝 — 6자리를 발급하지 않는다(INV-GB1, 2026-11-09)
  if v.status <> 'closed' or v.ended_at is not null then
    raise exception '마감된 선물함에서만 고른다' using errcode = 'P0022';
  end if;
  perform 1 from public.revgift_box_applications a where a.box_id = v.id order by a.id for update;
  -- 다시 고르기로 selected 가 0명이 됐으면 거부(INV-GB1)
  if not exists (select 1 from public.revgift_box_applications a where a.box_id = v.id and a.status = 'selected') then
    raise exception '보낼 팬이 없다' using errcode = 'P0022';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_tiers) x
    where x.value not in ('xsmall', 'small', 'medium', 'large')
       or x.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or not exists (select 1 from public.revgift_box_applications a where a.id = x.key::uuid and a.box_id = v.id and a.status = 'selected')
  ) then
    raise exception '이 선물함의 담길 신청과 구간만 받는다' using errcode = '22023';
  end if;
  if exists (select 1 from public.revgift_box_applications a where a.box_id = v.id and a.status = 'selected' and not (p_tiers ? a.id::text)) then
    raise exception '구간을 고르지 않은 신청이 있다' using errcode = 'P0022';
  end if;
  update public.revgift_box_applications a set chosen_tier = p_tiers ->> a.id::text where a.box_id = v.id and a.status = 'selected';
  -- 고르지 않은 신청의 사본은 여기서 지운다(INV-GB7 2026-12-08 개정)
  perform pii.revgift_box_drop_copies(array(
    select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'excluded'), 'excluded_at_close');
  perform pii.revgift_box_drop_copies(array(
    select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'waitlisted'), 'waitlist_at_close');
  -- 「이전 단계」로 돌아왔던 선물함은 6자리·기한 시작 시각을 그대로 쓴다(INV-GB8b ②)
  if v.inbound_code is not null and v.code_voided_at is null then
    update public.revgift_boxes set status = 'awaiting_box' where id = v.id;
    return v.inbound_code;
  end if;
  loop
    v_try := v_try + 1;
    if v_try > 100 then
      raise exception '받는 주소 6자리를 발급하지 못했다' using errcode = '55000';
    end if;
    v_code := public.inbound_code_draw();
    exit when not public.inbound_code_taken(v_code);
  end loop;
  update public.revgift_boxes
  set status = 'awaiting_box', inbound_code = v_code, code_voided_at = null, box_requested_at = now(), carton_count = 1
  where id = v.id;
  return v_code;
end $$;

-- ⑤ 탈퇴 — open 의 제외 신청 + 끝나지 않은 closed 의 제외·대기 신청을 신청 취소로 닫는다
create or replace function public.revgift_box_close_excluded_for_withdrawal(p_account uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in select a.id, a.box_id from public.revgift_box_applications a join public.revgift_boxes b on b.id = a.box_id
           where a.fan_id = p_account
             and ((a.status = 'excluded' and b.status = 'open')
                  or (a.status in ('excluded', 'waitlisted') and b.status = 'closed' and b.ended_at is null))
           order by a.box_id, a.id loop
    perform 1 from public.revgift_boxes b where b.id = r.box_id for update;
    update public.revgift_box_applications a set status = 'withdrawn'
    where a.id = r.id and exists (
      select 1 from public.revgift_boxes b where b.id = r.box_id
        and ((a.status = 'excluded' and b.status = 'open')
             or (a.status in ('excluded', 'waitlisted') and b.status = 'closed' and b.ended_at is null)));
    if found then
      perform pii.revgift_box_drop_copies(array[r.id], 'withdrawn');
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

create or replace function public.my_revgift_box(p_box_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', b.id, 'name', b.name, 'description', b.description, 'capacity', b.capacity, 'is_public', b.is_public, 'status', b.status,
    'invite_token', b.invite_token, 'created_at', b.created_at, 'ended_at', b.ended_at,
    'inbound_code', case when b.code_voided_at is null and b.status in ('awaiting_box', 'arrived', 'held') then b.inbound_code end,
    'carton_count', b.carton_count,
    'cartons_received', (select count(*) from public.revgift_box_cartons c where c.box_id = b.id),
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'nickname', p.nickname, 'applied_at', a.applied_at, 'status', a.status, 'chosen_tier', a.chosen_tier,
                                         'waitlist_no', public.revgift_box_waitlist_no(a.id),
                                         'copy_kept', exists (select 1 from pii.revgift_box_addresses x where x.application_id = a.id))
                       order by a.applied_at, a.id)
      from public.revgift_box_applications a
      join public.profiles p on p.id = a.fan_id
      where a.box_id = b.id and a.status <> 'withdrawn'
    ), '[]'::jsonb),
    'invoice', (
      select jsonb_build_object(
        'amount_krw', i.amount_krw, 'shipping_fee_krw', i.shipping_fee_krw, 'service_fee_krw', i.service_fee_krw,
        'carton_cod_krw', i.carton_cod_krw, 'created_at', i.created_at,
        'pay_due_at', b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer),
        'return_at', b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'unpaid_return_hours')::integer),
        'paying', exists (select 1 from public.revgift_box_payments x where x.invoice_id = i.id and x.status = 'confirming'),
        'paid_at', (select x.settled_at from public.revgift_box_payments x where x.invoice_id = i.id and x.status = 'done'),
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'nickname', p.nickname, 'tier', l.tier, 'shipping_fee_krw', l.shipping_fee_krw, 'surcharge_region', l.surcharge_region,
                   'surcharge_krw', l.surcharge_krw, 'service_fee_krw', l.service_fee_krw, 'amount_krw', l.amount_krw,
                   'progress', case
                     when a.status in ('shipped', 'delivered') then 'shipped'
                     when a.status = 'ended' and exists (select 1 from public.refunds r where r.box_line_id = l.id and r.status = 'done') then 'refunded'
                     when a.status = 'ended' then 'ended'
                     when a.status = 'paid' then 'paid'
                     else 'unpaid' end,
                   -- 배송 단계 재료(delivery-status INV-DS1·DS2) — 송장 출력 여부·출고한 서울 날짜·팬의 받았어요. 송장번호는 넣지 않는다(INV-DS3)
                   'printed', a.printed_at is not null or a.shipped_at is not null,
                   'shipped_on', case when a.shipped_at is not null then to_char((a.shipped_at at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD') end,
                   'received', a.fan_received_at is not null,
                   'carrier', (select t.carrier_state from public.delivery_trackings t where t.application_id = a.id order by t.created_at desc limit 1)) order by l.line_no)
          from public.revgift_box_invoice_lines l
          join public.revgift_box_applications a on a.id = l.application_id
          join public.profiles p on p.id = a.fan_id
          where l.invoice_id = i.id), '[]'::jsonb))
      from public.revgift_box_invoices i where i.box_id = b.id))
  from public.revgift_boxes b
  where b.id = p_box_id and auth.uid() is not null and b.owner_id = auth.uid();
$function$
;

revoke all on function public.revgift_box_repick(uuid, uuid, text) from public, anon, service_role;
grant execute on function public.revgift_box_repick(uuid, uuid, text) to authenticated;
revoke all on function public.revgift_box_back_to_tiers(uuid) from public, anon, service_role;
grant execute on function public.revgift_box_back_to_tiers(uuid) to authenticated;
