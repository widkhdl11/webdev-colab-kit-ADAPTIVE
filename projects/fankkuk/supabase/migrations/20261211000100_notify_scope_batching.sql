-- 알림 범위 정리 (2026-12-11) — 승인 요청 10분 창 없앰 · 팬 「바로 받기」 없앰 · 출고 언제나 바로 · 크리에이터 「한 번에 받기」.
-- 스펙: docs/specs/notification-batching.md INV-NB1·NB2·NB3·NB5·NB6 ④ (2026-12-11 이력 줄) · notifications.md INV-N1·N4·N8·N9.
-- 시험: tests/integration/notification-batching-db.integration.test.ts · ship-notice-batches-db · notifications-db · notifications-dispatch.
--
-- 바뀌는 것
--   1) 「한 번에 받기」 칸(notification_preferences.approval_batch, 기본 꺼짐). 크리에이터만 뜻이 있다. 화면 칸은 「승인 대기 N건」 템플릿 검수 뒤에 낸다(INV-NB5 ④) —
--      그 전에는 바꾸는 함수가 없어 모든 크리에이터가 꺼짐으로 동작한다. 옛 「바로 받기」(instant)는 지우지 않고 더 읽지 않는다(INV-NB5 ⑤).
--   2) 승인 요청(notification_enqueue 'approval_request'): 10분 창을 거치지 않는다. 결제(주문)마다 줄 하나를 바로(INV-NB1 ①).
--      「한 번에 받기」가 켜져 있으면 줄 대신 하루 묶음 대기 하나(②). 칸은 이 처리 순간에 읽고, 같은 주문이 이미 한쪽에 들어갔으면 다른 쪽에 넣지 않는다(③ · S1d).
--   3) 상태 알림(in_transit·delivered·gift_reply — notification_enqueue_status)과 출고 묶음 닫기(ship_batch_close)는 「바로 받기」를 읽지 않고 언제나 줄을 넣는다(INV-NB5 · NB6 ④).
--   4) 하루 묶음(notification_enqueue_digest)은 승인 요청 대기만 모은다. 줄의 건수는 만드는 순간의 승인 대기 건수, 0건이면 만들지 않는다.
--      꺼낼 때(notification_claim) 건수를 다시 세고 0건이면 건너뜀(INV-NB5 ②).
--   5) 재알림(notification_enqueue_due · notification_claim)에서 「창이 열려 있으면 건너뜀」을 지운다(INV-NB2). 24시간 한 통은 그대로.
--   6) 꺼내기: 승인 요청은 그 주문의 요청이 대기가 아니면 건너뜀(INV-NB1 ③ — 다른 대기 건이 있어도). 보낸 팬은 그 주문의 팬 한 명(INV-NB3 ①).
--   7) 밤 시간(INV-NB1 ⑤ · S1e, 2026-12-11 카드 d2): 서울 22:00 이상 ~ 08:00 미만에 생긴 승인 요청·재알림 줄은 다음 보낼 시각(next_attempt_at)을
--      그날(자정 전이면 다음 날) 08:00 서울로 둔다 — 그 전에는 꺼내지 않는다. 시각 계산은 notification_approval_send_at 한 곳.
--
-- 그대로 두는 것: 옛 창 표(approval_notice_windows)와 창 끝 처리(notification_close_windows)는 지우지 않는다. 새 창은 더 생기지 않고,
--   적용 순간 창 안에 쌓여 있던 요청(크리에이터마다 많아야 하나)은 자동 처리(office_run_scheduled)가 지금처럼 끝 통으로 한 번 내보낸다 —
--   그 요청은 아직 자기 알림이 없었으니 새 규칙(결제마다 한 통)에도 맞다. 그 뒤로는 할 일이 없다.
--   옛 「바로 받기」 본인 함수 둘(set_notification_instant · my_notification_instant)도 화면이 아직 부르므로 남긴다(화면은 req-fankkuk-20261211-1 이 고친다).
--
-- 남은 하루 묶음 소식: 적용 순간 묶이지 않은 상태 알림 소식(옛 규칙으로 「바로 받기」 꺼짐 계정에 쌓인 것)은 새 하루 묶음이 모으지 않는다.
--   24시간 안에 생긴 것은 아래 7절에서 사건 알림 줄로 옮겨 바로 보낸다(스펙: 상태 알림은 바로). 조건이 붙은 문장이라 다시 돌려도 새로 옮길 것이 없다.
--
-- 한쪽만 적용된 상태: 이 파일만 있고 앱이 옛것이면 하루 묶음 메일이 「선물 소식 N건」 옛 문장으로 승인 대기 건수를 보낸다(켤 수 있는 사람이 없어 실제로는 생기지 않는다).
--   앱만 새것이고 이 파일이 없으면 옛 규칙(10분 창·바로 받기)이 그대로 돈다 — 돌려주는 칸은 같아 발송은 멈추지 않는다.
-- pii 는 건드리지 않는다. 표·줄을 지우지 않는다.

