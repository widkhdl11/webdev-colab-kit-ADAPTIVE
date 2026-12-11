-- 알림톡이 솔라피에 접수되기 전에 멈추면 같은 사건을 이메일로 (req-fankkuk-20261212-1)
-- 스펙: docs/specs/notification-preferences.md INV-NP5(S5~S5f). 시험: tests/integration/notification-preferences-db.integration.test.ts
--
-- 무엇을 고치나
--   1) 보내는 순간의 판정(notification_send_decision) — 20261211000400 과 같고 끝만 다르다. 사건이 카카오로 정해졌는데 판정하는 줄이 메일 줄이면
--      같은 사건의 카카오 줄을 본다: 아직 대기·보내는 중이면 「wait」(기다림), 솔라피 접수 전에 멈췄으면 「fallback」(이 메일 줄을 보냄),
--      그 밖이면 지금처럼 「other_channel」. 멈춘 이유: 건너뜀 중 no_contact · alimtalk_unavailable · body_unavailable · template_missing,
--      그리고 다시 시도가 끝내 실패(failed — 오류는 모두 접수 전이다. 접수되면 보냄이다). 끄기 판정(pref_off)은 그 앞에서 판정 순간의 값으로 본다.
--   2) 끝내기(notification_finish) — 20261006000011 과 같고 결과 둘을 더한다.
--      wait: 보내는 중 → 대기, 2분 뒤 다시 꺼냄, 시도 횟수는 그대로(보내지 않았다). 사건 뒤 24시간이 지나면 꺼내기가 「기한 지남」 실패로 끝낸다.
--      failed: 다시 시도하지 않고 바로 실패(대신 보낼 메일 주소도 없을 때 — 운영자 실패 목록에 보인다).
-- 한 통: 메일 줄은 카카오 줄이 끝난(보냄·건너뜀·실패) 뒤에만 보낸다. 끝난 줄은 상태를 바꿀 수 없으므로(줄 지킴 트리거) 메일을 보낸 뒤 카카오가 보냄이 되는 일은 없다.
-- 남는 틈: 솔라피가 받았는데 응답이 끊겨 실패로 기록되면 메일도 간다(스펙 INV-NP5 「남는 틈」).
-- pii·줄은 건드리지 않는다. 함수 다시 만들기만 — 두 번 돌려도 같다.

begin;

-- 보내는 순간의 판정 (INV-NP2 · INV-NP5)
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

  -- INV-NP5 (2026-12-12): 이 사건이 카카오로 정해졌는데 이 줄이 메일 줄이면, 같은 사건의 카카오 줄이 어떻게 됐는지 본다.
  --   아직 끝나지 않음(대기·보내는 중) → 기다림. 솔라피 접수 전에 멈춤(건너뜀 중 멈춘 이유 · 다시 시도 끝 실패) → 이 메일 줄을 보낸다(대신 보냄).
  --   보냄은 위의 other_channel_sent 가 이미 막았다. 그 밖의 건너뜀(끔·다른 통로·그 사이 닫힌 사건)은 지금처럼 건너뜀.
  if n.channel = 'email' and v_pick = 'kakao' then
    select s.status, s.error_code into v_kakao_status, v_kakao_code
    from public.notification_outbox s
    where s.channel = 'kakao'
      and (s.kind, s.order_id, s.approval_request_id, s.parcel_id, s.unmatched_id, s.share_id, s.inquiry_id, s.due_date, s.ship_batch_id, s.round, s.account_id, s.digest_date)
          is not distinct from
          (n.kind, n.order_id, n.approval_request_id, n.parcel_id, n.unmatched_id, n.share_id, n.inquiry_id, n.due_date, n.ship_batch_id, n.round, n.account_id, n.digest_date)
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

-- 끝내기: 꺼낸 시각이 같을 때만. 결과 sent · skipped · error 에 wait(기다림)·failed(바로 실패)를 더한다(INV-NP5)
create or replace function public.notification_finish(
  p_id uuid,
  p_claimed_at timestamptz,
  p_outcome text,
  p_provider_message_id text default null,
  p_error_code text default null,
  p_fake boolean default false
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.notification_outbox;
begin
  select * into v from public.notification_outbox n where n.id = p_id for update;
  if v.id is null or v.status <> 'sending' then
    raise exception '보내는 중인 줄이 아니다' using errcode = '55000';
  end if;
  -- 다른 일꾼이 다시 꺼낸 줄이면 이 결과는 받지 않는다
  if p_claimed_at is null or v.claimed_at is distinct from p_claimed_at then
    raise exception '다른 일꾼이 다시 꺼낸 줄이다' using errcode = '55000';
  end if;
  if p_outcome = 'sent' then
    -- INV-N11: 가짜 표시를 받지 않는 DB 에서 가짜 통로로 「보냄」은 실제로 안 간 것이다 — 이번 시도 실패로
    if coalesce(p_fake, false) and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_notifications') then
      return public.notification_retry_or_fail(v, 'fake_rejected');
    end if;
    update public.notification_outbox
    set status = 'sent', provider_message_id = p_provider_message_id, fake = coalesce(p_fake, false),
        claimed_at = null, finished_at = now(), error_code = null
    where id = p_id;
    return 'sent';
  elsif p_outcome = 'skipped' then
    if p_error_code is null then
      raise exception '건너뛴 이유 코드가 없다' using errcode = '22023';
    end if;
    update public.notification_outbox
    set status = 'skipped', error_code = p_error_code, claimed_at = null, finished_at = now()
    where id = p_id;
    return 'skipped';
  elsif p_outcome = 'error' then
    if p_error_code is null then
      raise exception '오류 코드가 없다' using errcode = '22023';
    end if;
    return public.notification_retry_or_fail(v, p_error_code);
  elsif p_outcome = 'wait' then
    -- INV-NP5: 같은 사건의 카카오 줄이 아직 끝나지 않았다 — 보내지 않았으니 시도 횟수는 그대로, 2분 뒤 다시 판정
    update public.notification_outbox
    set status = 'pending', error_code = 'waiting_kakao', claimed_at = null, next_attempt_at = now() + interval '2 minutes'
    where id = p_id;
    return 'pending';
  elsif p_outcome = 'failed' then
    if p_error_code is null then
      raise exception '실패 이유 코드가 없다' using errcode = '22023';
    end if;
    update public.notification_outbox
    set status = 'failed', error_code = p_error_code, claimed_at = null, finished_at = now()
    where id = p_id;
    return 'failed';
  end if;
  raise exception '끝내기 결과는 sent · skipped · error · wait · failed 중 하나' using errcode = '22023';
end $$;

revoke all on function public.notification_finish(uuid, timestamptz, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.notification_finish(uuid, timestamptz, text, text, text, boolean) to service_role;

commit;
