-- 운영자 주문 목록·주문 상세·결제 내역 크리에이터 칸 (admin-console INV-K22·K23·K24, INV-K21 덧붙임 — 카드 fankkuk-20261209-1-d2 승인).
-- 읽기 전용 함수만 더한다. 표·줄·제약·트리거는 바꾸지 않고, 기존 함수(admin_payment_rows 등)는 지우거나 다시 만들지 않는다 —
-- 이 파일을 운영 DB 에 먼저 적용해도 배포 전 코드는 옛 함수를 그대로 쓴다(사용자 덧붙임 2026-12-09).
-- 내보내지 않는 것(INV-K8·K23): 주소 암호문 · 실명 · 전화번호 · 서명 원문·서명 값·서명자 식별값·원문 해시 · 서명 대행 거래 ID ·
-- 택배사 원본 응답 · 사람이 쓴 메모(환불 직접 처리 메모·취소 사유).

-- 크리에이터 승인 상태(INV-K21) — admin_payment_rows 의 판정과 같은 순서다: 승인 → 거절 → 승인 전 취소 → 기한 지남(자동 처리 전이어도 168시간) → 대기.
-- admin_payment_rows 는 지우고 다시 만들지 않기로 해서 그 함수 안의 같은 판정은 그대로 남는다 — 두 곳이 같은지는 통합 시험(S22d2)이 같은 주문으로 대조한다.
create function public.admin_order_approval(p_order_id uuid)
 returns table(state text, approved_at timestamptz, due_at timestamptz)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select
    case
      when o.approved_at is not null then 'approved'
      when exists (select 1 from public.approval_requests r where r.order_id = o.id and r.status = 'declined') then 'declined'
      when o.status = 'canceled' then 'canceled'
      when o.status = 'expired'
        or exists (select 1 from public.approval_requests r where r.order_id = o.id and r.status = 'expired')
        or o.registered_at <= now() - interval '168 hours' then 'expired'
      when o.registered_at is not null then 'waiting'
    end,
    o.approved_at,
    case when o.approved_at is null and o.status <> 'canceled' then o.registered_at + interval '168 hours' end
  from public.orders o
  where o.id = p_order_id;
$function$;

-- 결제를 마친 팬 선물 주문 = 첫 결제가 done 인 주문. 결제 완료 시각은 그 결제의 settled_at.
-- INV-K22: 한 건 한 줄 · 최근 결제 순 · 500줄 · 운영자가 아니면 빈 결과. 「최근 24시간」은 DB 시각으로 정한다(S22c).
create function public.admin_order_rows()
 returns table(order_no text, fan_id uuid, fan_nickname text, creator_profile_id uuid, creator_name text, paid_at timestamptz,
               recent boolean, box_count integer, stage text, approval_state text, approval_at timestamptz, approval_due_at timestamptz)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select o.order_no, o.fan_id, fp.nickname, cr.profile_id, cr.name, p.settled_at,
         p.settled_at > now() - interval '24 hours',
         (select count(*)::integer from public.boxes b where b.order_id = o.id),
         o.status::text, a.state, a.approved_at, a.due_at
  from public.orders o
  join public.payments p on p.order_id = o.id and p.kind = 'initial' and p.status = 'done'
  join public.profiles fp on fp.id = o.fan_id
  join public.creators cr on cr.id = o.creator_id
  cross join lateral public.admin_order_approval(o.id) a
  where public.is_operator()
  order by p.settled_at desc, o.order_no
  limit 500;
$function$;

