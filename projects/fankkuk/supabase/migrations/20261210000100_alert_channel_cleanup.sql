-- 알림 채널 정리 1차 (2026-12-10). 결정: DECISIONS 2026-12-09 「알림 채널 정리」 · 변경안 workspace/alert-channel-spec-change-20261209.md.
-- 스펙: docs/specs/notifications.md INV-N2·N3·N6·N14·N18·N22·N23·N24·N25·N26 · notification-batching.md INV-NB5.
-- 2차(출고 발송 묶음, notification-batching INV-NB6)는 이 파일에 없다 — 출고(shipped) 줄은 지금처럼 주문 상태가 송장 출력이 될 때 생긴다.
--
-- 바뀌는 것
--   1) 끄는 알림: 입고(arrived)·검수 끝(inspected)·상자 도착(box_arrived)·받았다고 확인(gift_received) 줄을 더 만들지 않는다.
--      줄을 만드는 공통 함수(notification_enqueue · notification_enqueue_status · notification_enqueue_box_arrived · gift_reply_enqueue)에서 뺀다 —
--      부르는 처리(주문 상태 맞추기·입고 스캔·받았어요)는 그대로 두어 다른 동작이 바뀌지 않는다. 종류 값은 그 전에 생긴 줄 때문에 제약에 남긴다.
--      하루 묶음에 아직 묶이지 않은 상자 도착 소식은 지운다(notification-batching INV-NB5 — 상자 도착은 하루 묶음 대상이 아니다).
--   2) 새 종류 넷: payment_done(INV-N23, 결제 확정) · gift_approved(INV-N24, 승인) · inquiry_reply(INV-N25, 문의 답변) · channel_verify(INV-N26, 자동 처리).
--      앞의 셋은 꼭 가는 알림이다. channel_verify 는 메일만(카카오 줄 없음)이고 이메일 칸을 따른다.
--      발송 줄에 칸 둘: inquiry_id(문의 답변의 대상) · due_date(같은 처분 날짜끼리 묶은 반송 주소 재알림의 처분 날짜). 줄 이름(유일 색인)에 넣는다.
--      채널을 만든 시각(creators.channel_created_at)을 채널 만들기 처리(닉네임이 처음 채워질 때)에서 남긴다 — 이 파일 전에 만든 채널은 크리에이터 행이 생긴 시각으로 채운다.
--   3) 반송 주소 재알림(INV-N22): 상자마다 → 같은 주문(역조공은 그 몫)에서 처분 날짜가 같은 상자끼리 차례마다 한 줄(office_run_expiry 10②).
--   4) 추가 결제 요청(INV-N18): 꺼낼 때 추가 금액과 기한을 DB 가 정해 내준다(notification_claim 의 새 칸 amount_krw · due_at).
--      꺼내는 함수의 돌려주는 칸이 바뀌어 지우고 다시 만든다 — 실행 권한은 앱 서버 키만 그대로.
--   5) 결제 확정(settle_payment)·승인(settle_approval_sign)·문의 답변(admin_answer_inquiry)에는 알림 줄을 넣는 것만 더했다. 다른 동작은 그대로다.
--
-- 꼭 가는 알림의 메일 규칙(INV-N6 — 알림톡 템플릿이 없는 종류는 이메일을 끈 사람에게도)은 연락처 함수가 개인정보 구역을 읽어
-- 사람이 적용하는 supabase/manual/0045_must_deliver_email_without_template.sql 에 있다. 이 파일만 적용되면 지금 연락처 규칙 그대로다.
--
-- 한쪽만 적용된 상태: 앱 코드(새 종류 본문·꺼내기의 새 칸)가 먼저 배포되고 이 파일이 늦으면 새 종류 줄이 없을 뿐이다.
-- 이 파일이 먼저 적용되고 앱이 늦으면 옛 앱이 새 종류 줄을 읽지 못해 그 줄이 「읽을 수 없는 줄」 오류로 다시 시도되다 실패로 끝난다 — 새 종류 넷만이다.

set check_function_bodies = off;

-- ── 1. 발송 줄 칸·제약 ─────────────────────────────────────────────

alter table public.notification_outbox add column if not exists inquiry_id uuid references public.inquiries (id) on delete cascade;
alter table public.notification_outbox add column if not exists due_date date;

alter table public.notification_outbox drop constraint if exists notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check check (kind = any (array[
  'approval_request', 'approval_reminder', 'arrived', 'inspected', 'shipped', 'in_transit', 'delivered', 'hold', 'box_arrived', 'hold_fan',
  'box_missing', 'gift_pending_box', 'gift_undelivered', 'difference_due', 'payment_canceled', 'difference_canceled', 'gift_reply', 'gift_received',
  'creator_check', 'box_no_code', 'revgift_offer', 'return_address', 'return_address_reminder', 'status_digest',
  'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify'
]));

alter table public.notification_kakao_templates drop constraint if exists notification_kakao_templates_kind_check;
alter table public.notification_kakao_templates add constraint notification_kakao_templates_kind_check check (kind = any (array[
  'approval_request', 'approval_reminder', 'arrived', 'inspected', 'shipped', 'in_transit', 'delivered', 'hold', 'box_arrived', 'hold_fan',
  'box_missing', 'gift_pending_box', 'gift_undelivered', 'difference_due', 'payment_canceled', 'difference_canceled', 'gift_reply', 'gift_received',
  'creator_check', 'box_no_code', 'revgift_offer', 'return_address', 'return_address_reminder', 'status_digest',
  'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify'
]));

-- 주문이 없는 종류: 문의 답변·채널 인증 안내가 더해진다
alter table public.notification_outbox drop constraint if exists notification_outbox_order_kind;
alter table public.notification_outbox add constraint notification_outbox_order_kind check (order_id is not null or kind = any (array[
  'box_arrived', 'revgift_offer', 'box_no_code', 'return_address', 'return_address_reminder', 'status_digest', 'inquiry_reply', 'channel_verify'
]));

