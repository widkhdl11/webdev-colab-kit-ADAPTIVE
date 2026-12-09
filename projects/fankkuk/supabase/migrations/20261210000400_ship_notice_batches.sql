-- 알림 채널 정리 2차 (2026-12-10) — 출고 알림 발송 묶음. 결정: DECISIONS 2026-12-09 「알림 채널 정리」의 「출고 알림은 발송 묶음 단위」·「역조공 출고 알림」.
-- 스펙: docs/specs/notification-batching.md INV-NB6(①~⑦)·INV-NB5 · notifications.md INV-N3·N4. 시험: tests/integration/ship-notice-batches-db.integration.test.ts.
--
-- 바뀌는 것
--   1) 결제 하나(팬 선물은 주문, 역조공은 보내기 한 건)마다 발송 묶음 표(ship_notice_batches)와 묶음에 든 상자 표(ship_notice_batch_parcels).
--      결제마다 열린 묶음은 하나(부분 유일 색인), 상자는 한 묶음에만(상자가 기본 키), 차례는 결제마다 1·2·…(유일).
--   2) 송장 출력 마무리 둘(invoice_finish_print · revgift_finish_print)이 첫 출력 때 상자를 그 결제의 열린 묶음에 넣는다 — 없으면 새로 연다.
--      다시 출력(이미 출력·출고된 상자)은 지금처럼 단계만 보고 돌아가므로 묶음에 다시 넣지 않는다(INV-NB6 ①, S6c).
--   3) 자동 처리(office_run_scheduled, 5분마다)가 마지막 출력 + 2시간이 지난 열린 묶음을 닫는다. 닫는 순간 이번 묶음 상자 수·결제 전체 상자 수를 세고,
--      「바로 받기」를 읽어 출고 줄(통로별) 또는 하루 묶음 소식 한 건을 만든다(INV-NB6 ②③④).
--   4) 발송 줄·하루 묶음 소식에 묶음 칸(ship_batch_id) — 줄의 이름(INV-N4)에 들어간다. 출고 줄은 날짜가 아니라 묶음(결제 + 차례)으로 하나다.
--   5) 주문 상태가 송장 출력이 될 때 주문당 한 번 만들던 출고 줄은 없어진다 — 공통 함수(notification_enqueue)가 출고를 받지 않는다.
--   6) 꺼내기(notification_claim)가 출고 줄의 두 수(box_count · total_box_count)를 내준다(INV-N1 — DB 가 정한 값).
--
-- 동시성(INV-NB6 ⑥): 출력은 결제 행(주문·보내기)을 잠근 뒤 열린 묶음 행을 잠그고, 닫기는 묶음 행만 잠근다(건너뛰기 잠금).
--   출력이 이기면 묶음은 그 출력으로 이어지거나(2시간 안) 그 자리에서 닫히고 새 묶음이 열린다(2시간 지남). 닫기가 이기면 출력은 닫힌 묶음을 못 찾고 새 묶음을 연다.
--   열린 묶음이 둘이 될 수 없는 것은 부분 유일 색인이 막는다.
--
-- 전체 상자 수: 결제의 상자 전부 — 팬 선물은 그 주문의 상자, 역조공은 그 보내기의 몫(몫 하나가 상자 하나). 도착하지 않은 상자·반송 상자도 센다
--   (스펙 「그 결제의 전체 상자 수」를 그대로 — 보낸 사람이 결제한 상자 수다).
--
-- 한쪽만 적용된 상태: 앱이 먼저 배포되고 이 파일이 늦으면 출고 줄은 옛 규칙(주문당 한 번, 개수 없음)으로 생기고 앱은 개수 없는 옛 문장으로 보낸다.
-- 이 파일이 먼저 적용되고 앱이 늦으면 옛 앱이 새 칸(box_count·total_box_count)을 모른 채 개수 없는 옛 문장으로 보낸다. 역조공 출고 줄(주문번호 없음)은 옛 앱이 본문을 못 만들어 건너뛴다.
-- pii 는 건드리지 않는다.

