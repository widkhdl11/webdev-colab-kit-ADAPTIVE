-- 알림 수신 설정 — 묶음마다 받는 방법, 알림마다 켜고 끄기, 보내는 순간의 판정 (req-fankkuk-20261211-1 I2·I3, 카드 fankkuk-20261211-1-d1 승인)
-- 스펙: docs/specs/notification-preferences.md INV-NP1~NP4 · notifications INV-N6·N7(이 판정이 대신한다)·INV-N23
--
-- 무엇을 하나
--   1) 새 표 둘(개인정보 아님): 묶음별 받는 방법(notification_channel_prefs), 알림 스위치(notification_item_prefs). 줄이 없으면 kakao·켬(INV-NP3).
--      화면 쪽 키는 표에 닿지 않는다 — 본인 읽기·저장 함수로만(INV-NP1).
--   2) 종류 → 묶음·스위치 키·끌 수 있는지·항상 가는지를 함수 하나로(notification_kind_policy). 꼭 가는 알림 판정(notification_kind_must_deliver)도 여기서 나온다 —
--      끌 수 없는 알림 일곱 가지(종류 코드 열) + 항상 가는 알림 둘. 선물 승인·추적 장치 발견·돌려보낼 상자·코드 미기재 상자·거절 뒤 미도착 상자·전달 실패·결제 취소 둘은 이제 끌 수 있다.
--   3) 보내는 순간의 판정(notification_send_decision, INV-NP2) — 보내는 일꾼은 연락처를 읽기 전에 이것을 부르고, 「send」가 아니면 그 코드로 건너뛴다.
--   4) 옛 설정 옮기기의 판정(notification_prefs_migrate_one, INV-NP3) — 옛 두 값을 읽어 계정마다 부르는 부분은 개인정보 구역을 읽어
--      사람이 적용하는 supabase/manual/0047_notification_prefs_migrate.sql 이 한다. 0047 은 연락처 함수에서 옛 칸 확인도 뺀다(판정이 대신한다).
--   5) 결제 완료(payment_done) 줄을 꺼낼 때 상자 보낼 기한(결제 완료 + 720시간)을 due_at 으로 내준다(INV-N23 본문 「상자 보내는 방법 안내」).
-- 옛 칸(pii.account_contacts.notify_kakao·notify_email, notification_preferences.instant)은 지우지 않는다. 표·줄을 지우지 않는다. 두 번 돌려도 안전하다.

begin;

-- ── 1. 종류 → 묶음·스위치 ─────────────────────────────────────────────
-- 정본은 화면 명세 docs/ux/pages/notify-settings.md 「알림 줄과 묶음」 표와 notifications 「알림 종류와 끌 수 있는지」 표. 앱 거울은
-- src/entities/notification/model/delivery-policy.ts — 시험이 셋을 맞대어 본다.

-- 알림 스위치 목록(화면의 알림 줄 하나 = 키 하나). 키는 그 줄의 대표 종류 코드다. audience: fan · creator · both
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
    ('hold_fan',         'trouble',  true,  'fan',     21),
    ('hold',             'trouble',  true,  'creator', 22),
    ('box_no_code',      'trouble',  true,  'both',    23),
    ('box_missing',      'trouble',  false, 'fan',     24),
    ('gift_pending_box', 'trouble',  true,  'fan',     25),
    ('gift_undelivered', 'trouble',  true,  'fan',     26),
    ('payment_canceled', 'trouble',  true,  'fan',     27)
  ) as v (item_key, category, offable, audience, sort_order);
$$;

-- 스위치 키를 끌 수 있는가 — 모르는 키는 null
create or replace function public.notification_item_offable(p_item_key text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select c.offable from public.notification_item_catalog() c where c.item_key = p_item_key;
$$;

-- 종류 하나의 묶음·스위치 키·끌 수 있는지·항상 가는지. 모르는 종류는 줄이 없다.
--   항상 가는 알림(1:1 문의 답변·채널 인증 안내): 묶음·스위치 없음, 설정을 보지 않는다.
--   2026-12-09 없앤 종류(입고·검수 끝·상자 도착·받았다고 확인)는 그 전에 생긴 줄만 남아 있다 — 선물·배송 알림 묶음, 스위치 없음, 끌 수 있음.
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

-- 꼭 가는 알림 — 설정으로 막을 수 없는 종류(끌 수 없는 알림 + 항상 가는 알림). 꺼낸 줄의 must_deliver 가 이것이다.
-- 받는 방법을 정하는 일은 이 함수가 아니라 notification_send_decision 이 한다.
create or replace function public.notification_kind_must_deliver(p_kind text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce((select (not p.offable) or p.always from public.notification_kind_policy(p_kind) p), false);
$$;

-- ── 2. 설정 표 ─────────────────────────────────────────────────────────

create table if not exists public.notification_channel_prefs (
  account_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('progress', 'request', 'trouble')),
  channel text not null check (channel in ('kakao', 'email', 'none')),
  updated_at timestamptz not null default now(),
  primary key (account_id, category)
);

create table if not exists public.notification_item_prefs (
  account_id uuid not null references public.profiles (id) on delete cascade,
  item_key text not null,
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, item_key),
  -- 모르는 키는 받지 않고, 끌 수 없는 알림은 꺼진 채로 남지 않는다(INV-NP1 — 저장 함수가 먼저 거부한다. 이것은 두 번째 막이다)
  constraint notification_item_prefs_known check (public.notification_item_offable(item_key) is not null),
  constraint notification_item_prefs_offable check (enabled or public.notification_item_offable(item_key))
);

