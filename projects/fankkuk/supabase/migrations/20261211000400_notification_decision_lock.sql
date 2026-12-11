-- 알림 보내는 순간의 판정 — 같은 사건의 두 통로가 둘 다 나가지 않게 (req-fankkuk-20261211-1 검토 지적)
-- 스펙: docs/specs/notification-preferences.md INV-NP2(S2g)·INV-NP4. 시험: tests/integration/notification-preferences-db.integration.test.ts
--
-- 무엇을 고치나
--   1) 20261211000200 의 판정은 다른 통로 줄이 「보냄」으로 끝났을 때만 막았다. 일꾼 둘이 같은 사건의 메일·카카오 줄을 함께 집은 채
--      회원이 받는 방법을 바꾸면 두 판정이 서로 다른 통로를 골라 둘 다 나갔다. 이제 판정은 사건(줄 이름에서 통로를 뺀 칸)마다
--      잠금을 걸고, 처음 고른 통로를 notification_event_picks 에 적는다. 같은 사건의 뒤 판정은 그 통로를 따른다.
--      끄기(스위치 끔·「알림 받지 않기」)는 지금처럼 판정 순간의 값이다 — 끄면 남은 줄은 건너뛴다. 건너뛴 판정은 통로를 적지 않는다.
--   2) K(카카오 줄이 있는가)에 「지금 그 종류의 카카오 템플릿이 있다」를 같이 건다. 줄을 만든 뒤 템플릿을 지우면 카카오 줄은 보낼 수 없어
--      끌 수 없는 알림이 아무 데도 가지 않았다. 역조공 출고(주문 없음)는 역조공 칸의 템플릿을 본다(줄을 만들 때와 같은 조건).
--   3) 설정 읽기의 kakao_template — 한 줄이 여러 종류를 묶으면(승인 요청·재알림·승인 대기 묶음, 결제 취소·차액 취소 등) 그 종류 전부에
--      템플릿이 있을 때만 참.
-- 남는 틈: 처음 고른 통로가 카카오인데 다른 줄이 건너뛴 뒤 템플릿을 지우면 그 카카오 줄은 보내지 못한다(템플릿 없음 오류 — 운영자 목록에 남는다).
-- pii 는 건드리지 않는다. 표는 if not exists, 함수는 다시 만들기 — 두 번 돌려도 같다. 줄을 지우거나 고치지 않는다.

begin;

-- 사건마다 처음 고른 통로. 판정한 줄을 가리킨다 — 발송 줄이 지워지면 같이 지워진다. 내부용(어느 키로도 직접 읽거나 쓸 수 없다)
create table if not exists public.notification_event_picks (
  outbox_id uuid primary key references public.notification_outbox (id) on delete cascade,
  channel text not null check (channel in ('email', 'kakao')),
  picked_at timestamptz not null default clock_timestamp()
);
alter table public.notification_event_picks enable row level security;
revoke all on public.notification_event_picks from public, anon, authenticated, service_role;

-- 그 줄의 종류·결제에 지금 카카오 템플릿이 있는가 — 카카오 줄을 만들 때와 같은 조건(역조공 출고는 역조공 칸)
create or replace function public.notification_kakao_template_ready(p_kind text, p_order_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.notification_kakao_templates t
    where t.kind = p_kind and (p_kind <> 'shipped' or p_order_id is not null or t.revgift_template_code is not null)
  );
$$;
revoke all on function public.notification_kakao_template_ready(text, uuid) from public, anon, authenticated;

-- 20261211000200 과 같고, kakao_template 만 「그 줄에 드는 종류 전부에 템플릿」으로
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
                   'return_address_reminder', 'status_digest', 'payment_done', 'gift_approved', 'inquiry_reply', 'channel_verify'
                 ]) as k (kind)
                 join lateral public.notification_kind_policy(k.kind) kp on true
                 where kp.item_key = c.item_key
                   and not exists (select 1 from public.notification_kakao_templates t where t.kind = k.kind)))
             order by c.sort_order)
      from public.notification_item_catalog() c
      left join public.notification_item_prefs i on i.account_id = p_account and i.item_key = c.item_key)
  );
$$;

-- 보내는 순간의 판정 (INV-NP2) — 20261211000200 의 규칙 ①②③ 그대로에 사건 잠금·처음 고른 통로·템플릿 조건을 더한다.
--   K = 같은 사건·같은 계정의 카카오 줄이 있고, 지금 그 종류의 카카오 템플릿이 있다.
--   끄기 판정(pref_off)은 판정 순간의 설정이다. 통로는 같은 사건에 적힌 처음 고른 통로가 있으면 그것, 없으면 지금 고른 것을 적는다.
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
    'notification_event:' || row(n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)::text, 0));

  if exists (
    select 1 from public.notification_outbox s
    where s.id <> n.id and s.channel <> n.channel and s.status = 'sent'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)
  ) then
    return 'other_channel_sent';
  end if;

  v_k := public.notification_kakao_template_ready(n.kind, n.order_id) and exists (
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

  -- 같은 사건에서 앞 판정이 고른 통로가 있으면 그것을 따른다(이 줄을 다시 판정할 때도)
  select e.channel into v_prev
  from public.notification_event_picks e
  join public.notification_outbox s on s.id = e.outbox_id
  where (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.round, s.account_id, s.digest_date)
        is not distinct from
        (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)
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
  return 'other_channel';
end $$;

revoke all on function public.notification_send_decision(uuid) from public, anon, authenticated;
grant execute on function public.notification_send_decision(uuid) to service_role;

commit;

notify pgrst, 'reload schema';
