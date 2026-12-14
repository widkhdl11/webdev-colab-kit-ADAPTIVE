-- 선물함 결제 요청 알림 — 명세서가 나오면 선물함 주인 크리에이터에게 (notifications INV-N27, 2026-12-14 결정 카드 fankkuk-20261214-5-d1 「추천대로」 ②)
-- 스펙: docs/specs/notifications.md INV-N27 · INV-N1(결제 금액·결제 기한 날짜) · 종류 표, revgift-box INV-GB26 끝 줄. 시험: tests/integration/revgift-box-invoice-notice-db.integration.test.ts
--
-- 무엇을 하나
--   1) 발송 대기 표에 새 종류 revgift_box_invoice 와 대상 칸 revgift_invoice_id(명세서)를 더한다. 주문이 없는 종류다. 줄 이름(notification_outbox_once)에 명세서가 들어가
--      명세서·계정·통로마다 한 줄이다. 줄 지킴 트리거·보내는 순간의 판정(사건 잠금·같은 사건 비교)도 그 칸을 사건의 이름에 넣는다.
--   2) 종류 판정 — 「확인 요청 알림」 묶음의 끌 수 없는 알림(스위치 키 revgift_box_invoice, 크리에이터). 설정 읽기의 종류 목록에도 더한다.
--   3) 넣는 자리: 명세서를 쓰고 선물함을 결제 요청(invoiced)으로 바꾸는 revgift_box_try_invoice — 20261109000003 정의 그대로에 줄 넣기만 더한다.
--      카카오 줄은 템플릿 코드가 있을 때만(INV-N7). 2026-12-14 지금은 템플릿 검수 전이라 메일 줄만 생긴다.
--   4) 꺼내기(notification_claim) — 20261211000200 정의 그대로에, 보내기 직전 미납 확인(결제 요청 상태 · 결제 기한 전 · 「승인 중」 없음 — 아니면 invoice_not_due 로 건너뜀)과
--      금액(저장된 명세서 금액)·기한(명세서 발행 + pay_due_hours)을 amount_krw · due_at 으로 내주는 것을 더한다. 기한 판정은 지금 할 일 카드(20261214000300)와 같은 식이다.
--   다시 만드는 함수의 본문은 각 최신 정의를 그대로 옮겼다 — 줄 지킴 트리거 20261210000400, 스위치 목록·종류 판정·꺼내기 20261211000200,
--   설정 읽기 20261211000400, 보내는 순간의 판정 20261212000100, 명세서 내기 20261109000003.
-- pii 는 건드리지 않는다. 칸은 if not exists, 제약·인덱스는 지우고 다시, 함수는 다시 만들기 — 두 번 돌려도 같다. 줄을 지우거나 고치지 않는다.

begin;

set check_function_bodies = off;

-- ── 1. 발송 줄 칸·제약 ─────────────────────────────────────────────

alter table public.notification_outbox add column if not exists revgift_invoice_id uuid references public.revgift_box_invoices (id) on delete cascade;

alter table public.notification_outbox drop constraint if exists notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check check (kind = any (array[
  'approval_request', 'approval_reminder', 'arrived', 'inspected', 'shipped', 'in_transit', 'delivered', 'hold', 'box_arrived', 'hold_fan',
  'box_missing', 'gift_pending_box', 'gift_undelivered', 'difference_due', 'payment_canceled', 'difference_canceled', 'gift_reply', 'gift_received',
  'creator_check', 'box_no_code', 'revgift_offer', 'return_address', 'return_address_reminder', 'status_digest',
  'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify', 'revgift_box_invoice'
]));

alter table public.notification_kakao_templates drop constraint if exists notification_kakao_templates_kind_check;
alter table public.notification_kakao_templates add constraint notification_kakao_templates_kind_check check (kind = any (array[
  'approval_request', 'approval_reminder', 'arrived', 'inspected', 'shipped', 'in_transit', 'delivered', 'hold', 'box_arrived', 'hold_fan',
  'box_missing', 'gift_pending_box', 'gift_undelivered', 'difference_due', 'payment_canceled', 'difference_canceled', 'gift_reply', 'gift_received',
  'creator_check', 'box_no_code', 'revgift_offer', 'return_address', 'return_address_reminder', 'status_digest',
  'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify', 'revgift_box_invoice'
]));

