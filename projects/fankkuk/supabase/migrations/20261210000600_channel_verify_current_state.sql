-- 채널 인증 안내(INV-N26) — 「인증을 요청함」·「반려」를 지금 상태로 본다 (2026-12-10 코드 리뷰).
-- 스펙: docs/specs/notifications.md INV-N26 (2026-12-10 이력 줄). 시험: tests/integration/alert-channel-cleanup-db.integration.test.ts 「INV-N26」.
--
-- 바뀌는 것 — 안내 줄을 만들지 않거나(자동 처리 notification_enqueue_due) 꺼낼 때 건너뛰는(notification_claim) 조건만. 나머지는 20261210000100·20261210000400 그대로다.
--   전: 그 계정에 코드 받음·올림·승인·반려 신청이 하나라도 있으면 막았다 — 올리기 기한이 지난 옛 코드 신청이나, 한 번 반려됐던 기록만으로도 막혔다.
--   뒤: 막는 것은 셋 —
--     ① 살아 있는 신청(cv_is_live — 올림, 또는 기한 안의 코드 받음)이 있다(인증을 요청함)
--     ② 승인된 신청이 있다(인증됨 — 크리에이터의 인증 칸도 따로 본다)
--     ③ 그 계정의 가장 최근 신청이 반려다(지금 반려 상태). 반려 뒤 다시 요청했다가 거뒀거나 기한이 지났으면 막지 않는다.
--
-- 한쪽만 적용된 상태: 앱은 바뀌지 않는다. 이 파일이 없으면 전 규칙(더 많이 막는 쪽)이다. pii 는 건드리지 않는다. 다시 돌려도 결과가 같다.

create or replace function public.channel_verify_blocked(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.creator_verification_applications a
                 where a.account_id = p_account_id
                   and (public.cv_is_live(a.status, a.issued_at) or a.status = 'approved'))
      or coalesce((select a.status = 'rejected' from public.creator_verification_applications a
                   where a.account_id = p_account_id
                   order by a.issued_at desc, a.id desc limit 1), false)
$$;

revoke all on function public.channel_verify_blocked(uuid) from public, anon, authenticated, service_role;

-- ── 자동 처리 — 20261210000100 과 같고, 막는 조건만 위 함수로 ─────────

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
  -- 인증 요청(기한 안의 살아 있는 신청)·인증됨·지금 반려 상태면 만들지 않고(channel_verify_blocked), 꺼낼 때도 다시 본다(notification_claim). 메일만 — 카카오 줄은 만들지 않는다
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
  return v_windows + v_count + v_shares + v_verify;
end $function$;

-- ── 꺼내기 — 20261210000400 과 같고, 건너뛰는 조건만 위 함수로 ─────────
-- 돌려주는 칸은 그대로라 지우지 않고 바꾼다 — 실행 권한(앱 서버 키만)도 그대로.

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
