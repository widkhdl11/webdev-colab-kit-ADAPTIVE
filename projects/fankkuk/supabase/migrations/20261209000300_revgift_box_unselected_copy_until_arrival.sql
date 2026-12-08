-- 2026-12-09 고르지 않은 팬(제외·대기)의 주소 사본을 지우는 때 (스펙 revgift-box INV-GB7 Q23, 사용자 「추천대로」·「1주는 상자 요청부터」)
-- ① 상자 고르기 「다음」은 더 이상 제외·대기 사본을 지우지 않는다
-- ② 첫 큰 상자 입고 때 지운다(그 뒤로는 「이전 단계」가 없다)
-- ③ 처음 상자 요청 + 168시간(unselected_copy_hours)이 지나도록 입고가 없으면 자동 처리가 지운다 — 선물함은 그대로, 「이전 단계」로 돌아와 있어도 센다
-- ④ 그 사이 제외·대기 팬은 스스로 신청을 취소해 사본을 지울 수 있고, 탈퇴도 awaiting_box 까지 닫는다

-- 고르지 않은 신청(제외·대기)의 사본을 지우고 지운 건수를 돌려준다 — 입고·자동 처리가 같이 쓴다. 부르는 쪽이 선물함 줄을 잠근 뒤 부른다.
create or replace function public.revgift_box_drop_unselected(p_box_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  return pii.revgift_box_drop_copies(array(
           select a.id from public.revgift_box_applications a where a.box_id = p_box_id and a.status = 'excluded'), 'excluded_at_close')
       + pii.revgift_box_drop_copies(array(
           select a.id from public.revgift_box_applications a where a.box_id = p_box_id and a.status = 'waitlisted'), 'waitlist_at_close');
end $$;
revoke all on function public.revgift_box_drop_unselected(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.revgift_box_rules()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'capacity_max', 100,        -- INV-GB3 받을 인원
    'name_max', 14,             -- INV-GB3 이름 (Q3, 2026-11-11 40 → 14)
    'description_max', 30,      -- 간단한 설명(2026-11-11 100 → 30)
    'early_max_rank', 50,       -- INV-GB14 초기 크리에이터(혜택은 계정을 유지하는 동안 — 2026-11-09)
    'early_monthly_lines', 30,  -- INV-GB15 한 달 300원 줄
    'personal_max_krw', 100000, -- INV-GB16 개인접수 실비 상한 (Q13)
    'cod_max_krw', 100000,      -- INV-GB13 착불 큰 상자 택배비 상한 (Q13)
    'tier_limits', jsonb_build_array(                                   -- INV-GB12 실측 구간(작은 것부터)
      jsonb_build_object('tier', 'xsmall', 'size_cm', 80, 'weight_kg', 2),
      jsonb_build_object('tier', 'small', 'size_cm', 100, 'weight_kg', 5),
      jsonb_build_object('tier', 'medium', 'size_cm', 120, 'weight_kg', 10),
      jsonb_build_object('tier', 'large', 'size_cm', 140, 'weight_kg', 15)),
    'carton_count_max', 100,    -- INV-GB11 보낸 상자 수(1 이상 — 상한은 선물함 받을 인원과 같게)
    'carton_wait_hours', 168,   -- INV-GB11 첫 큰 상자 입고 뒤 도착 안 함까지
    'closed_hours', 168,       -- INV-GB1 Q22 마감 뒤 「다음」을 누르지 않은 채 7일이면 자동 취소(2026-12-08)
    'unselected_copy_hours', 168, -- INV-GB7 Q23 고르지 않은 신청(제외·대기) 사본은 처음 상자 요청 + 168시간 또는 첫 큰 상자 입고 중 먼저 오는 때 삭제(2026-12-09)
    'awaiting_box_hours', 720,  -- INV-GB1 Q10 「다음」 뒤 큰 상자가 하나도 없으면 자동 취소
    'hold_hours', 168,          -- INV-GB12 Q11 확인 필요 카드 기한
    'cancelled_arrival_hours', 168, -- INV-GB23 취소한 선물함 상자 카드 기한
    'pay_due_hours', 168,       -- INV-GB18 결제 기한 = 반송 시각(2026-12-05 72 → 168, 기한 하나). 결제 기한 지남은 승인 중이라 반송을 미룬 선물함에만
    'unpaid_return_hours', 168, -- INV-GB19 명세서 발행 + 168시간까지 결제가 없으면 착불 반송
    'pending_payment_hours', 24, -- INV-GB18 결제 대기는 만든 지 24시간이 지나면 닫힌다(payment INV-M15)
    'copy_after_ship_hours', 72, -- INV-GB20 출고 확정 + 72시간에 사본 삭제(reverse-gift INV-R9)
    'print_max', 3              -- INV-GB20 한 신청에 주소 열기 최대 3회(다시 출력 포함)
  )
$function$;

CREATE OR REPLACE FUNCTION public.revgift_box_submit_tiers(p_box_id uuid, p_tiers jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- 고르지 않은 신청의 사본은 여기서 지우지 않는다 — 첫 큰 상자 입고 또는 처음 상자 요청 + 168시간에 지운다(INV-GB7 Q23, 2026-12-09)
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
end $function$;

CREATE OR REPLACE FUNCTION public.office_gift_box_receive(p_code text, p_waybill_no text, p_cod_fee_krw integer, p_shelf text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.revgift_boxes;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_waybill text := regexp_replace(coalesce(p_waybill_no, ''), '[^0-9]', '', 'g');
  v_shelf text := btrim(coalesce(p_shelf, ''));
  v_unmatched uuid;
begin
  if not public.is_operator() then
    raise exception '운영자만 처리한다' using errcode = '42501';
  end if;
  if p_cod_fee_krw is null or p_cod_fee_krw < 0 or p_cod_fee_krw > (public.revgift_box_rules() ->> 'cod_max_krw')::integer then
    raise exception '착불 금액 꼴이 틀리다' using errcode = '22023';
  end if;
  if v_waybill !~ '^[0-9]{10,14}$' or char_length(v_shelf) not between 1 and 20 then
    raise exception '송장번호·선반 꼴이 틀리다' using errcode = '22023';
  end if;
  select * into v from public.revgift_boxes b
  where b.inbound_code = v_code
  order by (b.code_voided_at is null) desc, b.created_at desc
  limit 1
  for update;
  if not found then
    return jsonb_build_object('result', 'unknown');
  end if;
  if v.code_voided_at is null and v.status in ('awaiting_box', 'arrived', 'held') then
    insert into public.revgift_box_cartons (box_id, cod_fee_krw, waybill_no) values (v.id, p_cod_fee_krw, v_waybill);
    if v.status = 'awaiting_box' then
      update public.revgift_boxes set status = 'arrived', first_received_at = now() where id = v.id;
      -- 첫 큰 상자가 들어오면 「이전 단계」로 돌아갈 수 없다 — 고르지 않은 신청의 사본을 지운다(INV-GB7 Q23)
      perform public.revgift_box_drop_unselected(v.id);
    end if;
    perform public.revgift_box_try_invoice(v.id);
    return jsonb_build_object('result', 'received', 'box_id', v.id, 'box_name', v.name);
  end if;
  insert into public.office_unmatched (waybill_no, shelf, recorded_by, reason)
  values (v_waybill, v_shelf, auth.uid(), 'void_code')
  returning id into v_unmatched;
  if v.status = 'cancelled' then
    insert into public.revgift_box_cancelled_arrivals (box_id, unmatched_id, waybill_no, cod_fee_krw)
    values (v.id, v_unmatched, v_waybill, p_cod_fee_krw);
  end if;
  return jsonb_build_object('result', 'held', 'box_id', v.id, 'box_name', v.name);
end $function$;

CREATE OR REPLACE FUNCTION public.revgift_box_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rules jsonb := public.revgift_box_rules();
  r record;
  v public.revgift_boxes;
  v_ids uuid[];
  n_cancel integer := 0;
  n_missing integer := 0;
  n_hold integer := 0;
  n_card integer := 0;
  n_overdue integer := 0;
  n_return integer := 0;
  n_pending integer := 0;
  n_dropped integer := 0;
  n_failed integer := 0;
begin
  -- ⓪ 마감 단계 기한(INV-GB1 Q22) — 처음 마감이면 마감 + 168시간, 「이전 단계」로 돌아온 선물함이면 처음 상자 요청 + 720시간(돌아가서 기한을 늘리지 못한다).
  --    0명 마감(끝난 선물함)은 빼고, 선물함 줄을 잠근 뒤 같은 조건을 다시 본다.
  for r in select b.id from public.revgift_boxes b
           where b.status = 'closed' and b.ended_at is null
             and now() >= (case when b.box_requested_at is null
                               then b.closed_at + make_interval(hours => (v_rules ->> 'closed_hours')::integer)
                               else b.box_requested_at + make_interval(hours => (v_rules ->> 'awaiting_box_hours')::integer) end) loop
    begin
      select * into v from public.revgift_boxes b where b.id = r.id for update;
      if v.status = 'closed' and v.ended_at is null
         and now() >= (case when v.box_requested_at is null
                           then v.closed_at + make_interval(hours => (v_rules ->> 'closed_hours')::integer)
                           else v.box_requested_at + make_interval(hours => (v_rules ->> 'awaiting_box_hours')::integer) end) then
        perform public.revgift_box_cancel_locked(v.id);
        n_cancel := n_cancel + 1;
      end if;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 마감 단계 자동 취소 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  -- ⓪-2 고르지 않은 신청 사본 기한(INV-GB7 Q23) — 처음 상자 요청 + 168시간이 지나도록 첫 큰 상자가 없으면 제외·대기 사본만 지운다(선물함은 그대로).
  --      「이전 단계」로 돌아와 있어도 센다. 선물함 줄을 잠근 뒤 같은 조건을 다시 본다.
  for r in select b.id from public.revgift_boxes b
           where b.box_requested_at is not null and b.ended_at is null and b.status in ('closed', 'awaiting_box')
             and now() >= b.box_requested_at + make_interval(hours => (v_rules ->> 'unselected_copy_hours')::integer)
             and exists (select 1 from public.revgift_box_applications a join pii.revgift_box_addresses x on x.application_id = a.id
                         where a.box_id = b.id and a.status in ('excluded', 'waitlisted')) loop
    begin
      select * into v from public.revgift_boxes b where b.id = r.id for update;
      if v.box_requested_at is not null and v.ended_at is null and v.status in ('closed', 'awaiting_box')
             and now() >= v.box_requested_at + make_interval(hours => (v_rules ->> 'unselected_copy_hours')::integer) then
        n_dropped := n_dropped + public.revgift_box_drop_unselected(v.id);  -- 지운 사본 수(⑨ 와 같은 단위)
      end if;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 고르지 않은 사본 삭제 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  for r in select b.id from public.revgift_boxes b
           where b.status = 'awaiting_box' and now() >= b.box_requested_at + make_interval(hours => (v_rules ->> 'awaiting_box_hours')::integer) loop
    begin
      select * into v from public.revgift_boxes b where b.id = r.id for update;
      if v.status = 'awaiting_box' and not exists (select 1 from public.revgift_box_cartons c where c.box_id = v.id) then
        perform public.revgift_box_cancel_locked(v.id);
        n_cancel := n_cancel + 1;
      end if;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 자동 취소 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  for r in select b.id from public.revgift_boxes b
           where b.status in ('arrived', 'held') and now() >= b.first_received_at + make_interval(hours => (v_rules ->> 'carton_wait_hours')::integer)
             and exists (select 1 from public.revgift_box_applications a where a.box_id = b.id and a.status = 'selected') loop
    begin
      select * into v from public.revgift_boxes b where b.id = r.id for update;
      with gone as (
        update public.revgift_box_applications set status = 'missing' where box_id = v.id and status = 'selected' returning id
      ) select array_agg(id) into v_ids from gone;
      if v_ids is not null then
        perform pii.revgift_box_drop_copies(v_ids, 'missing');
        n_missing := n_missing + cardinality(v_ids);
      end if;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 도착 안 함 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  for r in select h.id, h.box_id from public.revgift_box_holds h
           where h.resolved_at is null and h.expired_at is null and now() >= h.created_at + make_interval(hours => (v_rules ->> 'hold_hours')::integer) loop
    select * into v from public.revgift_boxes b where b.id = r.box_id for update;
    update public.revgift_box_holds set expired_at = now() where id = r.id and resolved_at is null and expired_at is null;
    if v.status = 'held' and not exists (select 1 from public.revgift_box_holds h where h.box_id = v.id and h.resolved_at is null and h.expired_at is null) then
      update public.revgift_boxes set status = 'arrived' where id = v.id;
    end if;
    n_hold := n_hold + 1;
  end loop;

  for r in select c.id, c.box_id, c.unmatched_id from public.revgift_box_cancelled_arrivals c
           where c.choice is null and now() >= c.created_at + make_interval(hours => (v_rules ->> 'cancelled_arrival_hours')::integer) loop
    perform 1 from public.revgift_boxes b where b.id = r.box_id for update;
    update public.revgift_box_cancelled_arrivals set choice = 'return', chosen_at = now(), auto = true where id = r.id and choice is null;
    update public.office_unmatched set expired_at = coalesce(expired_at, now()) where id = r.unmatched_id and matched_at is null;
    n_card := n_card + 1;
  end loop;

  for r in select b.id from public.revgift_boxes b where b.status = 'arrived' loop
    begin
      perform public.revgift_box_try_invoice(r.id);
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 명세서 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  -- ⑥ 결제 기한 지남 — 조건부 갱신 한 문장(결제 완료가 같은 줄을 잠그고 바꾸면 이 문장은 그 줄을 건너뛴다)
  update public.revgift_boxes b set status = 'overdue'
  where b.status = 'invoiced' and now() >= b.invoiced_at + make_interval(hours => (v_rules ->> 'pay_due_hours')::integer);
  get diagnostics n_overdue = row_count;

  -- ⑦ 착불 반송 — 선물함 줄을 잠근 뒤 다시 본다(결제 확정 시작과 같은 잠금, S19b). 승인 중이 있으면 그대로(S19c)
  for r in select b.id from public.revgift_boxes b
           where b.status in ('invoiced', 'overdue') and now() >= b.invoiced_at + make_interval(hours => (v_rules ->> 'unpaid_return_hours')::integer) loop
    begin
      select * into v from public.revgift_boxes b where b.id = r.id for update;
      if v.status in ('invoiced', 'overdue')
         and clock_timestamp() >= v.invoiced_at + make_interval(hours => (v_rules ->> 'unpaid_return_hours')::integer)
         and not exists (select 1 from public.revgift_box_payments p where p.box_id = v.id and p.status in ('confirming', 'done')) then
        update public.revgift_box_payments set status = 'failed' where box_id = v.id and status = 'pending';
        perform 1 from public.revgift_box_applications a where a.box_id = v.id order by a.id for update;
        update public.revgift_box_applications set status_before_end = status, status = 'ended'
        where box_id = v.id and status in ('selected', 'measured');
        update public.revgift_boxes set status = 'returning', returning_at = now(), code_voided_at = coalesce(code_voided_at, now()) where id = v.id;
        perform public.revgift_box_give_back_early(array(
          select l.id from public.revgift_box_invoice_lines l join public.revgift_box_invoices i on i.id = l.invoice_id where i.box_id = v.id));
        perform pii.revgift_box_drop_copies(array(select a.id from public.revgift_box_applications a where a.box_id = v.id), 'unpaid_return');
        n_return := n_return + 1;
      end if;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 착불 반송 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  -- ⑧ 24시간 지난 결제 대기 — 결제 대기인 줄만 실패로(결제 확정 시작과 같은 줄의 조건부 갱신이라 겹치면 먼저 잡은 쪽만)
  update public.revgift_box_payments set status = 'failed'
  where status = 'pending' and created_at <= now() - make_interval(hours => (v_rules ->> 'pending_payment_hours')::integer);
  get diagnostics n_pending = row_count;

  -- ⑨ 사본 삭제 — estimate 면 출고 + 72시간, webhook 이면 배달 완료 + 24시간(delivery-status INV-DS11 ③). 재출력은 출력 함수가 출고 + 72시간까지만 연다
  for r in select a.id, a.box_id from public.revgift_box_applications a
           where a.status in ('shipped', 'delivered') and a.copy_dropped_at is null
             and public.delivery_copy_drop_due(null, a.id, a.shipped_at, (v_rules ->> 'copy_after_ship_hours')::integer) loop
    begin
      perform 1 from public.revgift_boxes b where b.id = r.box_id for update;
      perform pii.revgift_box_drop_copies(array[r.id], 'shipped');
      update public.revgift_box_applications set copy_dropped_at = now() where id = r.id;
      n_dropped := n_dropped + 1;
    exception when others then
      n_failed := n_failed + 1;
      raise warning 'revgift_box_tick 출고 사본 삭제 실패 %: %', r.id, sqlerrm;
    end;
  end loop;

  return jsonb_build_object('cancelled', n_cancel, 'missing', n_missing, 'holds_expired', n_hold, 'cards_returned', n_card,
                            'overdue', n_overdue, 'returning', n_return, 'pending_closed', n_pending, 'copies_dropped', n_dropped, 'failed', n_failed);
end $function$;

CREATE OR REPLACE FUNCTION public.revgift_box_withdraw(p_box_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.revgift_boxes;
  v_app public.revgift_box_applications;
begin
  select * into v from public.revgift_boxes b where b.id = p_box_id for update;
  if found then
    select * into v_app from public.revgift_box_applications a
    where a.box_id = v.id and auth.uid() is not null and a.fan_id = auth.uid() for update;
  end if;
  if v_app.id is null or v_app.status = 'withdrawn' then
    raise exception '신청을 찾을 수 없다' using errcode = 'P0002';
  end if;
  -- 신청 받는 중이거나, 마감 뒤 첫 큰 상자가 들어오기 전의 제외·대기 신청이면 취소할 수 있다 — 주소 사본이 남은 동안 팬이 스스로 지울 수 있게(INV-GB7 Q23)
  if not ((v.status = 'open' and v_app.status in ('applied', 'excluded', 'waitlisted'))
          or (v.status in ('closed', 'awaiting_box') and v.ended_at is null and v_app.status in ('excluded', 'waitlisted'))) then
    raise exception '지금은 신청을 취소할 수 없다' using errcode = 'P0022';
  end if;
  update public.revgift_box_applications set status = 'withdrawn' where id = v_app.id;
  perform pii.revgift_box_drop_copies(array[v_app.id], 'withdrawn');
end $function$;

CREATE OR REPLACE FUNCTION public.revgift_box_close_excluded_for_withdrawal(p_account uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_n integer := 0;
begin
  for r in select a.id, a.box_id from public.revgift_box_applications a join public.revgift_boxes b on b.id = a.box_id
           where a.fan_id = p_account
             and ((a.status = 'excluded' and b.status = 'open')
                  or (a.status in ('excluded', 'waitlisted') and b.status in ('closed', 'awaiting_box') and b.ended_at is null))
           order by a.box_id, a.id loop
    perform 1 from public.revgift_boxes b where b.id = r.box_id for update;
    update public.revgift_box_applications a set status = 'withdrawn'
    where a.id = r.id and exists (
      select 1 from public.revgift_boxes b where b.id = r.box_id
        and ((a.status = 'excluded' and b.status = 'open')
             or (a.status in ('excluded', 'waitlisted') and b.status in ('closed', 'awaiting_box') and b.ended_at is null)));
    if found then
      perform pii.revgift_box_drop_copies(array[r.id], 'withdrawn');
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $function$;