-- 주문이 없는 종류: 선물함 결제 요청이 더해진다(명세서를 가리킨다)
alter table public.notification_outbox drop constraint if exists notification_outbox_order_kind;
alter table public.notification_outbox add constraint notification_outbox_order_kind check (
  order_id is not null
  or kind = any (array['box_arrived', 'revgift_offer', 'box_no_code', 'return_address', 'return_address_reminder', 'status_digest', 'inquiry_reply', 'channel_verify', 'revgift_box_invoice'])
  or (kind = 'shipped' and ship_batch_id is not null)
);

-- 명세서를 가리키는 종류는 선물함 결제 요청 하나다 — 그 종류는 명세서가 꼭 있다
alter table public.notification_outbox drop constraint if exists notification_outbox_revgift_invoice_kind;
alter table public.notification_outbox add constraint notification_outbox_revgift_invoice_kind check ((kind = 'revgift_box_invoice') = (revgift_invoice_id is not null));

-- 줄의 이름(INV-N4): 명세서가 더해진다
drop index if exists public.notification_outbox_once;
create unique index notification_outbox_once on public.notification_outbox
  (kind, order_id, approval_request_id, parcel_id, unmatched_id, share_id, inquiry_id, due_date, ship_batch_id, revgift_invoice_id, round, account_id, channel, digest_date) nulls not distinct;

-- 줄 지킴 — 20261210000400 과 같고, 바꿀 수 없는 이름 칸에 명세서를 더한다
CREATE OR REPLACE FUNCTION public.notification_outbox_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.attempts <> 0 then
      raise exception '발송 대기 줄은 대기로만 생긴다' using errcode = '23514';
    end if;
  else
    if old.status in ('sent', 'failed', 'skipped') then
      raise exception '끝난 발송 줄은 바꿀 수 없다' using errcode = '55000';
    end if;
    if (new.kind, new.order_id, new.approval_request_id, new.parcel_id, new.unmatched_id, new.share_id, new.inquiry_id, new.due_date, new.ship_batch_id, new.revgift_invoice_id, new.round, new.account_id, new.channel, new.event_at, new.created_at, new.digest_date, new.item_count)
       is distinct from (old.kind, old.order_id, old.approval_request_id, old.parcel_id, old.unmatched_id, old.share_id, old.inquiry_id, old.due_date, old.ship_batch_id, old.revgift_invoice_id, old.round, old.account_id, old.channel, old.event_at, old.created_at, old.digest_date, old.item_count) then
      raise exception '발송 줄의 이름은 바꿀 수 없다' using errcode = '55000';
    end if;
    if not (
      (old.status = 'pending' and new.status in ('pending', 'sending', 'skipped', 'failed'))
      or (old.status = 'sending' and new.status in ('pending', 'sent', 'failed', 'skipped'))
    ) then
      raise exception '발송 줄 상태를 % 에서 % 로 바꿀 수 없다', old.status, new.status using errcode = '55000';
    end if;
  end if;
  if new.fake and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_notifications') then
    raise exception '가짜 발송 표시는 이 DB 에서 받지 않는다' using errcode = '42501';
  end if;
  return new;
end $function$;

-- ── 2. 종류 → 묶음·스위치 (20261211000200 과 같고 선물함 결제 요청 한 줄씩) ──

create or replace function public.notification_item_catalog()
returns table (item_key text, category text, offable boolean, audience text, sort_order smallint)
language sql immutable
set search_path = ''
as $$
  select v.item_key, v.category, v.offable, v.audience, v.sort_order::smallint
  from (values
    ('gift_approved',    'progress', true,  'fan',     1),
    ('shipped',          'progress', true,  'both',    2),
    ('delivered',        'progress', true,  'fan',     3),
    ('gift_reply',       'progress', true,  'fan',     4),
    ('payment_done',     'request',  false, 'fan',     11),
    ('approval_request', 'request',  false, 'creator', 12),
    ('creator_check',    'request',  false, 'creator', 13),
    ('difference_due',   'request',  false, 'fan',     14),
    ('return_address',   'request',  false, 'both',    15),
    ('revgift_offer',    'request',  false, 'fan',     16),
    -- 선물함 결제 요청(notifications INV-N27, 2026-12-14) — 결제 기한이 지나면 선물이 착불로 돌아간다
    ('revgift_box_invoice', 'request', false, 'creator', 17),
    ('hold_fan',         'trouble',  true,  'fan',     21),
    ('hold',             'trouble',  true,  'creator', 22),
    ('box_no_code',      'trouble',  true,  'both',    23),
    ('box_missing',      'trouble',  false, 'fan',     24),
    ('gift_pending_box', 'trouble',  true,  'fan',     25),
    ('gift_undelivered', 'trouble',  true,  'fan',     26),
    ('payment_canceled', 'trouble',  true,  'fan',     27)
  ) as v (item_key, category, offable, audience, sort_order);