-- INV-K23: 주문 하나를 한 덩어리로. 운영자가 아니거나 · 번호 꼴이 아니거나 · 없는 주문이면 null 하나(있는지도 알려 주지 않는다, S23e).
-- 결제 전 주문은 요약만(paid=false, S23f).
create function public.admin_order_detail(p_order_no text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_order public.orders;
  v_paid_at timestamptz;
  v_creator_profile uuid;
  v_summary jsonb;
begin
  if not public.is_operator() or p_order_no is null or p_order_no !~ '^FC-[0-9A-Z]{3,10}(-[0-9]{1,2})?$' then
    return null;
  end if;
  select * into v_order from public.orders o where o.order_no = p_order_no;
  if not found then
    return null;
  end if;
  select cr.profile_id into v_creator_profile from public.creators cr where cr.id = v_order.creator_id;
  select p.settled_at into v_paid_at from public.payments p
   where p.order_id = v_order.id and p.kind = 'initial' and p.status = 'done';

  v_summary := jsonb_build_object(
    'order_no', v_order.order_no,
    'stage', v_order.status::text,
    'fan_id', v_order.fan_id,
    'fan_nickname', (select fp.nickname from public.profiles fp where fp.id = v_order.fan_id),
    'creator_profile_id', v_creator_profile,
    'creator_name', (select cr.name from public.creators cr where cr.id = v_order.creator_id),
    'item_kind', v_order.item_kind,
    'item_category', v_order.item_category,
    'anniversary_name', v_order.anniversary_name,
    'paid_at', v_paid_at
  );

  if v_paid_at is null then
    return jsonb_build_object('paid', false, 'summary', v_summary);
  end if;

  return jsonb_build_object(
    'paid', true,
    'summary', v_summary,
    'approval', (
      select jsonb_build_object(
        'state', a.state, 'approved_at', a.approved_at, 'due_at', a.due_at,
        -- 살아 있는 서명 = 승인된 요청의 서명 중 승인 취소 기록에 없는 것(S23b). 방식·시각만 — 서명 값·서명자·해시는 내보내지 않는다
        'signature', (
          select jsonb_build_object('method', s.method, 'signed_at', s.signed_at)
          from public.approval_requests r
          join public.approval_signatures s on s.request_id = r.request_id
          where r.order_id = v_order.id
            and not exists (select 1 from public.approval_cancellations c where c.signature_id = s.id)
          order by s.signed_at desc
          limit 1
        ),
        -- 승인 취소 기록(approval-cancel INV-AC1): 시각 · 입고 전/뒤 · 누가 · 취소된 서명의 방식
        'cancellations', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'canceled_at', c.canceled_at,
                   'phase', c.phase,
                   'by', case when c.canceled_by is null then 'auto'
                              when c.canceled_by = v_creator_profile then 'creator'
                              when c.canceled_by = v_order.fan_id then 'fan'
                              else 'operator' end,
                   'signature_method', s.method)
                 order by c.canceled_at)
          from public.approval_cancellations c
          left join public.approval_signatures s on s.id = c.signature_id
          where c.order_id = v_order.id
        ), '[]'::jsonb))
      from public.admin_order_approval(v_order.id) a
    ),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', p.kind,
               'box_seq', b.seq,
               'amount_krw', p.amount_krw, 'goods_krw', p.goods_krw, 'service_fee_krw', p.service_fee_krw,
               'inspection_fee_krw', p.inspection_fee_krw, 'shipping_fee_krw', p.shipping_fee_krw,
               'status', case when p.status = 'done' then 'done'
                              when p.review_at is not null and p.status = 'confirming' then 'review'
                              else 'pending' end,
               'paid_at', coalesce(p.settled_at, p.confirming_at))
             order by p.created_at)
      from public.payments p
      left join public.boxes b on b.id = p.box_id
      -- 실패한 결제와 기한이 지나 닫힌 차액 결제는 결제가 아니다
      where p.order_id = v_order.id and p.status <> 'failed' and p.expired_at is null
    ), '[]'::jsonb),
    'boxes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'seq', b.seq,
               'declared_tier', b.declared_tier,
               'measured_tier', b.measured_tier,
               'received_at', op.received_at,
               'inspection', (select i.outcome from public.office_inspections i where i.parcel_id = op.id order by i.at desc, i.id desc limit 1),
               'inspected_at', op.inspected_at,
               'shipped_at', op.shipped_at,
               'waybill_no', op.outbound_waybill_no,
               'courier', t.courier_code,
               'delivery', t.carrier_state,
               'delivered_at', t.delivered_at,
               'missing_at', b.missing_at)
             order by b.seq)
      from public.boxes b
      left join public.office_parcels op on op.box_id = b.id
      left join lateral (
        select d.courier_code, d.carrier_state, d.delivered_at
        from public.delivery_trackings d
        where d.parcel_id = op.id and d.waybill_no = op.outbound_waybill_no
        order by d.created_at desc
        limit 1
      ) t on true
      where b.order_id = v_order.id
    ), '[]'::jsonb),
    -- 주문 취소: 종류(입고 뒤 · 크리에이터 쪽 · 기록이 없으면 입고 전) · 시각 · 누가. 사유는 사람이 쓴 글이라 내보내지 않는다
    'cancellation', (
      select jsonb_build_object(
               'kind', coalesce(oc.kind, 'before_inbound'),
               'canceled_at', oc.canceled_at,
               'by', case when oc.order_id is null then null
                          when oc.canceled_by is null then 'auto'
                          when oc.canceled_by = v_creator_profile then 'creator'
                          when oc.canceled_by = v_order.fan_id then 'fan'
                          else 'operator' end)
      from (select 1) one
      left join public.order_cancellations oc on oc.order_id = v_order.id
      where v_order.status = 'canceled' or oc.order_id is not null
    ),
    -- 환불: 대상 결제 · 금액 · 상태 · 처음 누른 시각 · 끝난 시각 · 실패 사유(결제사 응답 문구). 직접 처리 메모는 내보내지 않는다
    'refunds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'payment_kind', p.kind,
               'box_seq', coalesce(rb.seq, pb.seq),
               'amount_krw', r.amount_krw,
               'status', r.status,
               'created_at', r.created_at,
               'settled_at', r.settled_at,
               'error', r.last_error,
               'manual', r.manual_at is not null)
             order by r.created_at)
      from public.refunds r
      join public.payments p on p.id = r.payment_id
      left join public.boxes rb on rb.id = r.box_id
      left join public.boxes pb on pb.id = p.box_id
      where p.order_id = v_order.id
    ), '[]'::jsonb)
  );
