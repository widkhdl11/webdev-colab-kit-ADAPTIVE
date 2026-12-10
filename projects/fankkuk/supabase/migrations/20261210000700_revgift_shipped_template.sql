-- 출고 알림톡 — 크리에이터가 보낸 선물(역조공)은 따로 승인받은 템플릿으로만 (2026-12-10 사용자 결정, DECISIONS 「2026-12-10 출고 알림톡 템플릿」).
-- 스펙: docs/specs/notifications.md INV-N7 (2026-12-10 이력 줄). 시험: tests/integration/ship-notice-batches-db.integration.test.ts 「출고 알림톡 템플릿」.
--
-- 바뀌는 것:
--   1) 카카오 템플릿 설정 표에 역조공 출고용 템플릿 코드 칸(revgift_template_code) — 출고(shipped) 줄에만.
--      출고의 template_code 는 팬용 「배송 시작」 템플릿(버튼 /gifts/#{주문번호})이라 크리에이터에게 쓰면 버튼이 틀린 곳으로 간다.
--   2) 묶음 닫기(ship_batch_close)가 카카오 줄을 만드는 조건 — 팬 선물은 지금처럼 출고 template_code 가 있을 때,
--      역조공은 revgift_template_code 가 있을 때만. 없으면 카카오 줄이 없다(템플릿 없는 종류와 같은 길: 이메일 줄만, 문자 대신 보내기도 없다).
--      출고는 꼭 가는 알림이 아니라 메일은 지금처럼 이메일 칸을 따른다 — 이 파일은 메일 규칙을 바꾸지 않는다.
--   나머지(전체 상자 수·묶음 소식·잠금)는 20261210000500 그대로다.
--
-- 한쪽만 적용된 상태: 이 파일만 있고 앱이 옛것이면 역조공 카카오 줄이 생기지 않을 뿐이다(옛 앱은 역조공 출고 알림톡 변수를 만들지 못해 어차피 건너뛰었다).
--   앱만 새것이고 이 파일이 없으면 앱이 칸을 읽다 실패해 발송 전체가 멈춘다 — 이 파일을 앱 배포 전에 적용한다.
-- pii 는 건드리지 않는다. 다시 돌려도 결과가 같다(칸 추가는 if not exists, 함수 다시 만들기).

alter table public.notification_kakao_templates add column if not exists revgift_template_code text;
alter table public.notification_kakao_templates drop constraint if exists notification_kakao_templates_revgift_check;
alter table public.notification_kakao_templates add constraint notification_kakao_templates_revgift_check check (
  revgift_template_code is null or (kind = 'shipped' and revgift_template_code ~ '^[A-Za-z0-9_-]{1,64}$')
);

-- 20261210000500 과 같고, 카카오 줄 조건만 결제 종류로 나눈다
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
       -- INV-N7 (2026-12-10): 팬 선물은 출고 템플릿, 역조공은 역조공 칸의 템플릿이 있어야 카카오 줄
       or exists (
         select 1 from public.notification_kakao_templates t
         where t.kind = 'shipped' and (b.order_id is not null or t.revgift_template_code is not null)
       )
    on conflict do nothing;
  else
    insert into public.notification_digest_items (account_id, kind, order_id, ship_batch_id, event_at)
    values (v_account, 'shipped', b.order_id, b.id, now())
    on conflict do nothing;
  end if;
  return 1;
end $$;

revoke all on function public.ship_batch_close(uuid) from public, anon, authenticated, service_role;