$$;

create or replace function public.notification_kind_policy(p_kind text)
returns table (category text, item_key text, offable boolean, always boolean)
language sql immutable
set search_path = ''
as $$
  with m (kind, item_key, always, category) as (
    values
      ('gift_approved', 'gift_approved', false, null::text),
      ('shipped', 'shipped', false, null),
      ('in_transit', 'delivered', false, null),
      ('delivered', 'delivered', false, null),
      ('gift_reply', 'gift_reply', false, null),
      ('payment_done', 'payment_done', false, null),
      ('approval_request', 'approval_request', false, null),
      ('approval_reminder', 'approval_request', false, null),
      -- 「한 번에 받기」 묶음(승인 대기 N건)은 승인 요청 줄에 든다 — 끌 수 없다
      ('status_digest', 'approval_request', false, null),
      ('creator_check', 'creator_check', false, null),
      ('difference_due', 'difference_due', false, null),
      ('return_address', 'return_address', false, null),
      ('return_address_reminder', 'return_address', false, null),
      ('revgift_offer', 'revgift_offer', false, null),
      ('revgift_box_invoice', 'revgift_box_invoice', false, null),
      ('hold_fan', 'hold_fan', false, null),
      ('hold', 'hold', false, null),
      ('box_no_code', 'box_no_code', false, null),
      ('box_missing', 'box_missing', false, null),
      ('gift_pending_box', 'gift_pending_box', false, null),
      ('gift_undelivered', 'gift_undelivered', false, null),
      ('payment_canceled', 'payment_canceled', false, null),
      ('difference_canceled', 'payment_canceled', false, null),
      ('inquiry_reply', null, true, null),
      ('channel_verify', null, true, null),
      ('arrived', null, false, 'progress'),
      ('inspected', null, false, 'progress'),
      ('box_arrived', null, false, 'progress'),
      ('gift_received', null, false, 'progress')
  )
  select coalesce(c.category, m.category), m.item_key, coalesce(c.offable, not m.always), m.always
  from m left join public.notification_item_catalog() c on c.item_key = m.item_key
  where m.kind = p_kind;
$$;

-- 설정 읽기 — 20261211000400 과 같고, 종류 목록에 선물함 결제 요청을 더한다
create or replace function public.notification_settings_of(p_account uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'channels', (
      select jsonb_object_agg(k.category, coalesce(p.channel, 'kakao'))
      from (values ('progress'), ('request'), ('trouble')) as k (category)
      left join public.notification_channel_prefs p on p.account_id = p_account and p.category = k.category),
    'items', (
      select jsonb_agg(jsonb_build_object(
               'key', c.item_key,
               'category', c.category,
               'audience', c.audience,
               'offable', c.offable,
               -- 끌 수 없는 알림은 저장 값과 상관없이 켬이다
               'enabled', (not c.offable) or coalesce(i.enabled, true),
               -- 화면의 「카카오톡 준비 중이라 이메일로 발송됩니다」(INV-NP4) — 그 줄에 드는 종류 전부에 템플릿 코드가 있는가.
               -- 종류 목록은 템플릿 표의 종류 칸 검사와 같다(알림 종류 전부)
               'kakao_template', not exists (
                 select 1
                 from unnest(array[
                   'approval_request', 'approval_reminder', 'arrived', 'inspected', 'shipped', 'in_transit', 'delivered', 'hold',
                   'box_arrived', 'hold_fan', 'box_missing', 'gift_pending_box', 'gift_undelivered', 'difference_due', 'payment_canceled',
                   'difference_canceled', 'gift_reply', 'gift_received', 'creator_check', 'box_no_code', 'revgift_offer', 'return_address',
                   'return_address_reminder', 'status_digest', 'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify',
                   'revgift_box_invoice'
                 ]) as k (kind)
                 join lateral public.notification_kind_policy(k.kind) kp on true
                 where kp.item_key = c.item_key
                   and not exists (select 1 from public.notification_kakao_templates t where t.kind = k.kind)))
             order by c.sort_order)
      from public.notification_item_catalog() c
      left join public.notification_item_prefs i on i.account_id = p_account and i.item_key = c.item_key)
  );
