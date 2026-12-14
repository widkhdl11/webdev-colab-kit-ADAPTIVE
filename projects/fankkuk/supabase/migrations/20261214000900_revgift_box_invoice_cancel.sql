-- 2026-12-14 선물함 결제 요청 취소·다시 보내기 (스펙 revgift-box INV-GB29 · S29~S29d, 화면 docs/ux/pages/admin-gift-box-invoices.md)
-- 계기: 사용자 「결제요청 취소는 못하나」 → 카드 fankkuk-20261214-9-d1 A 「어 그렇게해줘」. 명세서가 나가면 되돌리는 길이 없었다.
-- 시험: tests/integration/revgift-box-invoice-cancel-db.integration.test.ts
--
-- 무엇을 하나
--   1) 선물함에 「다시 보내기 전 멈춤」 칸(invoice_paused_at), 취소 기록 표(revgift_box_invoice_cancellations — 고치거나 지울 수 없다).
--   2) office_gift_box_cancel_invoice — 대표만. 결제 요청·기한 지남이고 그 명세서에 승인 중·완료·운영자 확인 표시 결제 줄이 없고 보내는 중인 결제 요청 알림이 없을 때,
--      선물함 잠금 아래에서(결제 승인 잡기 claim_revgift_box_payment 와 같은 잠금) 명세서를 기록에 옮기고 지운다.
--      명세서를 지우면 팬 줄·결제 줄·결제 요청 알림 줄이 함께 지워진다(외래 키 cascade). 선물함은 도착(실측 끝)·6자리 살아남·멈춤.
--      6자리가 그새 다른 선물함에 쓰였으면 유일 제약이 막아 취소 전체가 거부된다(20^5 가지라 드묾).
--   3) 멈춤 동안: 명세서 내기(revgift_box_try_invoice)가 내지 않는다 · 실측(office_gift_box_measure)이 실측한 선물을 다시 잰다 ·
--      대표가 받은 큰 상자 착불 금액을 고친다(office_gift_box_set_carton_cod).
--   4) office_gift_box_resume_invoice — 대표만. 멈춤을 풀고 평소 조건으로 명세서를 낸다. 못 내면 not_ready.
--   5) 현황(office_gift_box_invoices)에 취소한 명세서를 voided 로 더하고, 줄마다 취소 칸·멈춤·지금 큰 상자(멈춘 선물함만)를 싣는다.
--   다시 만드는 기존 함수의 본문은 최신 정의를 그대로 옮기고 멈춤 조건만 더했다 — 명세서 내기 20261214000500, 실측·6자리 불러오기 20261109000001.
-- pii 는 건드리지 않는다. 칸·표는 if not exists, 함수는 다시 만들기 — 두 번 돌려도 같다. 데이터를 고치거나 지우지 않는다.

begin;

alter table public.revgift_boxes add column if not exists invoice_paused_at timestamptz;

create table if not exists public.revgift_box_invoice_cancellations (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique,                -- 지운 명세서의 번호(현황이 이 번호로 줄을 그린다)
  box_id uuid not null references public.revgift_boxes (id) on delete cascade,
  cancelled_at timestamptz not null default now(),
  cancelled_by uuid not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 200),
  snapshot jsonb not null,                        -- 지우기 전 명세서(현황 줄과 같은 꼴 — 금액·팬 줄·큰 상자·발행·기한)
  payments jsonb not null,                        -- 지운 결제 줄(결제 주문 번호·상태·금액·만든 시각) — 결제사 기록과 대조하는 열쇠
  notifications jsonb not null                    -- 지운 결제 요청 알림 줄(통로·상태·만든 시각·끝난 시각) — 이미 나간 메일이 언제 갔는지
);
create index if not exists revgift_box_invoice_cancellations_box_idx on public.revgift_box_invoice_cancellations (box_id, cancelled_at desc);
alter table public.revgift_box_invoice_cancellations enable row level security;
revoke all on public.revgift_box_invoice_cancellations from public, anon, authenticated, service_role;