-- 상자를 가리키는 종류. 반송 주소 재알림은 옛 줄(상자마다)이면 상자를, 새 줄(처분 날짜끼리)이면 처분 날짜를 — 둘 중 하나만 가진다.
-- 옛 줄은 검사하지 않는다(not valid) — 다만 옛 줄이 꺼내질 때(상태가 바뀔 때) 이 검사를 다시 지나므로 옛 꼴도 받는다
alter table public.notification_outbox drop constraint if exists notification_outbox_parcel_kind;
alter table public.notification_outbox add constraint notification_outbox_parcel_kind check (
  case when kind = 'return_address_reminder' then (parcel_id is not null) <> (due_date is not null)
       else (kind = any (array['box_arrived', 'difference_due', 'gift_reply', 'gift_received', 'creator_check', 'hold', 'return_address'])) = (parcel_id is not null)
  end
) not valid;

alter table public.notification_outbox drop constraint if exists notification_outbox_due_date_kind;
alter table public.notification_outbox add constraint notification_outbox_due_date_kind check (due_date is null or kind = 'return_address_reminder');

alter table public.notification_outbox drop constraint if exists notification_outbox_inquiry_kind;
alter table public.notification_outbox add constraint notification_outbox_inquiry_kind check ((kind = 'inquiry_reply') = (inquiry_id is not null));

-- 몫을 가리키는 종류: 역조공 몫의 반송 주소 재알림(처분 날짜끼리)이 더해진다
alter table public.notification_outbox drop constraint if exists notification_outbox_share_kind;
alter table public.notification_outbox add constraint notification_outbox_share_kind check (
  (kind <> 'revgift_offer' or share_id is not null)
  and (share_id is null or kind = any (array['revgift_offer', 'box_no_code', 'return_address_reminder']))
);

-- 차례: 채널 인증 안내는 24시간(1)·7일째(2)
alter table public.notification_outbox drop constraint if exists notification_outbox_round_check;
alter table public.notification_outbox add constraint notification_outbox_round_check check (
  round >= 1 and round <= 3 and (
    kind = any (array['box_missing', 'return_address_reminder'])
    or (kind = any (array['approval_request', 'approval_reminder', 'revgift_offer', 'hold', 'creator_check', 'difference_due', 'channel_verify']) and round <= 2)
    or round = 1)
) not valid;

-- 채널 인증 안내는 메일만(INV-N26)
alter table public.notification_outbox drop constraint if exists notification_outbox_channel_verify_email;
alter table public.notification_outbox add constraint notification_outbox_channel_verify_email check (kind <> 'channel_verify' or channel = 'email');

-- 줄의 이름(INV-N4): 문의·처분 날짜가 더해진다
drop index if exists public.notification_outbox_once;
create unique index notification_outbox_once on public.notification_outbox
  (kind, order_id, approval_request_id, parcel_id, unmatched_id, share_id, inquiry_id, due_date, round, account_id, channel, digest_date) nulls not distinct;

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
    if (new.kind, new.order_id, new.approval_request_id, new.parcel_id, new.unmatched_id, new.share_id, new.inquiry_id, new.due_date, new.round, new.account_id, new.channel, new.event_at, new.created_at, new.digest_date, new.item_count)
       is distinct from (old.kind, old.order_id, old.approval_request_id, old.parcel_id, old.unmatched_id, old.share_id, old.inquiry_id, old.due_date, old.round, old.account_id, old.channel, old.event_at, old.created_at, old.digest_date, old.item_count) then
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

-- 하루 묶음에 아직 묶이지 않은 상자 도착 소식 — 상자 도착은 묶음 대상이 아니다(INV-NB5, 2026-12-09)
delete from public.notification_digest_items where kind = 'box_arrived' and digested_at is null;

-- ── 2. 꼭 가는 알림 (INV-N6 표) ─────────────────────────────────────