end;
$function$;

-- INV-K21 덧붙임(S21c): 결제·환불 목록 + 받는 크리에이터 이름. 본문은 admin_payment_rows() 를 그대로 불러 — 같은 규칙을 두 벌로 쓰지 않는다.
-- 운영자 판정·500줄·순서도 그 함수가 한다. 팬 선물 줄(gift·gift_box)만 이름을 붙이고, 역조공·선물함 줄은 비운다.
create function public.admin_payment_list()
 returns table(unit_kind text, unit_id uuid, order_no text, payment_kind text, payer_nickname text, amount_krw integer, goods_krw integer,
               service_fee_krw integer, inspection_fee_krw integer, shipping_fee_krw integer, paid_at timestamptz, refund_status text,
               refund_krw integer, refund_error text, needs_review boolean, refund_retry_closed boolean, approval_state text,
               approval_at timestamptz, approval_due_at timestamptz, creator_name text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select r.unit_kind, r.unit_id, r.order_no, r.payment_kind, r.payer_nickname, r.amount_krw, r.goods_krw, r.service_fee_krw,
         r.inspection_fee_krw, r.shipping_fee_krw, r.paid_at, r.refund_status, r.refund_krw, r.refund_error, r.needs_review,
         r.refund_retry_closed, r.approval_state, r.approval_at, r.approval_due_at,
         case r.unit_kind
           when 'gift' then (select cr.name from public.payments p join public.orders o on o.id = p.order_id
                              join public.creators cr on cr.id = o.creator_id where p.id = r.unit_id)
           when 'gift_box' then (select cr.name from public.boxes b join public.orders o on o.id = b.order_id
                                  join public.creators cr on cr.id = o.creator_id where b.id = r.unit_id)
         end
  from public.admin_payment_rows() with ordinality as r(unit_kind, unit_id, order_no, payment_kind, payer_nickname, amount_krw, goods_krw,
       service_fee_krw, inspection_fee_krw, shipping_fee_krw, paid_at, refund_status, refund_krw, refund_error, needs_review,
       refund_retry_closed, approval_state, approval_at, approval_due_at, n)
  order by r.n;
$function$;

-- 도우미는 다른 함수 안에서만 쓴다 — 로그인한 사람이 주문 ID 로 직접 부르지 못하게
revoke all on function public.admin_order_approval(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_order_rows() from public, anon;
revoke all on function public.admin_order_detail(text) from public, anon;
revoke all on function public.admin_payment_list() from public, anon;
grant execute on function public.admin_order_rows() to authenticated;
grant execute on function public.admin_order_detail(text) to authenticated;
grant execute on function public.admin_payment_list() to authenticated;