-- 고치거나 지울 수 없다(통째로 비우기 TRUNCATE 도). 선물함이 지워질 때(cascade)만 함께 지워진다 — 그때는 선물함 줄이 이미 없다.
create or replace function public.revgift_box_invoice_cancellations_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.revgift_boxes b where b.id = old.box_id) then
    return old;
  end if;
  raise exception '결제 요청 취소 기록은 고치거나 지울 수 없다' using errcode = '55000';
end $$;
revoke all on function public.revgift_box_invoice_cancellations_append_only() from public, anon, authenticated, service_role;
drop trigger if exists revgift_box_invoice_cancellations_append_only on public.revgift_box_invoice_cancellations;
create trigger revgift_box_invoice_cancellations_append_only before update or delete on public.revgift_box_invoice_cancellations
  for each row execute function public.revgift_box_invoice_cancellations_append_only();
drop trigger if exists revgift_box_invoice_cancellations_no_truncate on public.revgift_box_invoice_cancellations;
create trigger revgift_box_invoice_cancellations_no_truncate before truncate on public.revgift_box_invoice_cancellations
  for each statement execute function public.revgift_box_invoice_cancellations_append_only();

-- 명세서 한 장의 현황 꼴(INV-GB28) — 현황 읽기와 취소 기록이 같이 쓴다. 저장된 값 그대로.
create or replace function public.revgift_box_invoice_view(p_invoice_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', i.id, 'box_id', b.id, 'box_name', b.name, 'creator_name', c.name,
    'created_at', i.created_at,
    'due_at', b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer),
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
  from public.revgift_box_invoices i
  join public.revgift_boxes b on b.id = i.box_id
  join public.creators c on c.id = b.creator_id
  where i.id = p_invoice_id
$$;
revoke all on function public.revgift_box_invoice_view(uuid) from public, anon, authenticated, service_role;

-- INV-GB29 ①②: 결제 요청 취소 — 대표만
create or replace function public.office_gift_box_cancel_invoice(p_invoice_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.revgift_box_invoices;
  v public.revgift_boxes;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not coalesce(public.is_owner(), false) then
    raise exception '대표만 처리한다' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 1 and 200 then
    raise exception '취소 사유는 1~200자' using errcode = '22023';
  end if;
  select * into v_inv from public.revgift_box_invoices i where i.id = p_invoice_id;
  if not found then
    raise exception '명세서를 찾을 수 없다' using errcode = 'P0002';
  end if;
  -- 결제 승인 잡기와 같은 잠금 — 둘이 동시에 오면 하나만 이긴다
  select * into v from public.revgift_boxes b where b.id = v_inv.box_id for update;
  if v.status not in ('invoiced', 'overdue') then
    raise exception '결제 요청·기한 지남인 선물함만 취소한다' using errcode = '55000';
  end if;
  if exists (select 1 from public.revgift_box_payments p
             where p.invoice_id = v_inv.id and (p.status in ('confirming', 'done') or p.review_at is not null)) then
    raise exception '결제가 시작된 명세서는 취소하지 않는다' using errcode = '55000';
  end if;
  -- 보내는 중인 결제 요청 알림이 있으면 거부 — 본문(금액)은 꺼낼 때 이미 읽혀 취소 뒤 옛 금액 메일이 나갈 수 있다. 몇 분 뒤 다시 누르면 된다
  if exists (select 1 from public.notification_outbox n where n.revgift_invoice_id = v_inv.id and n.status = 'sending') then
    raise exception '결제 요청 알림을 보내는 중이다' using errcode = '55006'; -- 사용 중: 결제 시작(55000)과 다른 이유, 잠시 뒤 다시
  end if;

  insert into public.revgift_box_invoice_cancellations (invoice_id, box_id, cancelled_by, reason, snapshot, payments, notifications)
  values (
    v_inv.id, v.id, auth.uid(), v_reason,
    public.revgift_box_invoice_view(v_inv.id),
    coalesce((select jsonb_agg(jsonb_build_object('toss_order_id', p.toss_order_id, 'status', p.status, 'amount_krw', p.amount_krw, 'created_at', p.created_at) order by p.created_at)
              from public.revgift_box_payments p where p.invoice_id = v_inv.id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('channel', n.channel, 'status', n.status, 'created_at', n.created_at, 'finished_at', n.finished_at) order by n.created_at, n.channel)
              from public.notification_outbox n where n.revgift_invoice_id = v_inv.id), '[]'::jsonb));

  -- 명세서를 지우면 팬 줄·결제 줄·결제 요청 알림 줄이 함께 지워진다(cascade). 초기 크리에이터 건수(INV-GB15)도 지운 줄만큼 풀린다.
  delete from public.revgift_box_invoices where id = v_inv.id;
  update public.revgift_boxes
  set status = 'arrived', invoiced_at = null, code_voided_at = null, invoice_paused_at = now()
  where id = v.id;
  return jsonb_build_object('box_id', v.id);
