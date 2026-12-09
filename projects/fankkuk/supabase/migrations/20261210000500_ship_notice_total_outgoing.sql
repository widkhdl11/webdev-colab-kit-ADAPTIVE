-- 출고 알림의 「전체 상자 수」는 나갈 상자만 (2026-12-10 코드 리뷰 — 사용자 결정).
-- 스펙: docs/specs/notification-batching.md INV-NB6 ③ (2026-12-10 이력 줄). 시험: tests/integration/ship-notice-batches-db.integration.test.ts 「전체 상자 수」.
--
-- 바뀌는 것 — 묶음 닫기(ship_batch_close)가 세는 결제 전체 상자 수만. 이번 묶음 상자 수·줄·하루 묶음 소식·잠금은 20261210000400 그대로다.
--   전체 상자 수 = 그 결제에서 이미 출고됐거나 앞으로 출고될 상자(사이트가 확인한 사실만).
--   이미 출고됨: 발송 묶음에 든 상자(송장 출력됨), 또는 사무실 상자가 출고 단계(송장 출력·출고)이거나 출고 시각이 있는 상자.
--   이 둘이 아니면서 아래에 해당하면 뺀다 —
--     팬 선물: 미도착으로 닫힌 상자(missing_at) · 보낸 사람에게 돌려보내기로 한 상자(반송 대기·반송 송장 출력·반송됨) · 처분으로 넘어간 상자(처분 대기·처분됨·경찰 인계).
--     역조공: 받지 않음(declined) · 기한 지남(expired) · 취소된 몫(cancelled_at) · 반송·처분된 몫(returned_at · disposed_at, 사무실 상자의 반송·처분 단계).
--   보류(held·tracker_held·report_held)처럼 아직 결론이 나지 않은 상자는 센다 — 나가지 않는다고 확인된 것이 아니다.
--   반송 상자는 이 결제에서 크리에이터에게 출고되지 않는 상자라 뺀다. 이미 출고된 상자가 나중에 돌아와도 출고된 사실은 그대로라 센다.
--   이번 묶음 상자 수보다 작아지지 않는다(지금처럼 greatest).
--
-- 한쪽만 적용된 상태: 이 파일이 없으면 전체 상자 수에 나가지 않을 상자가 들어갈 뿐이다(20261210000400 규칙). 앱은 바뀌지 않는다.
-- pii 는 건드리지 않는다. 다시 돌려도 결과가 같다(함수 다시 만들기뿐).

create or replace function public.ship_batch_outgoing_total(p_order_id uuid, p_send_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_order_id is not null then (
      select count(*)::integer
      from public.boxes x
      left join public.office_parcels p on p.box_id = x.id
      where x.order_id = p_order_id
        and (
          exists (select 1 from public.ship_notice_batch_parcels bp where bp.parcel_id = p.id)
          or p.state in ('label_printed', 'shipped') or p.shipped_at is not null
          or (x.missing_at is null
              and coalesce(p.state::text, '') not in ('return_waiting', 'return_printed', 'returned', 'dispose_due', 'disposed', 'police_handed'))
        )
    )
    else (
      select count(*)::integer
      from public.revgift_shares s
      left join public.office_parcels p on p.share_id = s.id
      where s.send_id = p_send_id
        and (
          exists (select 1 from public.ship_notice_batch_parcels bp where bp.parcel_id = p.id)
          or s.shipped_at is not null or p.state in ('label_printed', 'shipped') or p.shipped_at is not null
          or (s.reply not in ('declined', 'expired') and s.cancelled_at is null and s.returned_at is null and s.disposed_at is null
              and coalesce(p.state::text, '') not in ('return_waiting', 'return_printed', 'returned', 'dispose_due', 'disposed', 'police_handed'))
        )
    )
  end
$$;

revoke all on function public.ship_batch_outgoing_total(uuid, uuid) from public, anon, authenticated, service_role;

-- 20261210000400 과 같고, 전체 상자 수만 위 함수로 센다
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
