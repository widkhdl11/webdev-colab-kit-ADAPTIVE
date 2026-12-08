-- 관리자 「결제·환불」 내역에 크리에이터 승인 상태 세 칸을 더한다(admin-console INV-K21, 2026-12-09 사용자 「그래」).
-- 돌려주는 칸이 바뀌어 지우고 다시 만든다. 본문은 20261109000002 그대로이고, 팬 선물 줄에 주문 ID 를 실어 끝에서 승인 상태만 계산한다.
-- 내보내는 것은 상태·승인 시각·기한뿐이다 — 서명 내용·서명자 값은 내보내지 않는다(INV-K8).

drop function if exists public.admin_payment_rows();

create function public.admin_payment_rows()
 RETURNS TABLE(unit_kind text, unit_id uuid, order_no text, payment_kind text, payer_nickname text, amount_krw integer, goods_krw integer, service_fee_krw integer, inspection_fee_krw integer, shipping_fee_krw integer, paid_at timestamp with time zone, refund_status text, refund_krw integer, refund_error text, needs_review boolean, refund_retry_closed boolean, approval_state text, approval_at timestamp with time zone, approval_due_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with units as (
    -- 확인 필요(INV-M19) 결제는 끝나지 않았어도 나온다 — 시각은 「승인 중」이 된 시각, 환불 대상은 아니다
    select 'gift'::text as unit_kind, p.id as unit_id, o.order_no, p.kind as payment_kind, fp.nickname as payer_nickname,
           p.amount_krw, p.goods_krw, p.service_fee_krw, p.inspection_fee_krw, p.shipping_fee_krw,
           coalesce(p.settled_at, p.confirming_at) as paid_at,
           case when p.status = 'done' then public.refund_due_of_payment(p.id) else 0 end as due,
           r.status as refund_state, r.amount_krw as refunded, r.last_error, r.created_at as refund_created_at,
           p.review_at is not null and p.status = 'confirming' as needs_review,
           case when p.status = 'done' then o.id end as order_id
    from public.payments p
    join public.orders o on o.id = p.order_id
    join public.profiles fp on fp.id = o.fan_id
    left join public.refunds r on r.payment_id = p.id and r.box_id is null
    where p.status = 'done' or (p.review_at is not null and p.status = 'confirming')
    union all
    -- 상자마다 한 줄(INV-M8·M9): 도착하지 않음으로 닫힌 상자('missing_box'). 늦게 온 상자는 주문 환불에서 배송비를 뺀 몫으로만 돌려주고 상자 줄을 따로 만들지 않는다.
    -- 금액은 그 상자 금액, 칸은 상자에 저장한 값(INV-M14).
    select 'gift_box', b.id, o.order_no || case when n.cnt > 1 then '-' || b.seq else '' end,
           'missing_box', fp.nickname,
           b.price_krw, 0, b.price_krw - b.shipping_fee_krw - b.inspection_fee_krw, b.inspection_fee_krw, b.shipping_fee_krw, p.settled_at,
           public.refund_due_of_box(b.id), r.status, r.amount_krw, r.last_error, r.created_at, false, o.id
    from public.boxes b
    join public.orders o on o.id = b.order_id
    join public.payments p on p.order_id = o.id and p.kind = 'initial' and p.status = 'done'
    join public.profiles fp on fp.id = o.fan_id
    cross join lateral (select count(*) as cnt from public.boxes x where x.order_id = o.id) n
    left join public.refunds r on r.box_id = b.id
    -- 상자 환불은 닫힌 상자에만 있다(INV-M9, 2026-10-10)
    where b.missing_at is not null
    union all
    select 'revgift', s.id, s.order_no, 'revgift', coalesce(cr.name, cp.nickname),
           s.amount_krw, 0, s.amount_krw - s.shipping_fee_krw, 0, s.shipping_fee_krw, coalesce(d.settled_at, d.confirming_at),
           case when d.status = 'done' then public.refund_due_of_share(s.id) else 0 end, r.status, r.amount_krw, r.last_error, r.created_at,
           d.review_at is not null and d.status = 'confirming', null::uuid
    from public.revgift_shares s
    join public.revgift_sends d on d.id = s.send_id
    join public.profiles cp on cp.id = d.sender_id
    left join public.creators cr on cr.profile_id = d.sender_id
    left join public.refunds r on r.share_id = s.id
    where d.status = 'done' or (d.review_at is not null and d.status = 'confirming')
    union all
    -- 선물함 명세서 줄(revgift-box INV-GB21) — 결제가 끝난 명세서의 줄마다. 배송비 칸 = 택배비 + 할증, 서비스료 칸 = 서비스료(INV-GB13)
    select 'revgift_box', l.id, public.revgift_box_label_text(a.label_no), 'revgift_box', cr.name,
           l.amount_krw, 0, l.service_fee_krw, 0, l.shipping_fee_krw + l.surcharge_krw, bp.settled_at,
           coalesce(public.revgift_box_line_refund_due(l.id), 0), r.status, r.amount_krw, r.last_error, r.created_at, false, null::uuid
    from public.revgift_box_invoice_lines l
    join public.revgift_box_applications a on a.id = l.application_id
    join public.revgift_box_payments bp on bp.invoice_id = l.invoice_id and bp.status = 'done'
    join public.revgift_boxes gb on gb.id = bp.box_id
    join public.creators cr on cr.id = gb.creator_id
    left join public.refunds r on r.box_line_id = l.id
  )
  select u.unit_kind, u.unit_id, u.order_no, u.payment_kind, u.payer_nickname,
         u.amount_krw, u.goods_krw, u.service_fee_krw, u.inspection_fee_krw, u.shipping_fee_krw, u.paid_at,
         coalesce(u.refund_state, case when u.due > 0 then 'due' else 'none' end),
         coalesce(u.refunded, case when u.due > 0 then u.due end),
         u.last_error, u.needs_review,
         -- admin_claim_refund 가 P0025 로 거부하는 기준과 같다(처음 누른 지 14일)
         coalesce(u.refund_created_at <= now() - interval '14 days', false),
         -- INV-K21: 크리에이터 승인 상태 — 팬 선물 주문 줄만. 승인 → 거절 → 승인 전 취소 → 기한 지남(자동 처리 전이어도 168시간, approval-signature INV-S6) → 대기
         case
           when o.id is null then null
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
  from units u
  left join public.orders o on o.id = u.order_id
  where public.is_operator()
  order by u.paid_at desc, u.order_no
  limit 500;
$function$;

revoke all on function public.admin_payment_rows() from public, anon;
grant execute on function public.admin_payment_rows() to authenticated;