end $$;

-- INV-GB29 ③: 멈춘 선물함의 받은 큰 상자 착불 금액 고치기 — 대표만
create or replace function public.office_gift_box_set_carton_cod(p_carton_id uuid, p_cod_fee_krw integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revgift_boxes;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception '대표만 처리한다' using errcode = '42501';
  end if;
  if p_cod_fee_krw is null or p_cod_fee_krw < 0 or p_cod_fee_krw > (public.revgift_box_rules() ->> 'cod_max_krw')::integer then
    raise exception '착불 금액 꼴이 틀리다' using errcode = '22023';
  end if;
  select b.* into v from public.revgift_boxes b join public.revgift_box_cartons c on c.box_id = b.id where c.id = p_carton_id for update of b;
  if not found then
    raise exception '큰 상자를 찾을 수 없다' using errcode = 'P0002';
  end if;
  if v.invoice_paused_at is null then
    raise exception '결제 요청을 취소한 선물함에서만 고친다' using errcode = '55000';
  end if;
  update public.revgift_box_cartons set cod_fee_krw = p_cod_fee_krw where id = p_carton_id;
end $$;

-- INV-GB29 ④: 결제 요청 다시 보내기 — 대표만. 멈춤을 풀고 평소 조건으로 낸다.
create or replace function public.office_gift_box_resume_invoice(p_box_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revgift_boxes;
  v_invoice uuid;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception '대표만 처리한다' using errcode = '42501';
  end if;
  select * into v from public.revgift_boxes b where b.id = p_box_id for update;
  if not found then
    raise exception '선물함을 찾을 수 없다' using errcode = 'P0002';
  end if;
  if v.invoice_paused_at is null then
    raise exception '결제 요청을 취소한 선물함만 다시 보낸다' using errcode = '55000';
  end if;
  update public.revgift_boxes set invoice_paused_at = null where id = v.id;
  v_invoice := public.revgift_box_try_invoice(v.id);
  if v_invoice is null then
    return jsonb_build_object('result', 'not_ready');
  end if;
  return jsonb_build_object('result', 'issued', 'invoice_id', v_invoice);
end $$;

-- INV-GB28 + GB29 ⑤: 현황 — 살아 있는 명세서와 취소한 명세서(voided)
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
    select jsonb_agg(r.row order by (r.row ->> 'created_at')::timestamptz desc, r.row ->> 'id')
    from (
      select public.revgift_box_invoice_view(i.id) || jsonb_build_object(
        'status', case
          when exists (select 1 from public.revgift_box_payments p where p.invoice_id = i.id and p.status = 'done') or b.status in ('paid', 'done') then 'paid'
          when b.status = 'cancelled' then 'cancelled'
          when exists (select 1 from public.revgift_box_payments p where p.invoice_id = i.id and p.status = 'confirming') then 'confirming'
          when b.status in ('overdue', 'returning', 'returned') or now() >= b.invoiced_at + make_interval(hours => v_due_hours) then 'overdue'
          else 'requested' end,
        'cancelled_at', null, 'cancel_reason', null, 'paused', false, 'current_cartons', '[]'::jsonb) as row
      from public.revgift_box_invoices i
      join public.revgift_boxes b on b.id = i.box_id
      union all
      select x.snapshot || jsonb_build_object(
        'status', 'voided', 'cancelled_at', x.cancelled_at, 'cancel_reason', x.reason,
        -- 멈춤 표시와 지금 큰 상자는 그 선물함의 가장 최근 취소 줄에만(다시 보내기·착불 고치기 자리)
        'paused', p.paused,
        'current_cartons', case when p.paused then coalesce((
          select jsonb_agg(jsonb_build_object('id', c.id, 'received_at', c.received_at, 'waybill_no', c.waybill_no, 'cod_fee_krw', c.cod_fee_krw) order by c.received_at, c.id)
          from public.revgift_box_cartons c where c.box_id = x.box_id), '[]'::jsonb) else '[]'::jsonb end)
      from public.revgift_box_invoice_cancellations x
      join public.revgift_boxes b on b.id = x.box_id
      cross join lateral (
        select b.invoice_paused_at is not null
               and not exists (select 1 from public.revgift_box_invoice_cancellations y
                               where y.box_id = x.box_id and (y.cancelled_at, y.id) > (x.cancelled_at, x.id)) as paused
      ) p
    ) r
  ), '[]'::jsonb);