-- ── 1. 표 ─────────────────────────────────────────────────────────

create table public.ship_notice_batches (
  id uuid primary key default gen_random_uuid(),
  -- 결제 하나 — 팬 선물은 주문, 역조공은 보내기 한 건(몫 전체)
  order_id uuid references public.orders (id) on delete cascade,
  send_id uuid references public.revgift_sends (id) on delete cascade,
  -- 그 결제의 몇 번째 묶음인가(1·2·…) — 출고 줄의 이름에 들어간다(INV-N4)
  seq integer not null check (seq >= 1),
  opened_at timestamptz not null,
  -- 마지막 송장 출력 시각 — 여기서 2시간 동안 출력이 더 없으면 닫는다(INV-NB6 ②)
  last_printed_at timestamptz not null,
  closed_at timestamptz,
  -- 닫는 순간에 센다(INV-NB6 ③) — 이번 묶음 상자 수와 그 결제의 전체 상자 수
  box_count integer check (box_count >= 1),
  total_box_count integer check (total_box_count >= 1),
  check (num_nonnulls(order_id, send_id) = 1),
  check (last_printed_at >= opened_at),
  check ((closed_at is null) = (box_count is null) and (closed_at is null) = (total_box_count is null))
);
create unique index ship_notice_batches_seq on public.ship_notice_batches (order_id, send_id, seq) nulls not distinct;
-- 결제마다 열린 묶음은 많아야 하나(INV-NB6 ⑥)
create unique index ship_notice_batches_one_open on public.ship_notice_batches (order_id, send_id) nulls not distinct where closed_at is null;
create index ship_notice_batches_open_due on public.ship_notice_batches (last_printed_at) where closed_at is null;

create table public.ship_notice_batch_parcels (
  -- 상자는 한 묶음에만(INV-NB6 ①)
  parcel_id uuid primary key references public.office_parcels (id) on delete cascade,
  batch_id uuid not null references public.ship_notice_batches (id) on delete cascade,
  added_at timestamptz not null default now()
);
create index ship_notice_batch_parcels_batch on public.ship_notice_batch_parcels (batch_id);

alter table public.ship_notice_batches enable row level security;
alter table public.ship_notice_batch_parcels enable row level security;
revoke all on public.ship_notice_batches, public.ship_notice_batch_parcels from public, anon, authenticated;
revoke insert, update, delete, truncate on public.ship_notice_batches, public.ship_notice_batch_parcels from service_role;

-- ── 2. 발송 줄·하루 묶음 소식의 묶음 칸 ─────────────────────────────

alter table public.notification_outbox add column if not exists ship_batch_id uuid references public.ship_notice_batches (id) on delete cascade;
alter table public.notification_outbox drop constraint if exists notification_outbox_ship_batch_kind;
alter table public.notification_outbox add constraint notification_outbox_ship_batch_kind check (ship_batch_id is null or kind = 'shipped');

-- 주문이 없는 종류: 역조공 출고(묶음이 보내기를 가리킨다)가 더해진다
alter table public.notification_outbox drop constraint if exists notification_outbox_order_kind;
alter table public.notification_outbox add constraint notification_outbox_order_kind check (
  order_id is not null
  or kind = any (array['box_arrived', 'revgift_offer', 'box_no_code', 'return_address', 'return_address_reminder', 'status_digest', 'inquiry_reply', 'channel_verify'])
  or (kind = 'shipped' and ship_batch_id is not null)
);

-- 줄의 이름(INV-N4): 출고는 묶음(결제 + 차례)이 더해진다 — 날짜가 아니다
drop index if exists public.notification_outbox_once;
create unique index notification_outbox_once on public.notification_outbox
  (kind, order_id, approval_request_id, parcel_id, unmatched_id, share_id, inquiry_id, due_date, ship_batch_id, round, account_id, channel, digest_date) nulls not distinct;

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
    if (new.kind, new.order_id, new.approval_request_id, new.parcel_id, new.unmatched_id, new.share_id, new.inquiry_id, new.due_date, new.ship_batch_id, new.round, new.account_id, new.channel, new.event_at, new.created_at, new.digest_date, new.item_count)
       is distinct from (old.kind, old.order_id, old.approval_request_id, old.parcel_id, old.unmatched_id, old.share_id, old.inquiry_id, old.due_date, old.ship_batch_id, old.round, old.account_id, old.channel, old.event_at, old.created_at, old.digest_date, old.item_count) then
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