alter table public.notification_channel_prefs enable row level security;
alter table public.notification_item_prefs enable row level security;
revoke all on public.notification_channel_prefs, public.notification_item_prefs from public, anon, authenticated;
revoke insert, update, delete, truncate on public.notification_channel_prefs, public.notification_item_prefs from service_role;

-- ── 3. 읽기·저장 (INV-NP1·NP4) ─────────────────────────────────────────

-- 한 계정의 설정 — 묶음별 받는 방법과 스위치마다 켬 여부·끌 수 있는지·받는 쪽·카카오 템플릿 유무. 내부용(로그인 키로 부를 수 없다)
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
               -- 화면의 「카카오톡 준비 중이라 이메일로 발송됩니다」 — 그 줄의 대표 종류에 템플릿 코드가 있는가(INV-NP4)
               'kakao_template', exists (select 1 from public.notification_kakao_templates t where t.kind = c.item_key))
             order by c.sort_order)
      from public.notification_item_catalog() c
      left join public.notification_item_prefs i on i.account_id = p_account and i.item_key = c.item_key)
  );
$$;

create or replace function public.my_notification_settings()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '로그인이 필요하다' using errcode = '42501';
  end if;
  return public.notification_settings_of(v_uid);
end $$;

-- 본인 저장(INV-NP1) — 계정 인자가 없다. p_channels: {"progress":"email", …}(준 묶음만), p_items: {"shipped": false, …}(준 키만).
-- 하나라도 틀리면 아무것도 저장하지 않고 오류: 모르는 묶음·받는 방법 · 모르는 키 · 켬/끔이 아닌 값 22023, 끌 수 없는 알림 끄기 42501.
create or replace function public.save_my_notification_settings(p_channels jsonb, p_items jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_offable boolean;
begin
  if v_uid is null then
    raise exception '로그인이 필요하다' using errcode = '42501';
  end if;
  if p_channels is null or jsonb_typeof(p_channels) <> 'object' or p_items is null or jsonb_typeof(p_items) <> 'object' then
    raise exception '알림 설정 값의 꼴이 틀렸다' using errcode = '22023';
  end if;
  for r in select e.key, e.value from jsonb_each(p_channels) e loop
    if r.key not in ('progress', 'request', 'trouble') then
      raise exception '모르는 알림 묶음이다' using errcode = '22023';
    end if;
    if jsonb_typeof(r.value) <> 'string' or (r.value #>> '{}') not in ('kakao', 'email', 'none') then
      raise exception '받는 방법은 kakao·email·none 중 하나다' using errcode = '22023';
    end if;
  end loop;
  for r in select e.key, e.value from jsonb_each(p_items) e loop
    v_offable := public.notification_item_offable(r.key);
    if v_offable is null then
      raise exception '모르는 알림이다' using errcode = '22023';
    end if;
    if jsonb_typeof(r.value) <> 'boolean' then
      raise exception '알림 켬·끔 값이 아니다' using errcode = '22023';
    end if;
    if not v_offable and not (r.value)::boolean then
      raise exception '끌 수 없는 알림이다' using errcode = '42501';
    end if;
  end loop;

  -- 옮기기(manual 0047)와 겹치지 않게 계정마다 한 줄로 — 옮기기는 저장한 회원을 건너뛴다(INV-NP3)
  perform pg_advisory_xact_lock(hashtextextended('notification_prefs:' || v_uid::text, 0));
  insert into public.notification_channel_prefs as p (account_id, category, channel, updated_at)
  select v_uid, e.key, e.value #>> '{}', now() from jsonb_each(p_channels) e
  on conflict (account_id, category) do update set channel = excluded.channel, updated_at = excluded.updated_at;
  insert into public.notification_item_prefs as p (account_id, item_key, enabled, updated_at)
  select v_uid, e.key, (e.value)::boolean, now() from jsonb_each(p_items) e
  on conflict (account_id, item_key) do update set enabled = excluded.enabled, updated_at = excluded.updated_at;
  return public.notification_settings_of(v_uid);
end $$;

-- ── 4. 옛 설정 옮기기의 판정 (INV-NP3) ─────────────────────────────────
-- 옛 두 값(카카오 켬·이메일 켬)을 받아 새 줄을 「없을 때만」 넣는다. 돌려주는 값: kept(이미 새 설정이 있어 건드리지 않음) · default(kakao — 줄을 쓰지 않음) · email · none.
-- 둘 다 켬 · 카카오만 켬 → kakao(기본값과 같아 줄 없음) · 이메일만 켬 → 세 묶음 email · 둘 다 끔 → 세 묶음 none. 여러 번 돌려도 같다.
-- 옛 값을 읽어 이것을 계정마다 부르는 것은 manual 0047(개인정보 구역을 읽는다 — 사람이 적용)이다. 앱 서버 키·로그인 키로는 부를 수 없다.
create or replace function public.notification_prefs_migrate_one(p_account uuid, p_kakao boolean, p_email boolean)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_channel text;
begin
  if p_account is null or p_kakao is null or p_email is null then
    raise exception '옮길 값이 비었다' using errcode = '22004';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('notification_prefs:' || p_account::text, 0));
  if exists (select 1 from public.notification_channel_prefs where account_id = p_account)
     or exists (select 1 from public.notification_item_prefs where account_id = p_account) then
    return 'kept';
  end if;
  v_channel := case when p_kakao then null when p_email then 'email' else 'none' end;
  if v_channel is null then
    return 'default';
  end if;
  insert into public.notification_channel_prefs (account_id, category, channel)
  select p_account, k.category, v_channel from (values ('progress'), ('request'), ('trouble')) as k (category)
  on conflict (account_id, category) do nothing;
  return v_channel;
end $$;

-- ── 5. 보내는 순간의 판정 (INV-NP2) ─────────────────────────────────────
-- 「보내는 중」 줄 하나를 받아 send 또는 건너뜀 코드를 돌려준다. 보내는 일꾼은 이 답 말고 다른 판단을 하지 않는다.
--   M = 그 종류 묶음의 받는 방법(없으면 kakao), S = 그 알림 스위치(없으면 켬), K = 같은 사건·같은 계정의 카카오 줄이 발송 대기 표에 있는가
--   (카카오 줄은 템플릿 코드가 있을 때만 만들어진다 — notifications INV-N7. 같은 사건은 줄 이름(notification_outbox_once)에서 통로만 뺀 칸이 같은 줄).
--   ① 끌 수 있음: S 끔 또는 M none → pref_off. M email → 메일 줄만. M kakao → K 면 카카오 줄만, 아니면 메일 줄만.
--   ② 끌 수 없음: S·none 무시. M email → 메일 줄만. 그 밖 → K 면 카카오 줄만, 아니면 메일 줄만.
--   ③ 항상 가는 알림: 설정을 보지 않는다. K 면 카카오 줄, 아니면 메일 줄.
--   고르지 않은 통로의 줄 → other_channel. 다른 통로의 같은 사건 줄이 이미 보냄이면 → other_channel_sent(판정 사이에 설정이 바뀌어도 두 통로로 가지 않는다 — S2g).
-- 설정은 판정하는 순간에 읽는다(꺼낸 순간이 아니다).
create or replace function public.notification_send_decision(p_outbox_id uuid)
returns text
language plpgsql stable security definer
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

  if exists (
    select 1 from public.notification_outbox s
    where s.id <> n.id and s.channel <> n.channel and s.status = 'sent'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)
  ) then
    return 'other_channel_sent';
  end if;

  v_k := exists (
    select 1 from public.notification_outbox s
    where s.channel = 'kakao'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)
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

  if n.channel = v_pick then
    return 'send';
  end if;
  return 'other_channel';
