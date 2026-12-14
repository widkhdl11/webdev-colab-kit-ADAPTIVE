-- 명세서 결제 카드 — 크리에이터 「지금 할 일」 (revgift-box INV-GB26, 2026-12-14 카드 fankkuk-20261214-5-d1 「추천대로」).
-- 선물함 카드 읽기(my_revgift_box_cards)에 세 번째 종류 'invoice' 를 더한다. 앞의 두 종류(확인 필요 · 취소한 선물함 상자)는
-- 20261109000001_revgift_box_intake.sql 의 정의 그대로다.
-- 보이는 때: 로그인 계정이 주인 · 상태가 결제 요청(invoiced) · 결제 기한(명세서 발행 + pay_due_hours) 전 · 그 명세서에 승인 중(confirming) 결제 없음.
-- 결제 기한과 승인 중 판정은 my_revgift_box 의 pay_due_at·paying 과 같은 식이다(20261208000200_revgift_box_step_back.sql).
-- 카드 값은 넷 — 선물함 이름 · 보낼 팬 수(명세서 줄 수) · 명세서 금액 · 결제 기한. 팬 닉네임·주소·구간은 넣지 않는다.

create or replace function public.my_revgift_box_cards()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.card order by x.at), '[]'::jsonb)
  from (
    select h.created_at as at, jsonb_build_object(
      'kind', 'hold', 'id', h.id, 'box_id', b.id, 'box_name', b.name, 'written_nickname', h.written_nickname, 'created_at', h.created_at,
      'due_at', h.created_at + make_interval(hours => (public.revgift_box_rules() ->> 'hold_hours')::integer),
      'candidates', coalesce((
        select jsonb_agg(jsonb_build_object('application_id', a.id, 'nickname', p.nickname) order by p.nickname)
        from public.revgift_box_applications a join public.profiles p on p.id = a.fan_id
        where a.box_id = b.id and a.status in ('selected', 'measured')), '[]'::jsonb)) as card
    from public.revgift_box_holds h join public.revgift_boxes b on b.id = h.box_id
    where auth.uid() is not null and b.owner_id = auth.uid() and h.resolved_at is null and h.expired_at is null
    union all
    select c.created_at, jsonb_build_object(
      'kind', 'cancelled_arrival', 'id', c.id, 'box_id', b.id, 'box_name', b.name, 'created_at', c.created_at,
      'due_at', c.created_at + make_interval(hours => (public.revgift_box_rules() ->> 'cancelled_arrival_hours')::integer))
    from public.revgift_box_cancelled_arrivals c join public.revgift_boxes b on b.id = c.box_id
    where auth.uid() is not null and b.owner_id = auth.uid() and c.choice is null
    union all
    -- INV-GB26 명세서 결제 카드
    select b.invoiced_at, jsonb_build_object(
      'kind', 'invoice', 'id', i.id, 'box_id', b.id, 'box_name', b.name, 'created_at', b.invoiced_at,
      'due_at', b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer),
      'amount_krw', i.amount_krw,
      'fan_count', (select count(*) from public.revgift_box_invoice_lines l where l.invoice_id = i.id))
    from public.revgift_boxes b join public.revgift_box_invoices i on i.box_id = b.id
    where auth.uid() is not null and b.owner_id = auth.uid()
      and b.status = 'invoiced'
      and now() < b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer)
      and not exists (select 1 from public.revgift_box_payments x where x.invoice_id = i.id and x.status = 'confirming')
  ) x;
$$;
revoke all on function public.my_revgift_box_cards() from public, anon, service_role;
grant execute on function public.my_revgift_box_cards() to authenticated;