alter table public.notification_digest_items add column if not exists ship_batch_id uuid references public.ship_notice_batches (id) on delete cascade;
alter table public.notification_digest_items drop constraint if exists notification_digest_items_ship_batch_kind;
alter table public.notification_digest_items add constraint notification_digest_items_ship_batch_kind check (ship_batch_id is null or kind = 'shipped');
alter table public.notification_digest_items drop constraint if exists notification_digest_items_check1;
alter table public.notification_digest_items add constraint notification_digest_items_check1 check (order_id is not null or parcel_id is not null or ship_batch_id is not null);
drop index if exists public.notification_digest_items_once;
create unique index notification_digest_items_once
  on public.notification_digest_items (kind, order_id, parcel_id, ship_batch_id, account_id) nulls not distinct;

-- ── 3. 옛 출고 줄 길 닫기 ───────────────────────────────────────────

-- 20261210000100 과 같고, 출고(shipped)를 끈 종류 목록에 더했다 — 주문 상태 맞추기(office_sync_order)가 송장 출력 단계에서 부르는 출고는 아무것도 하지 않는다.
-- 출고 줄은 발송 묶음을 닫을 때만 생긴다(INV-NB6)
CREATE OR REPLACE FUNCTION public.notification_enqueue(p_kind text, p_order_id uuid, p_request_id uuid, p_round smallint, p_account_id uuid, p_event_at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer;
  v_opened uuid;
begin
  if p_account_id is null then
    return 0;
  end if;
  -- 2026-12-09 알림 채널 정리(notifications INV-N3·N14): 입고·검수 끝·상자 도착·받았다고 확인은 알림을 끈다 — 부르는 곳이 남아 있어도 줄을 만들지 않는다.
  -- 종류 값은 그 전에 생긴 줄 때문에 표의 제약에 남겨 둔다
  -- 2026-12-10 2차: 출고는 발송 묶음을 닫는 처리(ship_batch_close)만 만든다(notification-batching INV-NB6) — 주문 상태로 만들던 길은 여기서 끝난다
  if p_kind in ('arrived', 'inspected', 'box_arrived', 'gift_received', 'shipped') then
    return 0;
  end if;
  if p_kind = 'approval_request' then
    -- 첫 결제 말고는 승인 요청 줄을 만들지 않는다 — 옛 첫 입고(2차)·72시간(3차) 호출은 아무것도 하지 않는다(INV-NB2: 첫 입고 재알림 없어짐)
    if p_round <> 1 then
      return 0;
    end if;
    -- 창 열기: 창이 없거나 끝났으면 지금부터 10분 창을 연다. 열린 창이 있으면 갱신되지 않아 아무것도 돌아오지 않는다.
    -- 결제 둘이 동시에 끝나도 계정 줄은 하나라(기본 키) 진 쪽은 이긴 쪽이 끝난 뒤 열린 창을 보고 쌓기로 간다(INV-NB1, S1c)
    insert into public.approval_notice_windows as w (account_id, opened_at, ends_at, queued_request_id)
    -- 시각은 처리가 시작된 때(now())가 아니라 지금(clock_timestamp()) — 결제 처리가 창 끝을 걸쳐 돌아도 새 창의 첫 건이 바로 간다(2026-10-30 코드 리뷰 낮음)
    values (p_account_id, clock_timestamp(), clock_timestamp() + interval '10 minutes', null)
    on conflict (account_id) do update
      set opened_at = excluded.opened_at, ends_at = excluded.ends_at, queued_request_id = null
      where w.ends_at <= clock_timestamp()
    returning w.account_id into v_opened;
    if v_opened is null then
      -- 열린 창 안 — 줄 없이 쌓는다. 창 끝에 한 통이 더 간다(INV-NB1 ②③)
      update public.approval_notice_windows set queued_request_id = p_request_id where account_id = p_account_id;
      return 0;
    end if;
  elsif p_kind in ('in_transit', 'delivered', 'gift_reply') then
    return public.notification_enqueue_status(p_kind, p_order_id, null, p_account_id, p_event_at);
  end if;
  insert into public.notification_outbox (kind, order_id, approval_request_id, round, account_id, channel, event_at)
  select p_kind, p_order_id, p_request_id, p_round, p_account_id, ch.channel, p_event_at
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email'
     or exists (select 1 from public.notification_kakao_templates t where t.kind = p_kind)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $function$;

-- 20261210000100 과 같고, 출고를 받지 않는다 — 출고는 묶음 칸이 있는 줄·소식만 있다(ship_batch_close)
CREATE OR REPLACE FUNCTION public.notification_enqueue_status(p_kind text, p_order_id uuid, p_parcel_id uuid, p_account_id uuid, p_event_at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_instant boolean;
  v_count integer;
begin
  if p_account_id is null then
    return 0;
  end if;
  -- 상자 도착은 2026-12-09 알림을 껐다(notifications INV-N14) — 사건 줄도 하루 묶음 소식도 만들지 않는다(notification-batching INV-NB5).
  -- 출고는 발송 묶음을 닫을 때만 생긴다(INV-NB6, 2026-12-10)
  if p_kind in ('box_arrived', 'shipped') then
    return 0;
  end if;
  if p_kind not in ('in_transit', 'delivered', 'gift_reply') then
    raise exception '하루 묶음 대상이 아닌 종류: %', p_kind using errcode = '22023';
  end if;
  select p.instant into v_instant from public.notification_preferences p where p.account_id = p_account_id;
  if coalesce(v_instant, false) then
    if exists (
      select 1 from public.notification_digest_items d
      where d.kind = p_kind and d.order_id is not distinct from p_order_id and d.parcel_id is not distinct from p_parcel_id and d.account_id = p_account_id
    ) then
      return 0;
    end if;
    insert into public.notification_outbox (kind, order_id, parcel_id, round, account_id, channel, event_at)
    select p_kind, p_order_id, p_parcel_id, 1, p_account_id, ch.channel, p_event_at
    from (values ('email'), ('kakao')) as ch (channel)
    where ch.channel = 'email'
       or exists (select 1 from public.notification_kakao_templates t where t.kind = p_kind)
    on conflict do nothing;
  else
    if exists (
      select 1 from public.notification_outbox n
      where n.kind = p_kind and n.order_id is not distinct from p_order_id and n.parcel_id is not distinct from p_parcel_id and n.account_id = p_account_id
    ) then
      return 0;
    end if;
    insert into public.notification_digest_items (account_id, kind, order_id, parcel_id, event_at)
    values (p_account_id, p_kind, p_order_id, p_parcel_id, p_event_at)
    on conflict do nothing;
  end if;
  get diagnostics v_count = row_count;
  return v_count;
end $function$;

-- ── 4. 묶음 닫기 ────────────────────────────────────────────────────

-- 묶음 하나를 닫는다 — 부르는 쪽이 그 묶음 행을 잠갔다. 이미 닫혔으면 아무것도 하지 않는다.
-- 닫는 순간 두 수를 세고, 받는 사람(결제한 사람 — 팬 선물은 보낸 팬, 역조공은 보낸 크리에이터, INV-N3)의 「바로 받기」를 그때 읽는다(INV-NB6 ③④).
-- 켜져 있으면 출고 줄(이메일 + 템플릿이 있으면 카카오), 꺼져 있으면 하루 묶음 소식 한 건. 돌려주는 값: 닫았으면 1, 아니면 0
create or replace function public.ship_batch_close(p_batch_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.ship_notice_batches;
  v_boxes integer;
  v_total integer;
  v_account uuid;
  v_instant boolean;
begin
  select count(*)::integer into v_boxes from public.ship_notice_batch_parcels x where x.batch_id = p_batch_id;
  select * into b from public.ship_notice_batches where id = p_batch_id;
  if b.id is null or b.closed_at is not null then
    return 0;
  end if;
  if b.order_id is not null then
    select count(*)::integer into v_total from public.boxes x where x.order_id = b.order_id;
    select o.fan_id into v_account from public.orders o where o.id = b.order_id;
  else
    select count(*)::integer into v_total from public.revgift_shares s where s.send_id = b.send_id;
    select d.sender_id into v_account from public.revgift_sends d where d.id = b.send_id;
  end if;
  update public.ship_notice_batches
  set closed_at = now(), box_count = greatest(v_boxes, 1), total_box_count = greatest(v_total, v_boxes, 1)
  where id = p_batch_id and closed_at is null;
  if not found then
    return 0;
  end if;
  -- 상자 없는 묶음은 생기지 않는다(상자를 넣는 처리 안에서만 열린다) — 그래도 비었으면 알리지 않는다
  if v_account is null or v_boxes = 0 then
    return 1;
  end if;
  select p.instant into v_instant from public.notification_preferences p where p.account_id = v_account;
  if coalesce(v_instant, false) then
    insert into public.notification_outbox (kind, order_id, ship_batch_id, round, account_id, channel, event_at)
    select 'shipped', b.order_id, b.id, 1, v_account, ch.channel, now()
    from (values ('email'), ('kakao')) as ch (channel)
    where ch.channel = 'email'
       or exists (select 1 from public.notification_kakao_templates t where t.kind = 'shipped')
    on conflict do nothing;
  else
    insert into public.notification_digest_items (account_id, kind, order_id, ship_batch_id, event_at)
    values (v_account, 'shipped', b.order_id, b.id, now())
    on conflict do nothing;
  end if;
  return 1;
end $$;

revoke all on function public.ship_batch_close(uuid) from public, anon, authenticated, service_role;

-- 자동 처리: 마지막 출력 + 2시간이 지난 열린 묶음을 닫는다. 다른 처리(출력·다른 자동 처리)가 잡은 묶음은 건너뛴다 —
-- 잠금이 풀린 뒤 그 묶음은 닫혔거나(다른 자동 처리) 이어졌거나(출력) 출력이 닫고 새로 열었다(INV-NB6 ⑥). 두 번 돌려도 줄은 하나다
create or replace function public.notification_close_ship_batches()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select b.id from public.ship_notice_batches b
    where b.closed_at is null and b.last_printed_at <= now() - interval '2 hours'
    order by b.last_printed_at
    for update skip locked
  loop
    v_count := v_count + public.ship_batch_close(r.id);
  end loop;
  return v_count;
end $$;

revoke all on function public.notification_close_ship_batches() from public, anon, authenticated;
grant execute on function public.notification_close_ship_batches() to service_role;

-- ── 5. 묶음에 상자 넣기 ─────────────────────────────────────────────

-- 송장 출력 마무리가 첫 출력 때 부른다(INV-NB6 ①). 결제 행을 잠가 같은 결제의 출력끼리는 차례로 돈다.
-- 이미 어느 묶음에 든 상자면 아무것도 하지 않는다. 열린 묶음이 2시간 안이면 거기에 넣고 마지막 출력 시각을 옮긴다.
-- 열린 묶음이 2시간을 넘겼으면(자동 처리가 아직 돌지 않음) 그 묶음을 여기서 닫고 새 묶음을 연다 — 그 묶음은 2시간 동안 출력이 없었다(②).
-- 자동 처리가 먼저 묶음 행을 잡았으면 잠금을 기다렸다가 닫힌 것을 보고 새 묶음을 연다(⑥)
create or replace function public.ship_batch_add_parcel(p_parcel_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid;
  v_send uuid;
  b public.ship_notice_batches;
  v_id uuid;
begin
  select bx.order_id, s.send_id into v_order, v_send
  from public.office_parcels x
  left join public.boxes bx on bx.id = x.box_id
  left join public.revgift_shares s on s.id = x.share_id
  where x.id = p_parcel_id;
  if v_order is null and v_send is null then
    raise exception '결제를 찾을 수 없는 상자' using errcode = '22023';
  end if;
  if v_order is not null then
    perform 1 from public.orders o where o.id = v_order for update;
  else
    perform 1 from public.revgift_sends d where d.id = v_send for update;
  end if;
  if exists (select 1 from public.ship_notice_batch_parcels x where x.parcel_id = p_parcel_id) then
    return null;
  end if;
  select * into b from public.ship_notice_batches n
  where n.order_id is not distinct from v_order and n.send_id is not distinct from v_send and n.closed_at is null
  for update;
  if b.id is not null then
    if b.last_printed_at > now() - interval '2 hours' then
      insert into public.ship_notice_batch_parcels (parcel_id, batch_id) values (p_parcel_id, b.id);
      update public.ship_notice_batches set last_printed_at = greatest(last_printed_at, now()) where id = b.id;
      return b.id;
    end if;
    perform public.ship_batch_close(b.id);
  end if;
  insert into public.ship_notice_batches (order_id, send_id, seq, opened_at, last_printed_at)
  values (v_order, v_send,
          coalesce((select max(n.seq) from public.ship_notice_batches n
                    where n.order_id is not distinct from v_order and n.send_id is not distinct from v_send), 0) + 1,
          now(), now())
  returning id into v_id;
  insert into public.ship_notice_batch_parcels (parcel_id, batch_id) values (p_parcel_id, v_id);
  return v_id;
end $$;

revoke all on function public.ship_batch_add_parcel(uuid) from public, anon, authenticated, service_role;

-- ── 6. 송장 출력 마무리 — 20261108000002 와 같고, 첫 출력 끝에 묶음 넣기 한 줄 ───────

create or replace function public.invoice_finish_print(p_qr text, p_waybill text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.office_parcels;
begin
  v := public.office_lock_qr(p_qr);
  if v.box_id is null then
    raise exception '팬 선물 상자가 아니다' using errcode = '22023';
  end if;
  perform 1 from public.orders o join public.boxes b on b.order_id = o.id where b.id = v.box_id for update of o;
  -- 재출력: 송장 출력 단계 또는 출고 확정(INV-P5) — 처음 번호 그대로(수동 입력에서 아직 안 넣었으면 null), 단계는 그대로. 발송 묶음에도 다시 넣지 않는다(INV-NB6 ①)
  if v.state in ('label_printed', 'shipped') then
    return jsonb_build_object('waybill', v.outbound_waybill_no, 'first', false);
  end if;
  if v.state <> 'inspected' then
    raise exception '지금 단계에서 할 수 없다' using errcode = '55000';
  end if;
  -- 번호를 주면 꼴을 본다. 없으면 수동 입력 — 대표가 나중에 넣는다(INV-P21 ③)
  if p_waybill is not null then
    perform public.office_check_waybill(p_waybill);
  end if;
  if not public.office_parcel_shippable(v) then
    raise exception '출고 조건을 지키지 않는다' using errcode = 'P0041';
  end if;
  update public.office_parcels set state = 'label_printed', printed_at = now(), outbound_waybill_no = p_waybill where id = v.id;
  perform public.office_sync(v.id);
  -- 출고 알림 발송 묶음(notification-batching INV-NB6 ①)
  perform public.ship_batch_add_parcel(v.id);
  return jsonb_build_object('waybill', p_waybill, 'first', true);
end $$;

revoke all on function public.invoice_finish_print(text, text) from public, anon, authenticated, service_role;
grant execute on function public.invoice_finish_print(text, text) to address_decryptor;

create or replace function public.revgift_finish_print(p_qr text, p_waybill text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.office_parcels;
begin
  v := public.office_lock_qr(p_qr);
  if v.share_id is null then
    raise exception '역조공 상자가 아니다' using errcode = '22023';
  end if;
  perform 1 from public.revgift_shares s where s.id = v.share_id for update;
  -- 재출력 — 송장 출력함, 그리고 출고 확정 뒤(카드 d120). 처음 번호 그대로(수동 입력에서 아직 안 넣었으면 null). 발송 묶음에도 다시 넣지 않는다(INV-NB6 ①)
  if v.state in ('label_printed', 'shipped') then
    return jsonb_build_object('waybill', v.outbound_waybill_no, 'first', false);
  end if;
  if v.state <> 'inspected' then
    raise exception '지금 단계에서 할 수 없다' using errcode = '55000';
  end if;
  if p_waybill is not null then
    perform public.office_check_waybill(p_waybill);
  end if;
  if not public.office_parcel_shippable(v) then
    raise exception '출고 조건을 지키지 않는다' using errcode = 'P0041';
  end if;
  update public.office_parcels set state = 'label_printed', printed_at = now(), outbound_waybill_no = p_waybill where id = v.id;
  perform public.office_sync(v.id);
  -- 출고 알림 발송 묶음 — 결제 하나는 보내기 한 건(몫 전체), 받는 사람은 보낸 크리에이터(INV-NB6 ① · notifications INV-N3)
  perform public.ship_batch_add_parcel(v.id);
  return jsonb_build_object('waybill', p_waybill, 'first', true);
end $$;

revoke all on function public.revgift_finish_print(text, text) from public, anon, authenticated, service_role;
grant execute on function public.revgift_finish_print(text, text) to address_decryptor;

-- ── 7. 자동 처리(5분마다) — 20261030000001 과 같고, 발송 묶음 닫기를 더했다 ─────────

create or replace function public.office_run_scheduled()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_dropped jsonb;
begin
  -- 이 처리 안에서만(트랜잭션 범위) 요청 정보를 앱 서버 키로 둔다 — 자동 처리 함수의 운영자 판정을 그대로 통과시키려고.
  -- 이 함수는 실행 권한을 아무에게도 주지 않아, 예약 작업 실행자(postgres) 말고는 부를 수 없다.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_result := public.office_run_expiry(null);
  -- 출고·반송 확정 + 72시간 주소 사본 지우기(INV-W11 · R9 · P18). 함수는 개인정보 구역을 지우므로 사람이 적용하는 manual/0024 가 만든다 — 없으면 건너뛴다
  if to_regprocedure('public.office_drop_address_copies()') is not null then
    execute 'select public.office_drop_address_copies()' into v_dropped;
    v_result := v_result || jsonb_build_object('address_copies', v_dropped);
  end if;
  v_result := v_result || jsonb_build_object('approval_windows', public.notification_close_windows());
  -- 출고 알림 발송 묶음 — 마지막 출력 + 2시간이 지난 묶음을 닫는다(notification-batching INV-NB6 ②)
  v_result := v_result || jsonb_build_object('ship_batches', public.notification_close_ship_batches());
  return v_result;
end $$;

-- ── 8. 꺼내기 — 20261210000100 과 같고, 출고 줄의 두 수(box_count · total_box_count)를 더했다 ───────
-- 돌려주는 칸이 바뀌어 지우고 다시 만든다 — 실행 권한은 앱 서버 키만 그대로.
-- 역조공 출고 줄은 주문이 없어 주문번호가 비어 있다(묶음이 보내기를 가리킨다) — 앱은 그것으로 크리에이터용 본문을 고른다.

drop function if exists public.notification_claim(integer);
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
             -- 승인 요청(창 첫 통·끝 통): 보내는 순간 그 크리에이터의 대기가 0건이면 보내지 않는다(INV-NB1)
             when n.kind = 'approval_request' and not exists (
               select 1 from public.approval_requests r join public.orders o on o.id = r.order_id join public.creators cr on cr.id = o.creator_id
               where cr.profile_id = n.account_id and public.approval_request_open(r.id)) then 'no_waiting_requests'
             -- 승인 재알림: 그 요청이 대기가 아니면 보내지 않는다. 그 크리에이터의 창이 열려 있어도(10분 안에 승인 요청 알림이 갔다) 보내지 않는다(INV-NB2)
             when n.kind = 'approval_reminder' and not public.approval_request_open(n.approval_request_id) then 'request_not_waiting'
             when n.kind = 'approval_reminder' and exists (
               select 1 from public.approval_notice_windows w where w.account_id = n.account_id and w.ends_at > now()) then 'approval_window_open'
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
             -- 채널 인증 안내(INV-N26): 보내는 순간 인증을 요청했거나(대기) 인증됐거나 반려됐거나, 크리에이터가 아니게 됐으면 보내지 않는다
             when n.kind = 'channel_verify' and not exists (
               select 1 from public.creators k
               where k.profile_id = n.account_id and k.withdrawn_at is null and not k.identity_verified
                 and not exists (select 1 from public.creator_verification_applications a
                                 where a.account_id = n.account_id and a.status in ('issued', 'posted', 'approved', 'rejected'))) then 'channel_verify_not_needed'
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
    -- 받는 크리에이터의 대기 승인 요청 — 건수와 가장 이른 자동 반려 시각(결제 완료 + 168시간)을 보내는 순간에 센다(INV-NB1·NB2)
    select cr.profile_id as account_id, count(*)::integer as n, min(o.registered_at) + interval '168 hours' as first_reject_at
    from public.approval_requests r join public.orders o on o.id = r.order_id join public.creators cr on cr.id = o.creator_id
    where public.approval_request_open(r.id) and cr.profile_id in (select c.account_id from claimed c where c.kind in ('approval_request', 'approval_reminder'))
    group by cr.profile_id
  ), request_members as (
    -- 승인 요청 통에 새로 묶인 요청(위 머리말) — 이 줄의 요청 + 바로 앞 통의 요청과 이 줄의 요청 사이에 온 같은 크리에이터의 요청
    select c.id as outbox_id, r.created_at as came_at, r.id as request_id, o.fan_id
    from claimed c
    join public.approval_requests cur on cur.id = c.approval_request_id
    left join lateral (
      select pr.created_at, pr.id
      from public.notification_outbox m join public.approval_requests pr on pr.id = m.approval_request_id
      where m.kind = 'approval_request' and m.account_id = c.account_id and m.approval_request_id <> c.approval_request_id
        and (m.created_at, m.id) < (c.created_at, c.id)
      order by m.created_at desc, m.id desc
      limit 1
    ) prev on true
    -- 앞 통이 없으면(그 크리에이터의 첫 승인 요청 통) 이 줄의 요청 하나 — 알림 줄이 생기기 전의 옛 요청을 끌어오지 않는다
    join public.approval_requests r on r.id = cur.id or (
      prev.id is not null
      and (r.created_at, r.id) < (cur.created_at, cur.id)
      and (r.created_at, r.id) > (prev.created_at, prev.id))
    join public.orders o on o.id = r.order_id
    join public.creators k on k.id = o.creator_id and k.profile_id = c.account_id
    where c.kind = 'approval_request'
    union all
    -- 승인 재알림 — 보내는 순간 대기 중인 요청 전부, 자동 반려가 가장 이른(결제 완료가 가장 이른) 순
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
         -- 하루 묶음만 — 소식 건수(INV-NB5)
         case when c.kind = 'status_digest' then c.item_count end,
         -- 받는 사람이 크리에이터인가 — 하루 묶음 링크(팬 /gifts · 크리에이터 /creator/actions)
         exists (select 1 from public.creators x where x.profile_id = c.account_id),
         -- 승인 요청·재알림만 — 보낸 서로 다른 팬의 수(「외 N명」, 2026-11-04)
         case when c.kind in ('approval_request', 'approval_reminder') then snd.fans end,
         -- 추가 결제 요청만(INV-N18, 2026-12-09) — 추가 금액과 결제 기한. 첫 줄(상자마다)은 그 상자의 차액, 재알림(주문마다)은 아직 내지 않은 차액의 합과 가장 이른 기한
         dd.amount_krw,
         dd.due_at,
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
  join public.profiles pr on pr.id = c.account_id
  order by c.id;
end $function$;
revoke all on function public.notification_claim(integer) from public, anon, authenticated;
grant execute on function public.notification_claim(integer) to service_role;