create or replace function public.notification_kind_must_deliver(p_kind text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(p_kind = any (array[
    'approval_request', 'approval_reminder', 'hold', 'creator_check', 'hold_fan', 'box_missing', 'gift_pending_box', 'gift_undelivered',
    'difference_due', 'payment_canceled', 'difference_canceled', 'box_no_code', 'revgift_offer',
    'return_address', 'return_address_reminder',
    -- 2026-12-09: 결제 완료(INV-N23)·승인함(INV-N24)·1:1 문의 답변(INV-N25). 채널 인증 안내(INV-N26)는 아니다
    'payment_done', 'gift_approved', 'inquiry_reply'
  ]), false);
$$;

-- ── 3. 끄는 알림 ────────────────────────────────────────────────────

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
  if p_kind in ('arrived', 'inspected', 'box_arrived', 'gift_received') then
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
  elsif p_kind in ('shipped', 'in_transit', 'delivered', 'gift_reply') then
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
  -- 상자 도착은 2026-12-09 알림을 껐다(notifications INV-N14) — 사건 줄도 하루 묶음 소식도 만들지 않는다(notification-batching INV-NB5)
  if p_kind = 'box_arrived' then
    return 0;
  end if;
  if p_kind not in ('shipped', 'in_transit', 'delivered', 'gift_reply') then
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

CREATE OR REPLACE FUNCTION public.notification_enqueue_box_arrived(p_parcel_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- 2026-12-09 상자 도착 알림을 껐다(notifications INV-N14) — 입고 스캔이 이 함수를 불러도 줄을 만들지 않는다.
  -- 도착은 사이트의 상자별 현황이 보여 준다. 부르는 처리를 고치지 않으려고 함수는 남긴다
  return 0;
end $function$;

CREATE OR REPLACE FUNCTION public.gift_reply_enqueue(p_kind text, p_order_id uuid, p_parcel_id uuid, p_account_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- 받았다고 확인(gift_received) 알림은 2026-12-09 껐다 — [받았어요] 버튼은 그대로다(notifications 종류 표)
  if p_kind = 'gift_received' then
    return;
  end if;
  if p_kind = 'gift_reply' then
    perform public.notification_enqueue_status(p_kind, p_order_id, p_parcel_id, p_account_id, now());
    return;
  end if;
  insert into public.notification_outbox (kind, order_id, parcel_id, account_id, channel, event_at)
  select p_kind, p_order_id, p_parcel_id, p_account_id, ch.channel, now()
  from (values ('email'), ('kakao')) as ch (channel)
  where ch.channel = 'email'
     or exists (select 1 from public.notification_kakao_templates t where t.kind = p_kind)
  on conflict do nothing;
end $function$;

-- ── 4. 새 알림 ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.settle_payment(p_toss_order_id text, p_status payment_status, p_payment_key text, p_request_id text, p_payload text, p_requested_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_payment public.payments;
  v_request_id uuid;
  v_fan_id uuid;
begin
  if p_status not in ('done', 'failed') then
    raise exception 'settle_payment 는 done 또는 failed 만' using errcode = '22023';
  end if;

  update public.payments
  set status = p_status,
      payment_key = case when p_status = 'done' then p_payment_key end,
      settled_at = now()
  where toss_order_id = p_toss_order_id and status in ('pending', 'confirming')
  returning * into v_payment;

  if not found then
    return false;
  end if;

  if p_status = 'done' and v_payment.kind = 'initial' then
    update public.orders set status = 'registered', registered_at = p_requested_at
    where id = v_payment.order_id and status = 'pending_payment';
    if found then
      insert into public.approval_requests (request_id, order_id, payload, created_at)
      values (p_request_id, v_payment.order_id, p_payload, p_requested_at)
      returning id into v_request_id;
      -- 알림 INV-N3·N8: 승인 요청 1차는 그 주문의 크리에이터 계정에게
      perform public.notification_enqueue('approval_request', v_payment.order_id, v_request_id, 1::smallint,
        (select c.profile_id from public.orders o join public.creators c on c.id = o.creator_id where o.id = v_payment.order_id),
        p_requested_at);
      -- 알림 INV-N23 (2026-12-09): 결제 완료는 그 주문의 보낸 팬에게 한 번 — 결제가 다시 확정돼도 같은 이름의 줄이라 늘지 않는다(INV-N4).
      -- 차액 결제(kind 'difference')와 차단으로 거절된 뒤의 결제(아래 갈래 — 거절 알림만)에는 넣지 않는다
      perform public.notification_enqueue('payment_done', v_payment.order_id, null, 1::smallint,
        (select o.fan_id from public.orders o where o.id = v_payment.order_id), now());
      -- INV-C1: 상자마다 받는 주소 6자리
      perform public.inbound_issue_for_order(v_payment.order_id);
    else
      update public.orders set registered_at = p_requested_at
      where id = v_payment.order_id and status = 'rejected' and registered_at is null
      returning fan_id into v_fan_id;
      -- 결제 전에 (차단으로) 거절된 주문의 결제가 끝났다 — 전액 환불 대상. 직접 거절·7일 반려와 같은 거절 알림을 보낸 팬에게 한 번
      -- (notifications INV-N2·N17 ②). 거절한 사람·차단 표시는 읽지 않는다 — 상자가 하나도 오지 않은 결제된 거절 주문이라는 사정만 본다.
      if found then
        perform public.notification_enqueue('gift_undelivered', v_payment.order_id, null, 1::smallint, v_fan_id, now());
      end if;
    end if;
  end if;
  return true;
end $function$;

CREATE OR REPLACE FUNCTION public.settle_approval_sign(p_actor_id uuid, p_sign_request_id uuid, p_signed_plaintext text, p_signature text, p_signed_at timestamp with time zone, p_method text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sr public.approval_sign_requests;
  v_req public.approval_requests;
  v_order public.orders;
  v_now timestamptz := now();
begin
  -- INV-S11: 승인하는 사람이 그 주문의 크리에이터일 때만. 아니면 없는 요청과 같은 답(S17d).
  select r.* into v_sr
  from public.approval_sign_requests r
  join public.approval_requests q on q.request_id = r.approval_request_id
  join public.orders o on o.id = q.order_id
  join public.creators c on c.id = o.creator_id
  where r.id = p_sign_request_id and p_actor_id is not null and c.profile_id = p_actor_id;
  if v_sr.id is null then
    return 'not_found';
  end if;

  -- 잠그는 순서는 서명 요청 만들기와 같다: 승인 요청 → 서명 요청(같은 서명이 동시에 두 번 와도 승인은 한 번, INV-S5)
  select q.* into v_req from public.approval_requests q where q.request_id = v_sr.approval_request_id for update;
  select r.* into v_sr from public.approval_sign_requests r where r.id = p_sign_request_id for update;
  if v_req.status = 'approved' then
    return 'already';
  end if;
  if v_sr.state = 'expired' then
    return 'sign_expired';
  end if;
  if v_sr.state <> 'pending' then
    return 'sign_failed';
  end if;
  -- INV-S17: 만든 때부터 5분이 지난 요청의 결과는 받지 않는다(S17c)
  if v_now > v_sr.expires_at then
    update public.approval_sign_requests r set state = 'expired', finished_at = v_now where r.id = v_sr.id;
    return 'sign_expired';
  end if;

  -- INV-S2·S11: 서명된 원문은 저장한 원문과 같아야 하고(바이트 그대로), 방식은 요청 때와 같아야 하고, 가짜는 허용 줄이 있는 DB 에서만.
  -- 게이트웨이 거래 ID 없이 온 결과는 게이트웨이를 거치지 않은 것이다.
  if p_method is null or p_method not in ('kakao', 'fake') or p_method <> v_sr.method
     or (p_method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures'))
     or v_sr.gateway_tx_id is null
     or p_signed_plaintext is distinct from v_sr.plaintext
     or p_signature is null or char_length(p_signature) not between 1 and 65536
     or p_signed_at is null then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'signature_mismatch';
  end if;

  select o.* into v_order from public.orders o where o.id = v_req.order_id;
  -- INV-S6 (2026-10-10): 대기 중인데 결제 완료부터 168시간이 지났으면 「기한 지남」 — 반려는 자동 처리가 한다
  if v_req.status = 'waiting' and v_order.approved_at is null and v_now >= v_order.registered_at + interval '168 hours' then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'expired';
  end if;
  if v_req.status <> 'waiting'
     or v_order.approved_at is not null
     or v_order.status not in ('registered', 'received', 'labeled', 'inspected')
     or v_order.inspection_result is not distinct from 'returned'
     or v_now >= v_order.registered_at + interval '168 hours' then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'not_approvable';
  end if;
  -- INV-S13 (2026-10-14): 받는 주소를 등록하지 않은 크리에이터는 승인하지 못한다. 서명 요청은 기한까지 그대로 둔다 —
  -- 주소를 등록하고 「승인 요청 보내기」를 다시 누르면 같은 요청을 이어 기다린다.
  if not exists (select 1 from pii.creator_addresses a where a.creator_id = v_order.creator_id) then
    return 'no_address';
  end if;

  perform set_config('fankkuk.approving', 'on', true);
  update public.approval_requests q set status = 'approved', decided_at = v_now where q.id = v_req.id;
  update public.orders o set approved_at = v_now where o.id = v_req.order_id;
  perform set_config('fankkuk.approving', '', true);
  -- INV-S12: 승인과 서명 저장은 한 처리. 서명값·원문 해시·서명 시각·방식만 — 원문은 서명 요청 줄에 있다
  insert into public.approval_signatures (request_id, signed_content, signer_id, content_hash, signature, method, signed_at, sign_request_id)
  values (v_req.request_id, null, null,
          encode(extensions.digest(convert_to(v_sr.plaintext, 'UTF8'), 'sha256'), 'hex'),
          p_signature, p_method, p_signed_at, v_sr.id);
  update public.approval_sign_requests r set state = 'signed', finished_at = v_now where r.id = v_sr.id;
  -- 알림 INV-N24 (2026-12-09): 승인했다고 그 주문의 보낸 팬에게 한 번. 본문의 크리에이터 공개 이름은 꺼낼 때 DB 가 넣는다(notification_claim)
  perform public.notification_enqueue('gift_approved', v_req.order_id, null, 1::smallint, v_order.fan_id, v_now);
  return 'approved';
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_answer_inquiry(p_id uuid, p_answer text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status text;
  v_answer text := btrim(coalesce(p_answer, ''));
begin
  if not public.is_operator() then
    raise exception '운영자만 답한다' using errcode = '42501';
  end if;
  if char_length(v_answer) not between 1 and 4000 then
    raise exception '답은 1~4000자다' using errcode = '22023';
  end if;
  select q.status into v_status from public.inquiries q where q.id = p_id for update;
  if not found then
    raise exception '없는 문의다' using errcode = 'P0002';
  end if;
  if v_status = 'answered' then
    raise exception '이미 답한 문의다' using errcode = '55000';
  end if;
  update public.inquiries
  set answer = v_answer, answered_at = now(), answered_by = auth.uid(), status = 'answered'
  where id = p_id;
  -- 알림 INV-N25 (2026-12-09): 문의를 남긴 계정에게 답변마다 한 번(줄 이름에 문의가 들어간다). 문의 제목·내용·답변은 줄에 담지 않는다
  insert into public.notification_outbox (kind, inquiry_id, round, account_id, channel, event_at)
  select 'inquiry_reply', q.id, 1, q.author_id, ch.channel, now()
  from public.inquiries q
  cross join (values ('email'), ('kakao')) as ch (channel)
  where q.id = p_id and q.author_id is not null
    and (ch.channel = 'email' or exists (select 1 from public.notification_kakao_templates t where t.kind = 'inquiry_reply'))
  on conflict do nothing;
end $function$;

-- 채널을 만든 시각(INV-N26) — 채널 만들기(create_my_channel)가 크리에이터의 빈 닉네임을 처음 채우는 순간. 그 길은 하나뿐이다(signup INV-U21)
alter table public.creators add column if not exists channel_created_at timestamptz;
update public.creators c set channel_created_at = c.created_at
from public.profiles p
where p.id = c.profile_id and p.nickname is not null and c.channel_created_at is null;

create or replace function public.creators_mark_channel_created()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.creators c set channel_created_at = now() where c.profile_id = new.id and c.channel_created_at is null;
  return null;
end $$;
revoke all on function public.creators_mark_channel_created() from public, anon, authenticated, service_role;

drop trigger if exists profiles_channel_created on public.profiles;
create trigger profiles_channel_created
  after update of nickname on public.profiles
  for each row when (old.nickname is null and new.nickname is not null)
  execute function public.creators_mark_channel_created();

CREATE OR REPLACE FUNCTION public.notification_enqueue_due()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_windows integer;
  v_count integer;
  v_shares integer;
  v_verify integer;
begin
  -- 창 끝 통을 여기서도 만든다 — 꺼내기 바로 앞이라 끝 통이 창이 끝나고 5분 안에 간다(INV-NB1 ③). 자동 처리(office_run_scheduled)도 같은 함수를 부른다
  v_windows := public.notification_close_windows();
  -- 자동 처리 둘(일꾼·office_run_scheduled)이 동시에 돌면 둘 다 「24시간 안 재알림 없음」을 보고 서로 다른 요청의 줄을 하나씩 만든다 —
  -- 재알림 만들기는 차례대로 한다. 잠금을 잡은 뒤의 문장은 앞 처리가 끝내며 남긴 줄을 본다(문장마다 새로 읽는다)
  perform pg_advisory_xact_lock(hashtext('notification_enqueue_due:approval_reminder'));
  -- 승인 재알림: 결제 완료 + 72시간(1)·144시간(2)이 된 대기 요청, 요청·차례마다 한 번(줄의 이름). 6일째가 이미 지난 요청에 3일째를 뒤늦게 만들지 않는다.
  -- 크리에이터마다 24시간에 한 통: 그 사이 만든 재알림 줄(건너뜀이 됐거나 될 것은 빼고)이 있으면 건너뛰고, 후보가 여럿이면 가장 빨리 반려될(결제가 가장 이른) 요청 하나만.
  -- 「보낼 수 있게 된 시각」은 재알림 시각과 직전 재알림 + 24시간 중 늦은 쪽이다. 그 시각을 승인 요청 창이 덮고 있으면 만들지 않는다 — 10분 안에 승인 요청 알림이
  -- 이미 갔다(INV-NB2). 재알림 시각으로만 재면, 미뤄진 사이에 새 선물로 창이 한 번 열렸다 닫히기만 해도 그 차례가 영영 안 만들어진다(2026-11-19 코드 리뷰 높음).
  -- 이미 줄이 있는 요청·차례는 후보에서 뺀다 — 빼지 않으면 그 건이 계속 「가장 급한 건」으로 뽑혀 다른 요청의 재알림이 영영 안 만들어진다. 재알림은 창을 열지 않는다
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
        select 1 from public.approval_notice_windows w
        where w.account_id = c.profile_id and w.opened_at <= due.at and w.ends_at > due.at
      )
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
  -- 채널 인증 안내 메일(notifications INV-N26, 2026-12-09): 채널을 만들고 24시간이 지나도 채널 인증을 요청하지 않은 크리에이터에게 한 번(차례 1),
  -- 7일째에 아직이면 한 번 더(차례 2). 지금 닿은 차례 하나만 — 7일이 지난 뒤 차례 1 을 뒤늦게 만들지 않고, 8일이 지나면 만들지 않는다.
  -- 인증 요청(대기)·인증됨·반려가 있으면 만들지 않고, 꺼낼 때도 다시 본다(notification_claim). 메일만 — 카카오 줄은 만들지 않는다
  insert into public.notification_outbox (kind, round, account_id, channel, event_at)
  select 'channel_verify', case when c.channel_created_at <= now() - interval '7 days' then 2 else 1 end, c.profile_id, 'email', now()
  from public.creators c
  where c.profile_id is not null and c.withdrawn_at is null and not c.identity_verified
    and c.channel_created_at is not null
    and c.channel_created_at <= now() - interval '24 hours'
    and c.channel_created_at > now() - interval '8 days'
    and not exists (select 1 from public.creator_verification_applications a
                    where a.account_id = c.profile_id and a.status in ('issued', 'posted', 'approved', 'rejected'))
  on conflict do nothing;
  get diagnostics v_verify = row_count;
  return v_windows + v_count + v_shares + v_verify;
end $function$;

-- ── 5. 반송 주소 재알림 묶기 (INV-N22) ──────────────────────────────

CREATE OR REPLACE FUNCTION public.office_run_expiry(p_order_no text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_gifts integer;
  v_unmatched integer;
  v_differences integer;
  v_revgifts integer;
  v_pending_gifts integer;
  v_pending_revgifts integer;
  v_held integer;
  v_held_parcels integer := 0;
  v_parcel uuid;
  v_order uuid;
  v_boxes_missing integer := 0;
  v_box_missing_alerts integer;
  v_kept_closed integer := 0;
  v_box uuid;
  v_kept_shares integer;
  v_n integer;
  v_p public.office_parcels;
  v_k public.office_creator_checks;
  v_dispose_due integer := 0;
  v_return_reminders integer := 0;
  v_check_reminders integer := 0;
  v_difference_reminders integer := 0;
begin
  if not (public.is_operator() or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception '운영자만 돌린다' using errcode = '42501';
  end if;

  -- 0a) 24시간 지난 팬 선물 결제 대기(payment INV-M15)
  update public.payments p
  set status = 'failed', settled_at = now()
  where p.kind = 'initial' and p.status = 'pending'
    and p.created_at <= now() - interval '24 hours'
    and (p_order_no is null or p.order_id = (select o.id from public.orders o where o.order_no = p_order_no));
  get diagnostics v_pending_gifts = row_count;

  -- 0b) 24시간 지난 역조공 결제 대기(reverse-gift INV-R15)
  update public.revgift_sends d
  set status = 'failed'
  where d.status = 'pending'
    and d.created_at <= now() - interval '24 hours'
    and (p_order_no is null or exists (select 1 from public.revgift_shares s where s.send_id = d.id and s.order_no = p_order_no));
  get diagnostics v_pending_revgifts = row_count;

  -- 1) 승인하지 않은 팬 선물: 결제 완료 + 168시간 → 반려
  v_gifts := 0;
  for v_order in
    select o.id from public.orders o join public.approval_requests r on r.order_id = o.id
    where r.status = 'waiting' and o.approved_at is null
      and o.status in ('registered', 'received', 'labeled', 'inspected')
      and o.registered_at <= now() - interval '168 hours'
      and (p_order_no is null or o.order_no = p_order_no)
    order by o.registered_at, o.id
  loop
    perform 1 from public.boxes b where b.order_id = v_order order by b.seq for update;
    perform 1 from public.approval_requests r where r.order_id = v_order for no key update;
    perform 1 from public.orders o where o.id = v_order for update;
    with expired as (
      update public.approval_requests r
      set status = 'expired', decided_at = now()
      from public.orders o
      where o.id = r.order_id and r.order_id = v_order and r.status = 'waiting' and o.approved_at is null
        and o.status in ('registered', 'received', 'labeled', 'inspected')
        and o.registered_at <= now() - interval '168 hours'
      returning r.order_id
    )
    update public.orders o set status = 'expired'
    from expired e where o.id = e.order_id and o.approved_at is null;
    get diagnostics v_n = row_count;
    v_gifts := v_gifts + v_n;
  end loop;

  -- 3) 차액 미납(payment INV-M13, 2026-10-21): 그 상자의 검수 완료 스캔 + 168시간. 스캔 전 차액은 기한이 없다
  update public.payments d
  set expired_at = now()
  where d.kind = 'difference' and d.status in ('pending', 'failed') and d.expired_at is null
    and public.difference_due_at(d.box_id) <= now()
    and (p_order_no is null or d.order_id = (select o.id from public.orders o where o.order_no = p_order_no));
  get diagnostics v_differences = row_count;

  -- 3-2) 차액 재알림(notifications INV-N18, 2026-10-21): 먼저 검수 기록한 차액 상자의 검수 완료 스캔 + 72시간에 아직 결제되지 않은 차액이 있으면
  --      보낸 팬에게 주문마다 한 줄(차례 2). 줄은 그 먼저 검수한 상자를 가리킨다. 주문에 이미 차례 2 줄이 있으면 넣지 않는다(두 번 돌려도 한 줄).
  with due as (
    select distinct on (o.id) o.id as order_id, x.id as parcel_id, x.inspected_at, o.fan_id
    from public.orders o
    join public.payments d on d.order_id = o.id and d.kind = 'difference'
    join public.office_parcels x on x.box_id = d.box_id and x.inspected_at is not null
    where o.status in ('registered', 'received', 'labeled', 'inspected')
      and (p_order_no is null or o.order_no = p_order_no)
      and exists (select 1 from public.payments u
                  where u.order_id = o.id and u.kind = 'difference' and u.status in ('pending', 'failed') and u.expired_at is null
                    and coalesce(now() < public.difference_due_at(u.box_id), true))
      and not exists (select 1 from public.notification_outbox n where n.kind = 'difference_due' and n.order_id = o.id and n.round = 2)
    order by o.id, x.inspected_at, x.id
  ), sent as (
    insert into public.notification_outbox (kind, order_id, parcel_id, round, account_id, channel, event_at)
    select 'difference_due', due.order_id, due.parcel_id, 2, due.fan_id, ch.channel, now()
    from due
    cross join (values ('email'), ('kakao')) as ch (channel)
    where due.inspected_at <= now() - interval '72 hours'
      and (ch.channel = 'email' or exists (select 1 from public.notification_kakao_templates t where t.kind = 'difference_due'))
    on conflict do nothing
    returning channel
  )
  select (count(*) filter (where channel = 'email'))::integer into v_difference_reminders from sent;

  -- 4) 역조공 받기 기한(reverse-gift INV-R10)
  if p_order_no is null then
    v_revgifts := public.expire_revgifts();
  else
    update public.revgift_shares s
    set reply = 'expired', replied_at = now()
    from public.revgift_sends d
    where d.id = s.send_id and d.status = 'done' and s.reply = 'waiting'
      and now() >= public.revgift_deadline(d.settled_at) and s.order_no = p_order_no;
    get diagnostics v_revgifts = row_count;
  end if;

  -- 4-2) 크리에이터 확인 대기·추적기 보관 재알림(office-workflow INV-W13·W14, notifications INV-N13, 2026-10-21): 검수 완료 스캔 + 72시간이 지났는데
  --      고른 것이 없고 아직 기한(168시간) 전이면 그 주문의 크리에이터에게 상자마다 한 줄(차례 2, 확인 대기는 creator_check · 추적기 보관은 hold).
  --      끝난 주문의 확인 대기 상자는 질문이 닫혀 넣지 않는다(추적기 보관은 주문이 끝나도 신고 선택을 받는다). 재알림은 기한을 늘리지 않는다.
  with sent as (
    insert into public.notification_outbox (kind, order_id, parcel_id, round, account_id, channel, event_at)
    select q.kind, q.order_id, q.parcel_id, 2, q.creator_profile_id, ch.channel, now()
    from (
      select case when p.state = 'tracker_held' then 'hold' else 'creator_check' end as kind, o.id as order_id, p.id as parcel_id, c.profile_id as creator_profile_id
      from public.office_parcels p
      join public.office_creator_checks k on k.parcel_id = p.id
      join public.boxes b on b.id = p.box_id
      join public.orders o on o.id = b.order_id
      join public.creators c on c.id = o.creator_id
      where p.state in ('tracker_held', 'held') and k.choice is null and k.answer is null
        and p.inspected_at <= now() - interval '72 hours' and now() < p.inspected_at + interval '168 hours'
        and (p.state = 'tracker_held' or not public.office_parcel_dead(p))
        and c.profile_id is not null
        and (p_order_no is null or o.order_no = p_order_no)
    ) q
    cross join (values ('email'), ('kakao')) as ch (channel)
    where ch.channel = 'email' or exists (select 1 from public.notification_kakao_templates t where t.kind = q.kind)
    on conflict do nothing
    returning channel
  )
  select (count(*) filter (where channel = 'email'))::integer into v_check_reminders from sent;

  -- 5) 크리에이터 확인 대기 상자: 검수 완료 + 168시간이 지나도 운영자가 처리하지 않았으면 자동 처리가 닫는다(office-workflow INV-W13·W6).
  --    고른 것이 있으면 고른 쪽대로 운영자 처리와 같은 결과(처리한 사람 칸은 비어 있다 = 자동 처리): 받기 → 검수 완료, 거절 → 반송 대기 + 팬 hold_fan.
  --    고른 것이 없으면 반송 대기 + 확인 줄 「기한 지남」 + 팬 hold_fan. 끝난 주문의 상자는 아래 「나갈 수 없게 된 상자」가 맡는다.
  --    상자마다 상자 → 주문(몫) → 사무소 상자 줄 → 확인 줄 순으로 잠그고(INV-W12 — 고르기·취소·운영자 처리와 같다) 다시 본다.
  v_held := 0;
  for v_parcel in
    select p.id from public.office_parcels p
    where p.state = 'held' and p.inspected_at <= now() - interval '168 hours' and not public.office_parcel_dead(p)
      and (p_order_no is null
           or exists (select 1 from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id and o.order_no = p_order_no)
           or exists (select 1 from public.revgift_shares s where s.id = p.share_id and s.order_no = p_order_no))
    order by p.id
  loop
    begin
      v_p := public.office_lock_parcel(v_parcel);
    exception when serialization_failure then
      continue;
    end;
    select * into v_k from public.office_creator_checks k where k.parcel_id = v_parcel for update;
    if v_p.state <> 'held' or v_p.inspected_at > now() - interval '168 hours' or public.office_parcel_dead(v_p) or v_k.answer is not null then
      continue;
    end if;
    if v_k.choice = 'accept' then
      update public.office_parcels set state = 'inspected' where id = v_parcel;
      update public.office_creator_checks set answer = 'accept', answered_at = now(), answered_by = null where parcel_id = v_parcel;
      perform public.office_sync(v_parcel);
    else
      update public.office_parcels set state = 'return_waiting' where id = v_parcel;
      if v_k.parcel_id is not null then
        update public.office_creator_checks
        set answer = case when v_k.choice = 'return' then 'return' else 'expired' end, answered_at = now(), answered_by = null
        where parcel_id = v_parcel;
      end if;
      perform public.notification_enqueue('hold_fan', o.id, null, 1::smallint, o.fan_id, now())
      from public.office_parcels x join public.boxes b on b.id = x.box_id join public.orders o on o.id = b.order_id
      where x.id = v_parcel;
    end if;
    v_held := v_held + 1;
  end loop;

  -- 5-2) 추적기 보관 상자: 검수 완료 + 168시간이 지나도 운영자가 처리하지 않았으면 고른 쪽대로(office-workflow INV-W14·W6).
  --      신고하기 → 신고 보관(팬 알림 없음), 신고하지 않기 → 반송 대기 + 팬 hold_fan, 고른 것이 없으면 신고하지 않기와 같고 확인 줄은 「기한 지남」.
  --      주문이 끝났어도 같다 — 추적기 보관 상자는 「나갈 수 없게 된 상자」 단계가 건드리지 않는다. 잠금은 5) 와 같은 순서.
  for v_parcel in
    select p.id from public.office_parcels p
    where p.state = 'tracker_held' and p.inspected_at <= now() - interval '168 hours'
      and (p_order_no is null
           or exists (select 1 from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id and o.order_no = p_order_no))
    order by p.id
  loop
    begin
      v_p := public.office_lock_parcel(v_parcel);
    exception when serialization_failure then
      continue;
    end;
    select * into v_k from public.office_creator_checks k where k.parcel_id = v_parcel for update;
    if v_p.state <> 'tracker_held' or v_p.inspected_at > now() - interval '168 hours' or v_k.answer is not null then
      continue;
    end if;
    if v_k.choice = 'report' then
      update public.office_parcels set state = 'report_held' where id = v_parcel;
      update public.office_creator_checks set answer = 'report', answered_at = now(), answered_by = null where parcel_id = v_parcel;
    else
      update public.office_parcels set state = 'return_waiting' where id = v_parcel;
      if v_k.parcel_id is not null then
        update public.office_creator_checks
        set answer = case when v_k.choice = 'no_report' then 'no_report' else 'expired' end, answered_at = now(), answered_by = null
        where parcel_id = v_parcel;
      end if;
      perform public.notification_enqueue('hold_fan', o.id, null, 1::smallint, o.fan_id, now())
      from public.office_parcels x join public.boxes b on b.id = x.box_id join public.orders o on o.id = b.order_id
      where x.id = v_parcel;
    end if;
    perform public.office_sync(v_parcel);
    v_held := v_held + 1;
  end loop;

  -- 6) 주문에 묶인 채 보류된 상자: 도착 + 720시간 → 주문에서 떼어 내고 반송 대상(inbound-address-code INV-C9, 2026-10-21 — 그 전 보류 + 168시간).
  --    분쟁 보류는 보류 + 168시간 주인 확인을 기다린다 — 둘 중 늦은 때(넘기기 함수가 잠근 뒤 보류 + 168시간을 다시 본다)
  for v_parcel in
    select p.id from public.office_parcels p
    where p.hold_reason is not null and p.hold_closed_at is null
      and p.received_at <= now() - interval '720 hours'
      and (p.hold_reason not in ('code_dispute', 'waybill_dispute') or p.hold_at <= now() - interval '168 hours')
      and (p_order_no is null
           or exists (select 1 from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id and o.order_no = p_order_no)
           or exists (select 1 from public.revgift_shares s where s.id = p.share_id and s.order_no = p_order_no))
    order by p.hold_at, p.id
  loop
    if public.office_close_held_parcel(v_parcel, null, true) then
      v_held_parcels := v_held_parcels + 1;
    end if;
  end loop;

  -- 7) 승인 뒤 도착하지 않은 상자: 결제 완료 + 720시간 → 그 상자를 닫는다(office-workflow INV-W10)
  for v_order in
    select o.id from public.orders o
    where o.approved_at is not null and o.status in ('registered', 'received', 'labeled', 'inspected')
      and o.registered_at <= now() - interval '720 hours'
      and (p_order_no is null or o.order_no = p_order_no)
      and exists (select 1 from public.boxes b
                  where b.order_id = o.id and b.missing_at is null
                    and not exists (select 1 from public.office_parcels x where x.box_id = b.id and x.state <> 'awaiting'))
    order by o.registered_at, o.id
  loop
    v_boxes_missing := v_boxes_missing + public.office_close_missing_boxes(v_order);
  end loop;

  -- 8) 결제 완료 + 168·336·600시간(7·14·25일)에 아직 안 온 상자가 있는 진행 중 주문 → 보낸 팬에게 때마다 한 번(notifications INV-N15, 2026-10-21).
  --    지금 닿은 차례 하나만 넣는다 — 처음 돌린 때가 400시간이면 14일 차례만. 줄 이름에 차례가 들어가 두 번 돌려도 한 줄이다
  select count(*)::integer into v_box_missing_alerts
  from (
    select public.notification_enqueue('box_missing', o.id, null,
             (case when o.registered_at <= now() - interval '600 hours' then 3
                   when o.registered_at <= now() - interval '336 hours' then 2 else 1 end)::smallint,
             o.fan_id, now()) as n
    from public.orders o
    where o.approved_at is not null and o.status in ('registered', 'received', 'labeled', 'inspected')
      and o.registered_at <= now() - interval '168 hours'
      and (p_order_no is null or o.order_no = p_order_no)
      and exists (select 1 from public.boxes b
                  where b.order_id = o.id and b.missing_at is null
                    and not exists (select 1 from public.office_parcels x where x.box_id = b.id and x.state <> 'awaiting'))
  ) q
  where q.n > 0;

  -- 9) 살려 둔 상자·몫(payment INV-M18 ③ · reverse-gift INV-R11, 2026-10-21): 결제 완료 + 720시간 — 진행 중 주문의 30일 닫기와 같은 날.
  --    (그 전에는 살려 둔 때 + 168시간)
  for v_box in
    select c.box_id from public.inbound_codes c
    join public.boxes b on b.id = c.box_id
    join public.orders o on o.id = b.order_id
    where c.box_id is not null and c.kept_at is not null and c.state = 'valid' and o.registered_at <= now() - interval '720 hours'
      and b.missing_at is null
      and (p_order_no is null or o.order_no = p_order_no)
    order by o.registered_at, c.box_id
  loop
    if public.office_close_kept_box(v_box) then
      v_kept_closed := v_kept_closed + 1;
    end if;
  end loop;
  update public.inbound_codes c
  set state = 'void', voided_at = now()
  from public.revgift_shares s
  join public.revgift_sends d on d.id = s.send_id
  where s.id = c.share_id and c.kept_at is not null and c.state = 'valid' and d.settled_at <= now() - interval '720 hours'
    and (p_order_no is null or s.order_no = p_order_no);
  get diagnostics v_kept_shares = row_count;
  v_kept_closed := v_kept_closed + v_kept_shares;

  -- 나갈 수 없게 된 상자 중 검수 완료·크리에이터 확인 대기인 것은 반송 대기로(답은 빈 채, 팬 알림 없음). 추적기 보관·신고 보관은 넘기지 않는다(INV-W14)
  for v_parcel in
    select p.id from public.office_parcels p
    where p.state in ('inspected', 'held') and public.office_parcel_dead(p)
      and (p_order_no is null
           or exists (select 1 from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id and o.order_no = p_order_no)
           or exists (select 1 from public.revgift_shares s where s.id = p.share_id and s.order_no = p_order_no))
    order by p.id
  loop
    begin
      perform public.office_lock_parcel(v_parcel);
    exception when serialization_failure then
      continue;
    end;
    update public.office_parcels p set state = 'return_waiting'
    where p.id = v_parcel and p.state in ('inspected', 'held') and public.office_parcel_dead(p);
  end loop;

  -- 10) 반송 주소 기한(office-workflow INV-W15, notifications INV-N22) — 주문에 이어진 반송 대기 상자 중 보낸 사람이 확인하지 않은 것.
  --  ① 반송 대기 + 720시간 → 처분 대상. 상자마다 상자 → 주문(몫) → 사무소 상자 줄 순으로 잠근 뒤 다시 본다 — 확인 함수와 같은 잠금이라 겹쳐도 하나만(INV-W12)
  for v_parcel in
    select p.id from public.office_parcels p
    where p.state = 'return_waiting' and p.return_confirmed_at is null and (p.box_id is not null or p.share_id is not null)
      and p.return_waiting_at <= now() - interval '720 hours'
      and (p_order_no is null
           or exists (select 1 from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id and o.order_no = p_order_no)
           or exists (select 1 from public.revgift_shares s where s.id = p.share_id and s.order_no = p_order_no))
    order by p.return_waiting_at, p.id
  loop
    begin
      v_p := public.office_lock_parcel(v_parcel);
    exception when serialization_failure then
      continue;
    end;
    if v_p.state <> 'return_waiting' or v_p.return_confirmed_at is not null or v_p.return_waiting_at > now() - interval '720 hours'
       or (v_p.box_id is null and v_p.share_id is null) then
      continue;
    end if;
    update public.office_parcels set state = 'dispose_due' where id = v_parcel;
    perform public.office_sync(v_parcel);
    v_dispose_due := v_dispose_due + 1;
  end loop;

  --  ② 반송 대기 + 168·336·600시간(7·14·25일) → 보낸 사람에게 차례마다 한 번. 600시간은 마감 안내(차례 3).
  --     2026-12-09 (notifications INV-N22): 상자마다가 아니라 같은 주문(역조공은 그 몫)에서 처분 날짜(반송 대기 + 720시간의 서울 날짜)가
  --     같은 상자끼리 한 줄이다. 줄 이름 = 주문(몫) + 처분 날짜 + 차례 — 두 번 돌려도, 같은 날짜의 상자가 차례에 늦게 닿아도 한 줄.
  --     지금 닿은 차례 하나만 넣는다. 이미 확인한 상자·처분 대상에는 가지 않는다(꺼낼 때도 다시 본다 — notification_claim).
  --     바꾸기 전에 상자마다 만든 줄이 그 차례에 이미 있는 상자는 빼고 묶는다 — 바꾸는 순간 같은 차례가 두 번 가지 않게. 세는 것은 이메일 줄(묶음 수)
  with due as (
    select o.id as order_id, case when o.id is null then p.share_id end as share_id,
           ((p.return_waiting_at + interval '720 hours') at time zone 'Asia/Seoul')::date as due_date,
           case when p.return_waiting_at <= now() - interval '600 hours' then 3
                when p.return_waiting_at <= now() - interval '336 hours' then 2 else 1 end as round,
           public.return_sender_of(p.id) as account_id, p.id as parcel_id
    from public.office_parcels p
    left join public.boxes b on b.id = p.box_id
    left join public.orders o on o.id = b.order_id
    left join public.revgift_shares s on s.id = p.share_id
    where p.state = 'return_waiting' and p.return_confirmed_at is null and (p.box_id is not null or p.share_id is not null)
      and p.return_waiting_at <= now() - interval '168 hours'
      and public.return_sender_of(p.id) is not null
      and (p_order_no is null or o.order_no = p_order_no or s.order_no = p_order_no)
  ), groups as (
    select distinct d.order_id, d.share_id, d.due_date, d.round, d.account_id
    from due d
    where not exists (select 1 from public.notification_outbox n
                      where n.kind = 'return_address_reminder' and n.parcel_id = d.parcel_id and n.round = d.round)
  ), sent as (
    insert into public.notification_outbox (kind, order_id, share_id, due_date, round, account_id, channel, event_at)
    select 'return_address_reminder', g.order_id, g.share_id, g.due_date, g.round, g.account_id, ch.channel, now()
    from groups g
    cross join (values ('email'), ('kakao')) as ch (channel)
    where ch.channel = 'email' or exists (select 1 from public.notification_kakao_templates t where t.kind = 'return_address_reminder')
    on conflict do nothing
    returning channel
  )
  select (count(*) filter (where channel = 'email'))::integer into v_return_reminders from sent;

  perform public.office_sync_order(o.id)
  from public.orders o
  where (p_order_no is null or o.order_no = p_order_no)
    and exists (select 1 from public.boxes b join public.office_parcels p on p.box_id = b.id where b.order_id = o.id and p.state = 'return_waiting');

  -- 2) 매칭 안 된 미확인 입고: 도착 + 720시간 — 보류 사유와 상관없이 같다(inbound-address-code INV-C6·C13, office-workflow INV-W6, 2026-10-21). 맨 뒤에 둔다 — 찾기 함수가 이 표를 상자·주문·사무소 상자 줄 다음에 잠근다(INV-W12)
  update public.office_unmatched
  set expired_at = now()
  where matched_parcel_id is null and expired_at is null and arrived_at <= now() - interval '720 hours'
    and p_order_no is null;
  get diagnostics v_unmatched = row_count;

  return jsonb_build_object('gifts', v_gifts, 'unmatched', v_unmatched, 'differences', v_differences, 'revgifts', v_revgifts,
                            'pending_gifts', v_pending_gifts, 'pending_revgifts', v_pending_revgifts, 'held', v_held, 'held_parcels', v_held_parcels,
                            'boxes_missing', v_boxes_missing, 'box_missing_alerts', v_box_missing_alerts, 'kept_closed', v_kept_closed,
                            'dispose_due', v_dispose_due, 'return_reminders', v_return_reminders,
                            'check_reminders', v_check_reminders, 'difference_reminders', v_difference_reminders);
end $function$;

-- ── 6. 꺼내기 — 승인한 크리에이터 이름·추가 금액·기한·처분 날짜 ─────

drop function if exists public.notification_claim(integer);
CREATE OR REPLACE FUNCTION public.notification_claim(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, kind text, channel text, round smallint, order_no text, nickname text, undelivered_reason text, must_deliver boolean, attempts integer, claimed_at timestamp with time zone, sender_name text, dispose_due_at timestamp with time zone, waiting_count integer, days_left integer, item_count integer, recipient_is_creator boolean, sender_count integer, amount_krw integer, due_at timestamp with time zone)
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
         dd.due_at
  from claimed c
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