$$;

-- ── 3. 보내는 순간의 판정 — 20261212000100 과 같고, 같은 사건의 이름에 명세서를 더한다 ──
create or replace function public.notification_send_decision(p_outbox_id uuid)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  n public.notification_outbox;
  v_category text;
  v_item text;
  v_offable boolean;
  v_always boolean;
  v_m text;
  v_s boolean;
  v_k boolean;
  v_pick text;
  v_prev text;
  v_kakao_status text;
  v_kakao_code text;
begin
  select * into n from public.notification_outbox o where o.id = p_outbox_id;
  if not found or n.status <> 'sending' then
    return 'not_claimed';
  end if;
  select p.category, p.item_key, p.offable, p.always into v_category, v_item, v_offable, v_always
  from public.notification_kind_policy(n.kind) p;
  if not found then
    return 'unknown_kind';
  end if;

  -- 같은 사건의 판정은 한 줄씩(S2g). 잠금 뒤의 문장은 앞 판정이 적은 통로를 본다
  perform pg_advisory_xact_lock(hashtextextended(
    'notification_event:' || row(n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.revgift_invoice_id, n.round, n.account_id, n.digest_date)::text, 0));

  if exists (
    select 1 from public.notification_outbox s
    where s.id <> n.id and s.channel <> n.channel and s.status = 'sent'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.revgift_invoice_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.revgift_invoice_id, n.round, n.account_id, n.digest_date)
  ) then
    return 'other_channel_sent';
  end if;

  v_k := public.notification_kakao_template_ready(n.kind, n.order_id) and exists (
    select 1 from public.notification_outbox s
    where s.channel = 'kakao'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.revgift_invoice_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.revgift_invoice_id, n.round, n.account_id, n.digest_date)
  );

  if v_always then
    v_pick := case when v_k then 'kakao' else 'email' end;
  else
    v_m := coalesce((select p.channel from public.notification_channel_prefs p where p.account_id = n.account_id and p.category = v_category), 'kakao');
    v_s := v_item is null or coalesce((select i.enabled from public.notification_item_prefs i where i.account_id = n.account_id and i.item_key = v_item), true);
    if v_offable and (not v_s or v_m = 'none') then
      return 'pref_off';
    end if;
    v_pick := case when v_m = 'email' then 'email' when v_k then 'kakao' else 'email' end;
  end if;

  -- 같은 사건에서 앞 판정이 고른 통로가 있으면 그것을 따른다(이 줄을 다시 판정할 때도)
  select e.channel into v_prev
  from public.notification_event_picks e
  join public.notification_outbox s on s.id = e.outbox_id
  where (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.revgift_invoice_id, s.round, s.account_id, s.digest_date)
        is not distinct from
        (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.revgift_invoice_id, n.round, n.account_id, n.digest_date)
  order by e.picked_at, e.outbox_id
  limit 1;
  if v_prev is not null then
    v_pick := v_prev;
  else
    insert into public.notification_event_picks (outbox_id, channel) values (n.id, v_pick)
    on conflict (outbox_id) do nothing;
  end if;

  if n.channel = v_pick then
    return 'send';
  end if;

  -- INV-NP5 (2026-12-12): 이 사건이 카카오로 정해졌는데 이 줄이 메일 줄이면, 같은 사건의 카카오 줄이 어떻게 됐는지 본다.
  --   아직 끝나지 않음(대기·보내는 중) → 기다림. 솔라피 접수 전에 멈춤(건너뜀 중 멈춘 이유 · 다시 시도 끝 실패) → 이 메일 줄을 보낸다(대신 보냄).
  --   보냄은 위의 other_channel_sent 가 이미 막았다. 그 밖의 건너뜀(끔·다른 통로·그 사이 닫힌 사건)은 지금처럼 건너뜀.
  if n.channel = 'email' and v_pick = 'kakao' then
    select s.status, s.error_code into v_kakao_status, v_kakao_code
    from public.notification_outbox s
    where s.channel = 'kakao'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.revgift_invoice_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.revgift_invoice_id, n.round, n.account_id, n.digest_date)
    limit 1;
    if not found then
      return 'fallback';
    end if;
    if v_kakao_status in ('pending', 'sending') then
      return 'wait';
    end if;
    if v_kakao_status = 'failed'
       or (v_kakao_status = 'skipped' and v_kakao_code in ('no_contact', 'alimtalk_unavailable', 'body_unavailable', 'template_missing')) then
      return 'fallback';
    end if;
  end if;
  return 'other_channel';
