-- 2026-12-14 운영자 선물함 결제 요청 현황 (스펙 revgift-box INV-GB28 · S28~S28c, 화면 docs/ux/pages/admin-gift-box-invoices.md)
-- 계기: 사용자 「결제 요청 금액이 잘못간거 같다. 결제요청 현황을 확인할 수 있는 창부터 만들어줘」 — 운영자가 명세서 금액과 내역을 볼 화면이 없었다.
-- office_gift_box_invoices() — 명세서 전부를 발행 최근 순으로. 금액·줄·큰 상자는 명세서를 만든 순간 저장된 값 그대로다(INV-GB13, 다시 계산하지 않는다).
-- 상태: 결제 완료 줄이 있으면 paid · 선물함 취소 cancelled · 결제 「승인 중」 confirming · 기한 지남(상태가 바뀌기 전이라도)·미결제 반송 overdue · 그 밖 requested.
-- 팬 닉네임까지만 — 주소·연락처·계정 번호·초대 토큰·6자리는 없다. 운영자만(그 밖은 42501), 손님·서버 키 실행 권한 없음. 읽기만 한다.

create or replace function public.office_gift_box_invoices()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_due_hours integer := (public.revgift_box_rules() ->> 'pay_due_hours')::integer;
begin
  if not coalesce(public.is_operator(), false) then
    raise exception '운영자만 본다' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id, 'box_id', b.id, 'box_name', b.name, 'creator_name', c.name,
      'created_at', i.created_at,
      'due_at', b.invoiced_at + make_interval(hours => v_due_hours),
      'status', case
        when exists (select 1 from public.revgift_box_payments p where p.invoice_id = i.id and p.status = 'done') or b.status in ('paid', 'done') then 'paid'
        when b.status = 'cancelled' then 'cancelled'
        when exists (select 1 from public.revgift_box_payments p where p.invoice_id = i.id and p.status = 'confirming') then 'confirming'
        when b.status in ('overdue', 'returning', 'returned') or now() >= b.invoiced_at + make_interval(hours => v_due_hours) then 'overdue'
        else 'requested' end,
      'fan_count', (select count(*) from public.revgift_box_invoice_lines l where l.invoice_id = i.id),
      'amount_krw', i.amount_krw, 'shipping_fee_krw', i.shipping_fee_krw, 'service_fee_krw', i.service_fee_krw, 'carton_cod_krw', i.carton_cod_krw,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'line_no', l.line_no, 'nickname', pr.nickname, 'tier', l.tier, 'shipping_fee_krw', l.shipping_fee_krw,
          'surcharge_region', l.surcharge_region, 'surcharge_krw', l.surcharge_krw, 'service_fee_krw', l.service_fee_krw,
          'early_rate', l.early_rate, 'amount_krw', l.amount_krw) order by l.line_no)
        from public.revgift_box_invoice_lines l
        join public.revgift_box_applications a on a.id = l.application_id
        join public.profiles pr on pr.id = a.fan_id
        where l.invoice_id = i.id), '[]'::jsonb),
      'cartons', coalesce((
        select jsonb_agg(jsonb_build_object('received_at', x.received_at, 'waybill_no', x.waybill_no, 'cod_fee_krw', x.cod_fee_krw) order by x.received_at, x.id)
        from public.revgift_box_cartons x where x.box_id = b.id), '[]'::jsonb))
      order by i.created_at desc, i.id)
    from public.revgift_box_invoices i
    join public.revgift_boxes b on b.id = i.box_id
    join public.creators c on c.id = b.creator_id
  ), '[]'::jsonb);
end $$;

revoke all on function public.office_gift_box_invoices() from public, anon, service_role;
grant execute on function public.office_gift_box_invoices() to authenticated;