end $$;

-- ── 다시 만드는 기존 함수(멈춤 조건만 더함) ──

create or replace function public.revgift_box_try_invoice(p_box_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revgift_boxes;
  v_rules jsonb := public.revgift_box_rules();
  v_measured uuid[];
  v_lines jsonb;
  v_invoice uuid;
begin
  select * into v from public.revgift_boxes b where b.id = p_box_id for update;
  -- INV-GB29 ③: 결제 요청을 취소한 뒤 「다시 보내기」 전에는 어떤 경로(실측·자동 처리·확인 필요 풀기)로도 내지 않는다
  if v.status is distinct from 'arrived'
     or v.invoice_paused_at is not null
     or exists (select 1 from public.revgift_box_holds h where h.box_id = v.id and h.resolved_at is null and h.expired_at is null)
     or exists (select 1 from public.revgift_box_applications a where a.box_id = v.id and a.status = 'selected')
     or ((select count(*) from public.revgift_box_cartons c where c.box_id = v.id) < coalesce(v.carton_count, 1)
         and now() < v.first_received_at + make_interval(hours => (v_rules ->> 'carton_wait_hours')::integer)) then
    return null;
  end if;
  if not exists (select 1 from public.revgift_box_applications a where a.box_id = v.id and a.status = 'measured') then
    perform public.revgift_box_start_nothing_return(v.id);
    return null;
  end if;
  if to_regprocedure('pii.revgift_box_regions(uuid[])') is null then
    return null;
  end if;
  select array_agg(a.id order by a.label_no) into v_measured
  from public.revgift_box_applications a where a.box_id = v.id and a.status = 'measured';
  if v_measured is null then
    return null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'application_id', a.id, 'tier', a.measured_tier, 'personal_krw', a.personal_krw, 'region', r.surcharge_region) order by a.label_no), '[]'::jsonb)
  into v_lines
  from public.revgift_box_applications a
  join pii.revgift_box_regions(v_measured) r on r.application_id = a.id;
  update public.revgift_box_applications a set status_before_end = a.status, status = 'ended'
  where a.id = any (v_measured) and not exists (select 1 from jsonb_array_elements(v_lines) x where (x ->> 'application_id')::uuid = a.id);
  if jsonb_array_length(v_lines) = 0 then
    perform public.revgift_box_start_nothing_return(v.id);
    return null;
  end if;
  v_invoice := public.revgift_box_write_invoice(v.id, v_lines, now());
  update public.revgift_boxes set status = 'invoiced', invoiced_at = now(), code_voided_at = coalesce(code_voided_at, now()) where id = v.id;
  -- 알림 INV-N27 (2026-12-14): 선물함 주인에게 결제 요청 — 명세서마다 한 번(줄 이름에 명세서가 들어간다). 금액·기한은 꺼낼 때 DB 가 정한다.
  -- 카카오 줄은 이 종류의 템플릿 코드가 있을 때만(INV-N7)
  insert into public.notification_outbox (kind, revgift_invoice_id, round, account_id, channel, event_at)
  select 'revgift_box_invoice', v_invoice, 1, v.owner_id, ch.channel, now()
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email' or exists (select 1 from public.notification_kakao_templates t where t.kind = 'revgift_box_invoice')
  on conflict do nothing;
  return v_invoice;