-- ── 1. 「한 번에 받기」 칸 ──────────────────────────────────────────

alter table public.notification_preferences add column if not exists approval_batch boolean not null default false;

-- 하루 묶음 대기에 승인 요청이 들어간다(INV-NB5 ②). 옛 상태 알림 종류는 그 전에 생긴 줄 때문에 남긴다
alter table public.notification_digest_items drop constraint if exists notification_digest_items_kind_check;
alter table public.notification_digest_items add constraint notification_digest_items_kind_check
  check (kind = any (array['box_arrived', 'shipped', 'in_transit', 'delivered', 'gift_reply', 'approval_request']));

-- ── 2. 밤 시간 — 승인 알림은 아침 8시에(INV-NB1 ⑤, 2026-12-11 카드 d2) ──────────

-- 그 시각에 생긴 승인 요청·재알림 줄이 처음 보낼 차례가 되는 시각. 서울 시간 22:00 이상이면 다음 날 08:00, 08:00 미만이면 그날 08:00,
-- 그 밖(08:00 이상 22:00 미만)은 그 시각 그대로. 건수·건너뜀은 지금처럼 보내는 순간에 다시 읽는다(INV-NB1 ③)
create or replace function public.notification_approval_send_at(p_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case
    when (p_at at time zone 'Asia/Seoul')::time >= time '22:00'
      then (((p_at at time zone 'Asia/Seoul')::date + 1) + time '08:00') at time zone 'Asia/Seoul'
    when (p_at at time zone 'Asia/Seoul')::time < time '08:00'
      then ((p_at at time zone 'Asia/Seoul')::date + time '08:00') at time zone 'Asia/Seoul'
    else p_at
  end
$$;
revoke all on function public.notification_approval_send_at(timestamptz) from public, anon, authenticated;
grant execute on function public.notification_approval_send_at(timestamptz) to service_role;

-- ── 3. 줄 넣기 공통 함수 — 20261210000400 과 같고, 승인 요청 갈래와 승인 알림의 밤 시간이 바뀐다 ──────────

CREATE OR REPLACE FUNCTION public.notification_enqueue(p_kind text, p_order_id uuid, p_request_id uuid, p_round smallint, p_account_id uuid, p_event_at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer;
  v_batch boolean;
begin
  if p_account_id is null then
    return 0;
  end if;
  -- 2026-12-09 알림 채널 정리(notifications INV-N3·N14): 입고·검수 끝·상자 도착·받았다고 확인은 알림을 끈다 — 부르는 곳이 남아 있어도 줄을 만들지 않는다.
  -- 2026-12-10 2차: 출고는 발송 묶음을 닫는 처리(ship_batch_close)만 만든다(notification-batching INV-NB6)
  if p_kind in ('arrived', 'inspected', 'box_arrived', 'gift_received', 'shipped') then
    return 0;
  end if;
  if p_kind = 'approval_request' then
    -- 첫 결제 말고는 승인 요청 줄을 만들지 않는다 — 옛 첫 입고(2차)·72시간(3차) 호출은 아무것도 하지 않는다(INV-NB2: 첫 입고 재알림 없어짐)
    if p_round <> 1 then
      return 0;
    end if;
    -- 결제마다 한 통(INV-NB1, 2026-12-11 — 10분 창 없앰). 같은 주문이 이미 줄이나 묶음 대기 한쪽에 들어갔으면 아무것도 하지 않는다 —
    -- 결제 확정이 다시 돌 때 그 사이 「한 번에 받기」가 바뀌었어도 처음 정해진 쪽으로 한 번만 간다(INV-NB1 ②④ · INV-NB5 ③)
    if exists (
      select 1 from public.notification_outbox n
      where n.kind = 'approval_request' and n.approval_request_id = p_request_id and n.account_id = p_account_id
    ) or exists (
      select 1 from public.notification_digest_items d
      where d.kind = 'approval_request' and d.order_id = p_order_id and d.account_id = p_account_id
    ) then
      return 0;
    end if;
    -- 「한 번에 받기」는 이 처리 순간에 읽는다(INV-NB1 ②). 켜져 있으면 줄 대신 하루 묶음 대기 하나 — 오후 7시 「승인 대기 N건」(INV-NB5 ②)
    select p.approval_batch into v_batch from public.notification_preferences p where p.account_id = p_account_id;
    if coalesce(v_batch, false) then
      insert into public.notification_digest_items (account_id, kind, order_id, event_at)
      values (p_account_id, 'approval_request', p_order_id, p_event_at)
      on conflict do nothing;
      get diagnostics v_count = row_count;
      return v_count;
    end if;
  elsif p_kind in ('in_transit', 'delivered', 'gift_reply') then
    return public.notification_enqueue_status(p_kind, p_order_id, null, p_account_id, p_event_at);
  end if;
  -- 승인 요청·재알림은 밤(서울 22시~8시)에 생기면 아침 8시에 보낼 차례가 된다(INV-NB1 ⑤). 기준은 줄이 생기는 지금 — 사건 시각이 지금보다 뒤로 들어오면
  -- 그 시각(보낼 시각은 사건보다 앞서지 않는다). 나머지 종류는 지금(기본값과 같다)
  insert into public.notification_outbox (kind, order_id, approval_request_id, round, account_id, channel, event_at, next_attempt_at)
  select p_kind, p_order_id, p_request_id, p_round, p_account_id, ch.channel, p_event_at,
         case when p_kind in ('approval_request', 'approval_reminder') then public.notification_approval_send_at(greatest(p_event_at, clock_timestamp())) else now() end
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email'
     or exists (select 1 from public.notification_kakao_templates t where t.kind = p_kind)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $function$;

-- ── 4. 상태 알림 — 20261210000400 과 같고, 「바로 받기」를 읽지 않는다(INV-NB5, 2026-12-11) ──────────

CREATE OR REPLACE FUNCTION public.notification_enqueue_status(p_kind text, p_order_id uuid, p_parcel_id uuid, p_account_id uuid, p_event_at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer;
begin
  if p_account_id is null then
    return 0;
  end if;
  -- 상자 도착은 2026-12-09 알림을 껐다(notifications INV-N14). 출고는 발송 묶음을 닫을 때만 생긴다(INV-NB6, 2026-12-10)
  if p_kind in ('box_arrived', 'shipped') then
    return 0;
  end if;
  if p_kind not in ('in_transit', 'delivered', 'gift_reply') then
    raise exception '상태 알림이 아닌 종류: %', p_kind using errcode = '22023';
  end if;
  -- 옛 규칙(「바로 받기」 꺼짐)으로 하루 묶음 대기에 이미 들어간 소식이면 다시 넣지 않는다 — 같은 소식이 두 번 가지 않는다
  if exists (
    select 1 from public.notification_digest_items d
    where d.kind = p_kind and d.order_id is not distinct from p_order_id and d.parcel_id is not distinct from p_parcel_id and d.account_id = p_account_id
  ) then
    return 0;
  end if;
  -- 상태 알림은 언제나 바로(INV-NB5, 2026-12-11) — 하루 묶음 대기로 가지 않는다
  insert into public.notification_outbox (kind, order_id, parcel_id, round, account_id, channel, event_at)
  select p_kind, p_order_id, p_parcel_id, 1, p_account_id, ch.channel, p_event_at
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email'
     or exists (select 1 from public.notification_kakao_templates t where t.kind = p_kind)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $function$;

-- ── 5. 출고 묶음 닫기 — 20261210000700 과 같고, 닫히면 언제나 출고 줄(INV-NB6 ④, 2026-12-11) ──────────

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
begin
  select count(*)::integer into v_boxes from public.ship_notice_batch_parcels x where x.batch_id = p_batch_id;
  select * into b from public.ship_notice_batches where id = p_batch_id;
  if b.id is null or b.closed_at is not null then
    return 0;
  end if;
  -- INV-NB6 ③ (2026-12-10): 전체 상자 수는 그 결제에서 출고됐거나 출고될 상자 — 미도착으로 닫힌 상자·받지 않음·기한 지남·취소된 몫·반송·처분 상자는 뺀다
  v_total := public.ship_batch_outgoing_total(b.order_id, b.send_id);
  if b.order_id is not null then
    select o.fan_id into v_account from public.orders o where o.id = b.order_id;
  else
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
  -- 묶음이 닫히는 때가 사건 — 「바로 받기」와 상관없이 바로 출고 줄(INV-NB6 ④ · INV-NB5, 2026-12-11)
  insert into public.notification_outbox (kind, order_id, ship_batch_id, round, account_id, channel, event_at)
  select 'shipped', b.order_id, b.id, 1, v_account, ch.channel, now()
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email'
     -- INV-N7 (2026-12-10): 팬 선물은 출고 템플릿, 역조공은 역조공 칸의 템플릿이 있어야 카카오 줄
     or exists (
       select 1 from public.notification_kakao_templates t
       where t.kind = 'shipped' and (b.order_id is not null or t.revgift_template_code is not null)
     )
  on conflict do nothing;
  return 1;
end $$;

revoke all on function public.ship_batch_close(uuid) from public, anon, authenticated, service_role;

-- ── 6. 기한 알림 줄 — 20261210000600 과 같고, 승인 요청 창을 보지 않는다(INV-NB2, 2026-12-11) ──────────

create or replace function public.notification_enqueue_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_shares integer;
  v_verify integer;
begin
  -- 자동 처리 둘(일꾼·office_run_scheduled)이 동시에 돌면 둘 다 「24시간 안 재알림 없음」을 보고 서로 다른 요청의 줄을 하나씩 만든다 —
  -- 재알림 만들기는 차례대로 한다. 잠금을 잡은 뒤의 문장은 앞 처리가 끝내며 남긴 줄을 본다(문장마다 새로 읽는다)
  perform pg_advisory_xact_lock(hashtext('notification_enqueue_due:approval_reminder'));
  -- 승인 재알림: 결제 완료 + 72시간(1)·144시간(2)이 된 대기 요청, 요청·차례마다 한 번(줄의 이름). 6일째가 이미 지난 요청에 3일째를 뒤늦게 만들지 않는다.
  -- 크리에이터마다 24시간에 한 통: 그 사이 만든 재알림 줄(건너뜀이 됐거나 될 것은 빼고)이 있으면 건너뛰고, 후보가 여럿이면 가장 빨리 반려될(결제가 가장 이른) 요청 하나만.
  -- 「보낼 수 있게 된 시각」은 재알림 시각과 직전 재알림 + 24시간 중 늦은 쪽이다. 승인 요청 알림은 세지 않는다.
  -- 이미 줄이 있는 요청·차례는 후보에서 뺀다 — 빼지 않으면 그 건이 계속 「가장 급한 건」으로 뽑혀 다른 요청의 재알림이 영영 안 만들어진다.
  -- (없앤 규칙, 2026-12-11: 승인 요청 10분 창이 그 시각을 덮고 있으면 만들지 않음 — 창이 없어졌다)
  select coalesce(sum(public.notification_enqueue('approval_reminder', d.order_id, d.request_id, d.round, d.account_id, now())), 0)::integer
  into v_count
  from (
    select distinct on (c.profile_id) o.id as order_id, r.id as request_id, k.round::smallint as round, c.profile_id as account_id
    from public.approval_requests r
    join public.orders o on o.id = r.order_id
    join public.creators c on c.id = o.creator_id
    cross join (values (1, 72), (2, 144)) as k (round, hours)
    -- 그 크리에이터의 마지막으로 센 재알림(24시간 셈과 같은 조건). 없으면 비어 있다
    left join lateral (
      select max(n.created_at) as at
      from public.notification_outbox n
      where n.kind = 'approval_reminder' and n.account_id = c.profile_id and n.status <> 'skipped'
        -- 아직 꺼내지 않은 줄인데 그 요청이 이미 처리됐으면 꺼낼 때 건너뜀이 된다 — 가지 않을 줄이라 세지 않는다
        and (n.status <> 'pending' or public.approval_request_open(n.approval_request_id))
    ) last on true
    cross join lateral (
      select greatest(o.registered_at + make_interval(hours => k.hours), coalesce(last.at + interval '24 hours', '-infinity'::timestamptz)) as at
    ) due
    where public.approval_request_open(r.id)
      and o.registered_at <= now() - make_interval(hours => k.hours)
      and (k.round = 2 or o.registered_at > now() - interval '144 hours')
      and due.at <= now()
      and not exists (
        select 1 from public.notification_outbox n
        where n.kind = 'approval_reminder' and n.order_id = o.id and n.approval_request_id = r.id and n.round = k.round
      )
    order by c.profile_id, o.registered_at, r.id
  ) d;
  select coalesce(sum(public.notification_enqueue_share(s.id, 2::smallint)), 0)::integer
  into v_shares
  from public.revgift_shares s
  join public.revgift_sends d on d.id = s.send_id
  where d.status = 'done' and s.reply = 'waiting' and s.cancelled_at is null
    and d.settled_at <= now() - interval '72 hours'
    and now() < public.revgift_deadline(d.settled_at);
  -- 채널 인증 안내 메일(notifications INV-N26) — 20261210000600 그대로. 채널을 만들고 24시간이 지나도 인증을 요청하지 않은 크리에이터에게 한 번(차례 1),
  -- 7일째에 아직이면 한 번 더(차례 2). 8일이 지나면 만들지 않는다. 막는 조건은 channel_verify_blocked, 꺼낼 때도 다시 본다. 메일만
  insert into public.notification_outbox (kind, round, account_id, channel, event_at)
  select 'channel_verify', case when c.channel_created_at <= now() - interval '7 days' then 2 else 1 end, c.profile_id, 'email', now()
  from public.creators c
  where c.profile_id is not null and c.withdrawn_at is null and not c.identity_verified
    and c.channel_created_at is not null
    and c.channel_created_at <= now() - interval '24 hours'
    and c.channel_created_at > now() - interval '8 days'
    and not public.channel_verify_blocked(c.profile_id)
  on conflict do nothing;
  get diagnostics v_verify = row_count;
  return v_count + v_shares + v_verify;
end $$;

-- ── 7. 하루 묶음 — 승인 대기만(INV-NB5 ②, 2026-12-11) ──────────

-- 「한 번에 받기」를 켠 크리에이터마다 묶이지 않은 승인 요청이 있으면 status_digest 줄 하나(이메일 + 템플릿이 있으면 카카오).
-- 줄의 건수는 지금 그 크리에이터의 승인 대기 건수 — 0건이면(들어온 것을 모두 처리함) 묶음 표시만 하고 줄은 만들지 않는다(S5c).
-- 계정 + 서울 날짜마다 하나 — 오늘 묶음이 이미 있으면 그 계정의 대기는 묶지 않고 남겨 다음 묶음으로 보낸다(묶음 표시를 되돌림)
create or replace function public.notification_enqueue_digest()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := (now() at time zone 'Asia/Seoul')::date;
  r record;
  v_items integer;
  v_waiting integer;
  v_rows integer;
  v_count integer := 0;
begin
  for r in
    select distinct d.account_id from public.notification_digest_items d
    where d.digested_at is null and d.kind = 'approval_request'
  loop
    begin
      with marked as (
        update public.notification_digest_items d
        set digested_at = now(), digest_date = v_date
        where d.account_id = r.account_id and d.digested_at is null and d.kind = 'approval_request'
        returning 1
      )
      select count(*) into v_items from marked;
      -- 다른 처리가 먼저 묶었다
      continue when v_items = 0;
      select count(*)::integer into v_waiting
      from public.approval_requests q join public.orders o on o.id = q.order_id join public.creators c on c.id = o.creator_id
      where c.profile_id = r.account_id and public.approval_request_open(q.id);
      -- 들어온 요청을 오후 7시 전에 모두 처리했다 — 보내지 않는다
      continue when v_waiting = 0;
      insert into public.notification_outbox (kind, round, account_id, channel, event_at, digest_date, item_count)
      select 'status_digest', 1, r.account_id, ch.channel, now(), v_date, v_waiting
      from (values ('email'), ('kakao')) as ch (channel)
      where ch.channel = 'email'
         or exists (select 1 from public.notification_kakao_templates t where t.kind = 'status_digest')
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 0 then
        -- 오늘 묶음이 이미 있다 — 위의 묶음 표시를 되돌린다
        raise exception 'digest_exists' using errcode = 'NB001';
      end if;
      v_count := v_count + v_rows;
    exception when sqlstate 'NB001' then
      null;
    end;
  end loop;
  return v_count;
end $$;

revoke all on function public.notification_enqueue_digest() from public, anon, authenticated;
grant execute on function public.notification_enqueue_digest() to service_role;

-- 적용 순간 묶이지 않은 상태 알림 소식(옛 규칙) — 새 하루 묶음은 모으지 않으므로 24시간 안에 생긴 것은 사건 알림 줄로 옮겨 바로 보내고,
-- 모두 묶음 표시를 한다(더 쌓여 있지 않게). 두 문장 모두 조건이 붙어 다시 돌려도 옮길 것이 없다(새 상태 소식은 더 생기지 않는다)
insert into public.notification_outbox (kind, order_id, parcel_id, ship_batch_id, round, account_id, channel, event_at)
select d.kind, d.order_id, d.parcel_id, d.ship_batch_id, 1, d.account_id, ch.channel, d.event_at
from public.notification_digest_items d
cross join (values ('email'), ('kakao')) as ch (channel)
where d.digested_at is null
  and d.kind in ('shipped', 'in_transit', 'delivered', 'gift_reply')
  and d.event_at > now() - interval '24 hours'
  and (ch.channel = 'email'
       or exists (
         select 1 from public.notification_kakao_templates t
         where t.kind = d.kind and (d.kind <> 'shipped' or d.order_id is not null or t.revgift_template_code is not null)
       ))
on conflict do nothing;
update public.notification_digest_items
set digested_at = now(), digest_date = (now() at time zone 'Asia/Seoul')::date
where digested_at is null and kind <> 'approval_request';

-- ── 8. 꺼내기 — 20261210000600 과 같고, 승인 요청·재알림·하루 묶음 갈래가 바뀐다 ──────────
-- 돌려주는 칸은 그대로다(create or replace). 실행 권한은 앱 서버 키만 그대로.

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

notify pgrst, 'reload schema';