end $$;

-- ── 권한 ───────────────────────────────────────────────────────────────
revoke all on function public.notification_item_catalog() from public, anon, authenticated;
revoke all on function public.notification_item_offable(text) from public, anon, authenticated;
revoke all on function public.notification_kind_policy(text) from public, anon, authenticated;
revoke all on function public.notification_settings_of(uuid) from public, anon, authenticated, service_role;
revoke all on function public.notification_prefs_migrate_one(uuid, boolean, boolean) from public, anon, authenticated, service_role;
revoke all on function public.notification_send_decision(uuid) from public, anon, authenticated;
grant execute on function public.notification_send_decision(uuid) to service_role;
revoke all on function public.my_notification_settings() from public, anon;
grant execute on function public.my_notification_settings() to authenticated;
revoke all on function public.save_my_notification_settings(jsonb, jsonb) from public, anon;
grant execute on function public.save_my_notification_settings(jsonb, jsonb) to authenticated;

-- ── 6. 꺼내기 — 20261211000100 과 같고, 결제 완료 줄에 상자 보낼 기한(결제 완료 + 720시간)을 due_at 으로 더한다 ──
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
         -- 결제 완료(INV-N23, 2026-12-11)는 상자 보낼 기한 — 결제 완료 + 720시간(그 뒤 아직 안 온 상자는 접수가 끝난다, payment INV-M18)
         case when c.kind = 'payment_done' then o.registered_at + interval '720 hours' else dd.due_at end,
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

commit;

notify pgrst, 'reload schema';