end $$;

create or replace function public.office_gift_box_measure(p_code text, p_label text, p_nickname text, p_size_cm numeric, p_weight_kg numeric, p_personal_krw integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revgift_boxes;
  v_rules jsonb := public.revgift_box_rules();
  v_tier text;
  v_large integer;
  v_label_no bigint;
  v_app public.revgift_box_applications;
  v_written text;
  v_nick text := btrim(coalesce(p_nickname, ''));
begin
  if not public.is_operator() then
    raise exception '운영자만 처리한다' using errcode = '42501';
  end if;
  if num_nonnulls(nullif(btrim(coalesce(p_label, '')), ''), nullif(v_nick, '')) <> 1
     or p_size_cm is null or p_size_cm <= 0 or p_size_cm > 1000 or p_weight_kg is null or p_weight_kg <= 0 or p_weight_kg > 1000 then
    raise exception '실측 값 꼴이 틀리다' using errcode = '22023';
  end if;
  v_tier := public.revgift_box_tier_of(p_size_cm, p_weight_kg);
  -- INV-GB16: 대형 초과는 실비가 있어야 하고 대형 택배비 이상 상한 이하, 그 밖에는 실비가 없다
  select f.fee_krw into v_large from public.fan_send_fees f where f.tier = 'large';
  if v_tier = 'oversize' then
    if p_personal_krw is null or p_personal_krw < v_large or p_personal_krw > (v_rules ->> 'personal_max_krw')::integer then
      raise exception '개인접수 실비는 대형 택배비 이상 상한 이하' using errcode = '22023';
    end if;
  elsif p_personal_krw is not null then
    raise exception '대형 초과에만 실비를 넣는다' using errcode = '22023';
  end if;

  select * into v from public.revgift_boxes b
  where b.inbound_code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')) and b.code_voided_at is null
  for update;
  if not found then
    raise exception '선물함을 찾을 수 없다' using errcode = 'P0002';
  end if;
  if v.status not in ('arrived', 'held') then
    raise exception '도착한 선물함만 잰다' using errcode = 'P0022';
  end if;

  if v_nick = '' then
    if upper(btrim(p_label)) ~ '^GB[0-9]{1,12}$' then
      v_label_no := substr(upper(btrim(p_label)), 3)::bigint;
      select * into v_app from public.revgift_box_applications a where a.label_no = v_label_no;
    end if;
    if v_app.id is not null and v_app.box_id = v.id then
      perform 1 from public.revgift_box_applications a where a.id = v_app.id for update;
      select * into v_app from public.revgift_box_applications a where a.id = v_app.id;
      -- INV-GB29 ③: 결제 요청을 취소하고 멈춘 선물함에서만 실측한 선물을 다시 잰다(새 값으로 덮어씀)
      if v_app.status = 'measured' and v.invoice_paused_at is null then
        raise exception '이미 실측한 선물이다' using errcode = '55000';
      end if;
    end if;
    -- 라벨이 다른 선물함 것이면 그 라벨에 찍힌 닉네임이 「작성한 닉네임」이다(S10c)
    v_written := coalesce((select p.nickname from public.profiles p where p.id = v_app.fan_id), upper(btrim(p_label)));
  else
    select a.* into v_app from public.revgift_box_applications a join public.profiles p on p.id = a.fan_id
    where a.box_id = v.id and p.nickname = v_nick
      and (a.status = 'selected' or (a.status = 'measured' and v.invoice_paused_at is not null))
    order by (a.status = 'selected') desc, a.label_no
    limit 1
    for update of a;
    v_written := v_nick;
  end if;

  if v_app.id is not null and v_app.box_id = v.id
     and (v_app.status = 'selected' or (v_app.status = 'measured' and v.invoice_paused_at is not null)) then
    update public.revgift_box_applications
    set status = 'measured', measured_tier = v_tier, measured_size_cm = p_size_cm, measured_weight_kg = p_weight_kg, personal_krw = p_personal_krw, measured_at = now()
    where id = v_app.id;
    perform public.revgift_box_try_invoice(v.id);
    return jsonb_build_object('result', 'measured', 'nickname', (select p.nickname from public.profiles p where p.id = v_app.fan_id), 'tier', v_tier);
  end if;

  insert into public.revgift_box_holds (box_id, written_nickname, measured_tier, measured_size_cm, measured_weight_kg, personal_krw, recorded_by)
  values (v.id, left(v_written, 40), v_tier, p_size_cm, p_weight_kg, p_personal_krw, auth.uid());
  if v.status = 'arrived' then
    update public.revgift_boxes set status = 'held' where id = v.id;
  end if;
  return jsonb_build_object('result', 'held', 'tier', v_tier);
end $$;

create or replace function public.office_gift_box_lookup(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.revgift_boxes;
begin
  if not public.is_operator() then
    raise exception '운영자만 처리한다' using errcode = '42501';
  end if;
  select * into v from public.revgift_boxes b
  where b.inbound_code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')) and b.code_voided_at is null;
  if not found then
    raise exception '선물함을 찾을 수 없다' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', v.id, 'name', v.name, 'status', v.status, 'carton_count', v.carton_count,
    'invoice_paused', v.invoice_paused_at is not null, -- INV-GB29: 결제 요청을 취소하고 다시 보내기 전(실측한 선물을 다시 잴 수 있다)
    'cartons_received', (select count(*) from public.revgift_box_cartons c where c.box_id = v.id),
    'open_holds', (select count(*) from public.revgift_box_holds h where h.box_id = v.id and h.resolved_at is null and h.expired_at is null),
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object('label', public.revgift_box_label_text(a.label_no), 'nickname', p.nickname, 'status', a.status, 'tier', a.measured_tier)
                       order by p.nickname, a.label_no)
      from public.revgift_box_applications a join public.profiles p on p.id = a.fan_id
      where a.box_id = v.id and a.status in ('selected', 'measured')), '[]'::jsonb));
end $$;

revoke all on function public.revgift_box_try_invoice(uuid) from public, anon, authenticated, service_role;
revoke all on function public.office_gift_box_measure(text, text, text, numeric, numeric, integer) from public, anon, service_role;
grant execute on function public.office_gift_box_measure(text, text, text, numeric, numeric, integer) to authenticated;
revoke all on function public.office_gift_box_lookup(text) from public, anon, service_role;
grant execute on function public.office_gift_box_lookup(text) to authenticated;
revoke all on function public.office_gift_box_invoices() from public, anon, service_role;
grant execute on function public.office_gift_box_invoices() to authenticated;
revoke all on function public.office_gift_box_cancel_invoice(uuid, text) from public, anon, service_role;
grant execute on function public.office_gift_box_cancel_invoice(uuid, text) to authenticated;
revoke all on function public.office_gift_box_set_carton_cod(uuid, integer) from public, anon, service_role;
grant execute on function public.office_gift_box_set_carton_cod(uuid, integer) to authenticated;
revoke all on function public.office_gift_box_resume_invoice(uuid) from public, anon, service_role;
grant execute on function public.office_gift_box_resume_invoice(uuid) to authenticated;

commit;
