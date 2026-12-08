-- 선물함 마감 단계 기한 — 마감한 뒤 「다음」을 누르지 않고 7일이 지나면 자동 취소하고 주소 사본을 지운다.
-- 스펙: docs/specs/revgift-box.md INV-GB1 전환표 · 정할 것 Q22 (사용자 「마감기한 7일」, 2026-12-08, 카드 fankkuk-20261208-3-d1)
-- 「이전 단계」로 돌아온 선물함은 처음 상자를 요청한 시각 + 720시간을 그대로 센다 — 돌아가는 것으로 기한이 늘지 않는다.

alter table public.revgift_boxes add column if not exists closed_at timestamptz;
comment on column public.revgift_boxes.closed_at is '마감한 시각(INV-GB1 Q22 마감 단계 기한의 시작). 마감 함수만 쓴다';

-- 이미 마감 단계에 있는 선물함은 이 마이그레이션 시각부터 센다(예전 마감 시각을 모른다 — 바로 취소되지 않게)
update public.revgift_boxes set closed_at = now() where status = 'closed' and closed_at is null;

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

CREATE OR REPLACE FUNCTION public.revgift_box_close(p_box_id uuid, p_waitlisted uuid[] DEFAULT '{}'::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  update public.revgift_boxes set status = 'closed', closed_at = now() where id = v.id;
  -- 0명 마감은 끝이라 「다음」이 없다 — 제외·대기 사본을 여기서 지운다(INV-GB7). 1명 이상이면 「다음」에서 지운다(INV-GB8b 「이전 단계」)
  if v_selected = 0 then
    perform pii.revgift_box_drop_copies(array(
      select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'excluded'), 'excluded_at_close');
    perform pii.revgift_box_drop_copies(array(
      select a.id from public.revgift_box_applications a where a.box_id = v.id and a.status = 'waitlisted'), 'waitlist_at_close');
  end if;
  return v_selected;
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