end $$;

revoke all on function public.notification_send_decision(uuid) from public, anon, authenticated;
grant execute on function public.notification_send_decision(uuid) to service_role;

-- ── 4. 꺼내기 — 20261211000200 과 같고, 선물함 결제 요청의 미납 확인과 금액·기한을 더한다 ──
CREATE OR REPLACE FUNCTION public.notification_claim(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, kind text, channel text, round smallint, order_no text, nickname text, undelivered_reason text, must_deliver boolean, attempts integer, claimed_at timestamp with time zone, sender_name text, dispose_due_at timestamp with time zone, waiting_count integer, days_left integer, item_count integer, recipient_is_creator boolean, sender_count integer, amount_krw integer, due_at timestamp with time zone, box_count integer, total_box_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return query
  with picked as (
    select n.id,
           case
             -- 승인 요청(결제마다 한 통, INV-NB1 ③ — 2026-12-11): 보내는 순간 그 주문의 요청이 이미 승인·거절·반려됐으면 보내지 않는다.
             -- 다른 대기 건이 남아 있어도 — 그 건들은 각자의 알림이 이미 갔다
             when n.kind = 'approval_request' and not public.approval_request_open(n.approval_request_id) then 'request_not_waiting'
             -- 승인 재알림: 그 요청이 대기가 아니면 보내지 않는다(INV-NB2). (2026-12-11 「창이 열려 있으면 건너뜀」은 없앴다)
             when n.kind = 'approval_reminder' and not public.approval_request_open(n.approval_request_id) then 'request_not_waiting'
             -- 하루 묶음(「승인 대기 N건」, INV-NB5 ②): 보내는 순간 그 크리에이터의 대기가 0건이면 보내지 않는다
             when n.kind = 'status_digest' and not exists (
               select 1 from public.approval_requests r join public.orders o on o.id = r.order_id join public.creators cr on cr.id = o.creator_id
               where cr.profile_id = n.account_id and public.approval_request_open(r.id)) then 'no_waiting_requests'
             when n.kind = 'revgift_offer' and not exists (
               select 1 from public.revgift_shares s join public.revgift_sends d on d.id = s.send_id
               where s.id = n.share_id and s.reply = 'waiting' and s.cancelled_at is null and d.status = 'done'
                 and now() < public.revgift_deadline(d.settled_at)) then 'share_not_waiting'
             -- 반송 주소 재알림: 그 사이 확인했거나 반송 대기가 아니면 보내지 않는다(INV-N22 「이미 확인한 상자에는 가지 않는다」)
             when n.kind = 'return_address_reminder' and n.parcel_id is not null and not exists (
               select 1 from public.office_parcels x where x.id = n.parcel_id and x.state = 'return_waiting' and x.return_confirmed_at is null) then 'return_not_waiting'
             -- 같은 처분 날짜끼리 묶은 재알림(2026-12-09): 그 주문(몫)에 그 날짜로 아직 확인하지 않은 반송 대기 상자가 하나도 없으면 보내지 않는다
             when n.kind = 'return_address_reminder' and n.parcel_id is null and not exists (
               select 1 from public.office_parcels x left join public.boxes b on b.id = x.box_id
               where (b.order_id = n.order_id or x.share_id = n.share_id)
                 and x.state = 'return_waiting' and x.return_confirmed_at is null
                 and ((x.return_waiting_at + interval '720 hours') at time zone 'Asia/Seoul')::date = n.due_date) then 'return_not_waiting'
             -- 채널 인증 안내(INV-N26): 보내는 순간 인증을 요청했거나(기한 안의 신청) 인증됐거나 지금 반려 상태거나, 크리에이터가 아니게 됐으면 보내지 않는다
             when n.kind = 'channel_verify' and not exists (
               select 1 from public.creators k
               where k.profile_id = n.account_id and k.withdrawn_at is null and not k.identity_verified
                 and not public.channel_verify_blocked(n.account_id)) then 'channel_verify_not_needed'
             -- 추적 장치 발견·확인할 선물 재알림(차례 2, INV-N13 — 2026-10-21): 그 사이 골랐거나 처리·기한 지남·질문이 닫혔으면 보내지 않는다
             when n.kind in ('hold', 'creator_check') and n.round = 2 and not exists (
               select 1 from public.office_parcels x join public.office_creator_checks k on k.parcel_id = x.id
               where x.id = n.parcel_id
                 and x.state = (case when n.kind = 'hold' then 'tracker_held' else 'held' end)::public.office_state
                 and k.choice is null and k.answer is null and now() < x.inspected_at + interval '168 hours'
                 and (n.kind = 'hold' or not public.office_parcel_dead(x))) then 'check_not_waiting'
             -- 추가 결제 재알림(차례 2, INV-N18 — 2026-10-21): 그 주문에 아직 낼 수 있는 차액이 없으면(모두 결제·반송 대상·주문 끝남) 보내지 않는다
             when n.kind = 'difference_due' and n.round = 2 and not exists (
               select 1 from public.payments d join public.orders o on o.id = d.order_id
               where d.order_id = n.order_id and d.kind = 'difference' and d.status in ('pending', 'failed') and d.expired_at is null
                 and o.status in ('registered', 'received', 'labeled', 'inspected')
                 and coalesce(now() < public.difference_due_at(d.box_id), true)) then 'difference_not_due'
             -- 선물함 결제 요청(INV-N27, 2026-12-14): 보내는 순간 그 명세서가 아직 낼 수 있는 결제 요청일 때만 — 결제 요청 상태 · 결제 기한 전 · 결제 「승인 중」 없음.
             -- 지금 할 일의 명세서 결제 카드(my_revgift_box_cards, revgift-box INV-GB26)가 보이는 조건과 같다
             when n.kind = 'revgift_box_invoice' and not exists (
               select 1 from public.revgift_box_invoices i join public.revgift_boxes b on b.id = i.box_id
               where i.id = n.revgift_invoice_id and b.status = 'invoiced'
                 and now() < b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer)
                 and not exists (select 1 from public.revgift_box_payments x where x.invoice_id = i.id and x.status = 'confirming')) then 'invoice_not_due'
           end as closed_code,
           (now() >= n.event_at + interval '24 hours') as expired
    from public.notification_outbox n
    where n.status = 'pending' and n.next_attempt_at <= now()
    order by n.next_attempt_at, n.id
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update of n skip locked
  ), expired as (
    update public.notification_outbox n
    set status = 'failed', error_code = 'expired', finished_at = now()
    from picked p
    where n.id = p.id and p.expired and n.status = 'pending'
    returning n.id
  ), skipped as (
    update public.notification_outbox n
    set status = 'skipped', error_code = p.closed_code, finished_at = now()
    from picked p
    where n.id = p.id and not p.expired and p.closed_code is not null and n.status = 'pending'
    returning n.id
  ), claimed as (
    update public.notification_outbox n
    set status = 'sending', claimed_at = clock_timestamp()
    from picked p
    where n.id = p.id and not p.expired and p.closed_code is null and n.status = 'pending'
    returning n.*
  ), waiting as (
    -- 받는 크리에이터의 대기 승인 요청 — 건수와 가장 이른 자동 반려 시각(결제 완료 + 168시간)을 보내는 순간에 센다(INV-NB1·NB2·NB5 ②)
    select cr.profile_id as account_id, count(*)::integer as n, min(o.registered_at) + interval '168 hours' as first_reject_at
    from public.approval_requests r join public.orders o on o.id = r.order_id join public.creators cr on cr.id = o.creator_id
    where public.approval_request_open(r.id)
      and cr.profile_id in (select c.account_id from claimed c where c.kind in ('approval_request', 'approval_reminder', 'status_digest'))
    group by cr.profile_id
  ), request_members as (
    -- 승인 요청 — 그 결제(주문)를 보낸 팬 한 명(INV-NB3 ①, 2026-12-11 — 결제마다 한 통이라 「외 N명」이 생기지 않는다)
    select c.id as outbox_id, r.created_at as came_at, r.id as request_id, o.fan_id
    from claimed c
    join public.approval_requests r on r.id = c.approval_request_id
    join public.orders o on o.id = r.order_id
    where c.kind = 'approval_request'
    union all
    -- 승인 재알림 — 보내는 순간 대기 중인 요청 전부, 자동 반려가 가장 이른(결제 완료가 가장 이른) 순(INV-NB3 ②)
    select c.id, o.registered_at, r.id, o.fan_id
    from claimed c
    join public.creators k on k.profile_id = c.account_id
    join public.orders o on o.creator_id = k.id
    join public.approval_requests r on r.order_id = o.id
    where c.kind = 'approval_reminder' and public.approval_request_open(r.id)
  ), request_senders as (
    -- 맨 앞 팬의 닉네임과 서로 다른 팬의 수(INV-N1 · INV-NB3, 2026-11-04)
    select rm.outbox_id, (array_agg(fp.nickname order by rm.came_at, rm.request_id))[1] as first_nickname, count(distinct rm.fan_id)::integer as fans
    from request_members rm join public.profiles fp on fp.id = rm.fan_id
    group by rm.outbox_id
  )
  select c.id, c.kind, c.channel, c.round,
         -- 묶음 알림은 주문번호를 내주지 않는다(INV-NB3)
         case when c.kind not in ('approval_request', 'approval_reminder', 'status_digest') then coalesce(o.order_no, rs.order_no, ss.order_no) end,
         pr.nickname,
         case when c.kind = 'gift_undelivered' then (case when o.status = 'expired' then 'expired' else 'declined' end) end,
         public.notification_kind_must_deliver(c.kind),
         c.attempts,
         c.claimed_at,
         -- 보낸 사람 이름(INV-N1): 역조공 받기 — 보낸 크리에이터의 공개 이름(크리에이터 줄이 없으면 닉네임) ·
         -- 승인 요청·재알림 — 맨 앞 팬의 닉네임 · 답장 도착 — 답장한 크리에이터의 공개 이름(2026-11-04). 다른 종류는 비어 있다
         case
           when c.kind = 'revgift_offer' then coalesce(cr.name, sp.nickname)
           when c.kind in ('approval_request', 'approval_reminder') then snd.first_nickname
           when c.kind = 'gift_reply' then coalesce(gc.name, gp.nickname)
           -- 승인함(INV-N24, 2026-12-09) — 승인한 크리에이터(그 주문의 크리에이터)의 공개 이름
           when c.kind = 'gift_approved' then coalesce(gc.name, gp.nickname)
         end,
         -- 반송 주소 재알림만 — 처분 예정 시각(반송 대기 + 720시간, INV-N22). 다른 종류는 비어 있다
         -- 같은 처분 날짜끼리 묶은 줄(2026-12-09)은 그 서울 날짜의 0시 — 본문은 날짜만 쓴다
         case when c.kind = 'return_address_reminder' then
           coalesce(pp.return_waiting_at + interval '720 hours', c.due_date::timestamp at time zone 'Asia/Seoul') end,
         -- 승인 요청·재알림만 — 보내는 순간의 승인 대기 건수(INV-NB1·NB3)
         case when c.kind in ('approval_request', 'approval_reminder') then coalesce(wt.n, 0) end,
         -- 재알림만 — 가장 빨리 자동 반려될 건까지 남은 시간을 하루 단위로 올림, 최소 1(INV-NB2)
         case when c.kind = 'approval_reminder' then
           greatest(1, ceil(extract(epoch from (wt.first_reject_at - now())) / 86400.0))::integer end,
         -- 하루 묶음만 — 보내는 순간의 승인 대기 건수(INV-NB5 ②, 2026-12-11 — 그 전에는 소식 건수)
         case when c.kind = 'status_digest' then coalesce(wt.n, 0) end,
         -- 받는 사람이 크리에이터인가
         exists (select 1 from public.creators x where x.profile_id = c.account_id),
         -- 승인 요청·재알림만 — 보낸 서로 다른 팬의 수(「외 N명」, 2026-11-04)
         case when c.kind in ('approval_request', 'approval_reminder') then snd.fans end,
         -- 추가 결제 요청만(INV-N18, 2026-12-09) — 추가 금액과 결제 기한. 첫 줄(상자마다)은 그 상자의 차액, 재알림(주문마다)은 아직 내지 않은 차액의 합과 가장 이른 기한
         -- 선물함 결제 요청만(INV-N27, 2026-12-14) — 저장된 명세서 금액
         case when c.kind = 'revgift_box_invoice' then iv.amount_krw else dd.amount_krw end,
         -- 결제 완료(INV-N23, 2026-12-11)는 상자 보낼 기한 — 결제 완료 + 720시간(그 뒤 아직 안 온 상자는 접수가 끝난다, payment INV-M18)
         -- 선물함 결제 요청(INV-N27)은 결제 기한 — 명세서 발행 + pay_due_hours(revgift-box INV-GB18)
         case when c.kind = 'payment_done' then o.registered_at + interval '720 hours'
              when c.kind = 'revgift_box_invoice' then iv.due_at
              else dd.due_at end,
         -- 출고만(INV-NB6 ③, 2026-12-10) — 이번 발송 묶음의 상자 수와 그 결제의 전체 상자 수. 묶음을 닫는 순간에 센 값이고, 묶음 전의 옛 출고 줄은 비어 있다
         case when c.kind = 'shipped' then sb.box_count end,
         case when c.kind = 'shipped' then sb.total_box_count end
  from claimed c
  left join public.ship_notice_batches sb on sb.id = c.ship_batch_id
  left join public.orders o on o.id = c.order_id
  left join public.office_parcels pp on pp.id = c.parcel_id
  left join public.revgift_shares rs on rs.id = pp.share_id
  left join public.revgift_shares ss on ss.id = c.share_id
  left join public.revgift_sends sd on sd.id = ss.send_id
  left join public.profiles sp on sp.id = sd.sender_id
  left join public.creators cr on cr.profile_id = sd.sender_id
  left join public.creators gc on gc.id = o.creator_id
  left join public.profiles gp on gp.id = gc.profile_id
  left join waiting wt on wt.account_id = c.account_id
  left join request_senders snd on snd.outbox_id = c.id
  left join lateral (
    select case when c.round = 1 then
             (select d.amount_krw from public.payments d where d.box_id = pp.box_id and d.kind = 'difference'
              order by (d.expired_at is null) desc, d.created_at desc limit 1)
           else
             (select sum(d.amount_krw)::integer from public.payments d
              where d.order_id = c.order_id and d.kind = 'difference' and d.status in ('pending', 'failed') and d.expired_at is null)
           end as amount_krw,
           case when c.round = 1 then public.difference_due_at(pp.box_id)
           else
             (select min(public.difference_due_at(d.box_id)) from public.payments d
              where d.order_id = c.order_id and d.kind = 'difference' and d.status in ('pending', 'failed') and d.expired_at is null)
           end as due_at
    where c.kind = 'difference_due'
  ) dd on true
  left join lateral (
    select i.amount_krw, b.invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'pay_due_hours')::integer) as due_at
    from public.revgift_box_invoices i join public.revgift_boxes b on b.id = i.box_id
    where c.kind = 'revgift_box_invoice' and i.id = c.revgift_invoice_id
  ) iv on true
  join public.profiles pr on pr.id = c.account_id
  order by c.id;
end $function$;
revoke all on function public.notification_claim(integer) from public, anon, authenticated;
grant execute on function public.notification_claim(integer) to service_role;

-- ── 5. 넣는 자리 — 20261109000003 과 같고, 결제 요청으로 바꾼 직후 주인에게 줄을 넣는다 ──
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
  if v.status is distinct from 'arrived'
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
revoke all on function public.revgift_box_try_invoice(uuid) from public, anon, authenticated, service_role;

revoke all on function public.notification_item_catalog() from public, anon, authenticated;
revoke all on function public.notification_kind_policy(text) from public, anon, authenticated;
revoke all on function public.notification_settings_of(uuid) from public, anon, authenticated, service_role;

commit;
