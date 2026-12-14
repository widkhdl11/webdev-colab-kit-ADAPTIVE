-- 2026-12-14 운영자 「상자를 기다리는 선물함」 목록 + 선반을 비워도 입고·보류 (스펙 revgift-box INV-GB27 · GB13, office-workflow INV-W5)
-- 계기: 사무실에 크리에이터 선물함 큰 상자 셋이 착불로 왔는데 관리자 화면 어디에도 보이지 않았다(6자리를 쳐야만 찾을 수 있었다).
-- ① office_gift_box_waiting() — 마감했고 보낼 팬이 1명 이상이며 명세서 전인 선물함(closed[담길 팬 ≥ 1] · awaiting_box · arrived · held).
--    6자리는 전체를 돌려준다(사용자 「6자리 다 보이게」, 카드 fankkuk-20261214-3-d1). 팬 정보·초대 토큰은 없다. 운영자만.
-- ② 선반은 선택이다(사용자 「선반은 준비돼 있지 않으니 입력하지 않아도 되게」) — 보류 줄 선반 칸 null 허용(쓰면 1~20자),
--    선물함 큰 상자 입고·일반 입고 보류가 빈 선반을 받는다. 두 함수는 바로 앞 정의 본문 그대로에 선반 줄만 바꿨다.
--    (정상 입고 때 선반이 저장되지 않는 것은 그대로다 — BACKLOG 2026-12-14)

-- ── ② 보류 줄 선반 칸 — 비워도 된다(쓰면 1~20자) ──
alter table public.office_unmatched alter column shelf drop not null;
alter table public.office_unmatched drop constraint if exists office_unmatched_shelf_check;
alter table public.office_unmatched add constraint office_unmatched_shelf_check check (shelf is null or char_length(shelf) between 1 and 20);

-- ── ① 상자를 기다리는 선물함 (INV-GB27) ──
create or replace function public.office_gift_box_waiting()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_operator(), false) then
    raise exception '운영자만 본다' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', b.id, 'creator_name', c.name, 'name', b.name, 'status', b.status,
      'inbound_code', case when b.code_voided_at is null then b.inbound_code end,
      'closed_at', b.closed_at,
      'fan_count', (select count(*) from public.revgift_box_applications a where a.box_id = b.id and a.status in ('selected', 'measured')),
      'carton_count', b.carton_count,
      'cartons_received', (select count(*) from public.revgift_box_cartons x where x.box_id = b.id),
      'measured_count', (select count(*) from public.revgift_box_applications a where a.box_id = b.id and a.status = 'measured'))
      order by b.closed_at asc nulls first, b.created_at, b.id)
    from public.revgift_boxes b join public.creators c on c.id = b.creator_id
    where b.status in ('awaiting_box', 'arrived', 'held')
       or (b.status = 'closed' and exists (select 1 from public.revgift_box_applications a where a.box_id = b.id and a.status = 'selected'))
  ), '[]'::jsonb);
end $$;

revoke all on function public.office_gift_box_waiting() from public, anon, service_role;
grant execute on function public.office_gift_box_waiting() to authenticated;

-- ── ② 선물함 큰 상자 입고 — 20261209000300 본문 그대로, 선반 검사를 0~20자로 · 보류로 갈 때 빈 선반은 null ──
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
  if v_waybill !~ '^[0-9]{10,14}$' or char_length(v_shelf) > 20 then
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
  values (v_waybill, nullif(v_shelf, ''), auth.uid(), 'void_code')
  returning id into v_unmatched;
  if v.status = 'cancelled' then
    insert into public.revgift_box_cancelled_arrivals (box_id, unmatched_id, waybill_no, cod_fee_krw)
    values (v.id, v_unmatched, v_waybill, p_cod_fee_krw);
  end if;
  return jsonb_build_object('result', 'held', 'box_id', v.id, 'box_name', v.name);
end $function$;


-- ── ② 일반 입고 — 20261021000003 본문 그대로, 보류 기록에 선반을 요구하지 않는다 · 빈 선반은 null ──
CREATE OR REPLACE FUNCTION public.office_scan_inbound(p_barcode text, p_code text, p_carrier text DEFAULT NULL::text, p_sender_name text DEFAULT NULL::text, p_shelf text DEFAULT NULL::text, p_look text DEFAULT NULL::text, p_tier public.parcel_tier DEFAULT NULL::public.parcel_tier, p_phone_last4 text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_code text;
  c public.inbound_codes;
  b public.office_parcels;
  f public.office_parcels;
  v public.office_parcels;
  v_order_id uuid;
  v_reason text;
  v_theft boolean := false;
  v_name text := btrim(coalesce(p_sender_name, ''));
  v_shelf text := btrim(coalesce(p_shelf, ''));
  v_look text := nullif(btrim(coalesce(p_look, '')), '');
  v_order_no text;
  v_nick_id uuid;
  v_nickname text;
  v_unmatched_id uuid;
begin
  if not public.is_operator() then
    raise exception '운영자만 처리한다' using errcode = '42501';
  end if;
  perform public.office_check_waybill(p_barcode);
  -- INV-C1·C5: 꼴(22023)·확인 문자(P0046)가 틀리면 그 자리에서 거부 — 아무것도 바꾸지 않는다
  v_code := public.inbound_code_parse(p_code);
  if p_carrier is not null and not public.inbound_carrier_ok(p_carrier) then
    raise exception '택배사 값이 아니다' using errcode = '22023';
  end if;
  if char_length(v_name) > 40 or char_length(v_shelf) > 20 then
    raise exception '보내는 분 이름은 40자, 선반 번호는 20자까지다' using errcode = '22023';
  end if;
  -- INV-C13: 물품 보관소에 보일 포장 모양 한 줄(40자까지). INV-C5: 원 송장 전화번호는 뒤 4자리 숫자만 받는다 — 전체 번호·다른 꼴은 그 자리에서 거부
  if char_length(v_look) > 40 then
    raise exception '포장 모양은 40자까지다' using errcode = '22023';
  end if;
  if p_phone_last4 is not null and p_phone_last4 !~ '^[0-9]{4}$' then
    raise exception '전화번호는 뒤 4자리 숫자만 받는다' using errcode = '22023';
  end if;
  -- W2: 붙였다고 확인하지 않은 라벨이 있으면 다음 상자를 받지 않는다
  if exists (select 1 from public.office_label_pending where operator_id = auth.uid()) then
    raise exception '앞 상자의 라벨 부착을 먼저 확인한다' using errcode = 'P0042';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fankkuk.tracking:' || p_barcode, 0));

  if v_code is not null then
    select * into c from public.inbound_codes x
    where x.code = v_code
    order by (x.state = 'valid') desc, coalesce(x.used_at, x.voided_at, x.issued_at) desc
    limit 1;
  end if;

  select * into b from public.office_parcels where inbound_waybill_no = p_barcode;
  if b.id is not null and (c.id is null or (c.box_id is not distinct from b.box_id and c.share_id is not distinct from b.share_id)) then
    select * into b from public.office_parcels where id = b.id for update;
    if b.state = 'received' and b.labeled_at is null
       and not exists (select 1 from public.office_label_pending where parcel_id = b.id) then
      insert into public.office_label_pending (operator_id, parcel_id) values (auth.uid(), b.id);
      select coalesce(o.order_no, s.order_no) into v_order_no
      from public.office_parcels p
      left join public.boxes bx on bx.id = p.box_id left join public.orders o on o.id = bx.order_id
      left join public.revgift_shares s on s.id = p.share_id
      where p.id = b.id;
      return jsonb_build_object('result', 'reprinted', 'qr', b.qr_code, 'order_no', v_order_no, 'reason', null);
    end if;
    raise exception '이미 처리된 상자다' using errcode = '55000';
  end if;
  if exists (select 1 from public.office_unmatched u where u.waybill_no = p_barcode) then
    return jsonb_build_object('result', 'hold_recorded', 'qr', null, 'order_no', null, 'reason', null);
  end if;

  if c.id is not null and c.state = 'valid' and b.id is null then
    if c.box_id is not null then
      select bx.order_id into v_order_id from public.boxes bx where bx.id = c.box_id for key share;
      perform 1 from public.approval_requests r where r.order_id = v_order_id for key share;
      perform 1 from public.orders o where o.id = v_order_id for update;
    else
      perform 1 from public.revgift_shares s where s.id = c.share_id for update;
    end if;
    select * into c from public.inbound_codes where id = c.id for update;
  end if;

  if b.id is not null then
    v_reason := 'barcode_bound';
  elsif v_code is null then
    v_reason := 'no_code';
  elsif c.id is null then
    v_reason := 'unknown_code';
  elsif c.state = 'void' then
    v_reason := 'void_code';
  elsif c.state = 'used' then
    select * into f from public.office_parcels where id = c.first_parcel_id for update;
    if f.id is not null and f.state = 'shipped' then
      v_reason := 'used_code';
      v_theft := true;
    else
      v_reason := 'code_dispute';
    end if;
  elsif exists (
    select 1 from public.office_parcels x
    where x.tracking_no = p_barcode
      and (x.tracking_dispute or x.box_id is distinct from c.box_id or x.share_id is distinct from c.share_id)
  ) then
    v_reason := 'waybill_dispute';
  end if;

  if v_reason is null then
    select * into v from public.office_parcels x
    where (c.box_id is not null and x.box_id = c.box_id) or (c.share_id is not null and x.share_id = c.share_id)
    for update;
    if v.id is null then
      insert into public.office_parcels (box_id, share_id) values (c.box_id, c.share_id) returning * into v;
    end if;
    if v.state <> 'awaiting' then
      raise exception '이미 입고된 상자다' using errcode = '55000';
    end if;
    update public.office_parcels set inbound_waybill_no = p_barcode, state = 'received', received_at = now()
    where id = v.id returning * into v;
    update public.inbound_codes set state = 'used', used_at = now(), first_parcel_id = v.id where id = c.id;
    insert into public.office_label_pending (operator_id, parcel_id) values (auth.uid(), v.id);
    perform public.office_sync(v.id);
    perform public.notification_enqueue_box_arrived(v.id);
    select coalesce(o.order_no, s.order_no) into v_order_no
    from public.office_parcels p
    left join public.boxes bx on bx.id = p.box_id left join public.orders o on o.id = bx.order_id
    left join public.revgift_shares s on s.id = p.share_id
    where p.id = v.id;
    return jsonb_build_object('result', 'received', 'qr', v.qr_code, 'order_no', v_order_no, 'reason', null);
  end if;

  -- 보류: 택배사·송장 「보내는 분」 이름이 있어야 기록한다(선반 번호는 선택 — 2026-12-14)
  if p_carrier is null or char_length(v_name) = 0 then
    return jsonb_build_object('result', 'need_details', 'qr', null, 'order_no', null, 'reason', v_reason);
  end if;
  -- INV-C5: 이름을 닉네임과 비교(대소문자·앞뒤 공백 무시 — 닉네임 유일 인덱스와 같은 값). 맞는 계정만 남기고 이름 글자는 남기지 않는다.
  select p.id, p.nickname into v_nick_id, v_nickname from public.profiles p where lower(btrim(p.nickname)) = lower(v_name);
  if v_reason = 'code_dispute' and f.id is not null then
    update public.office_parcels
    set hold_reason = coalesce(hold_reason, 'code_dispute'), hold_at = coalesce(hold_at, now())
    where id = f.id;
  end if;
  if v_reason = 'waybill_dispute' then
    update public.office_parcels set tracking_dispute = true where tracking_no = p_barcode;
  end if;
  insert into public.office_unmatched (waybill_no, nickname_profile_id, shelf, recorded_by, carrier, reason, code_id, suspected_theft, look, tier)
  values (p_barcode, v_nick_id, nullif(v_shelf, ''), auth.uid(), p_carrier, v_reason, c.id, v_theft, v_look, p_tier)
  returning id into v_unmatched_id;
  -- INV-C5 (2026-10-21): 6자리 없이 온 상자만 원 송장 전화번호 뒤 4자리를 적는다. 칸과 저장은 manual/0023(사람이 적용) — 적용 전에는 값을 받으면 거부된다
  if p_phone_last4 is not null and public.inbound_held_without_code(v_reason) then
    perform public.office_unmatched_set_phone_last4(v_unmatched_id, p_phone_last4);
  end if;
  -- INV-N21: 6자리 없이 온 상자가 닉네임과 맞으면 같은 처리에서 그 팬에게 한 번(결제 완료·입고 전 주문이 있을 때만 — 함수가 본다)
  if public.inbound_held_without_code(v_reason) and v_nick_id is not null then
    perform public.notification_enqueue_box_no_code(v_unmatched_id);
  end if;
  return jsonb_build_object('result', 'hold', 'qr', null, 'order_no', null, 'reason', v_reason, 'nickname', v_nickname);
end $function$;

