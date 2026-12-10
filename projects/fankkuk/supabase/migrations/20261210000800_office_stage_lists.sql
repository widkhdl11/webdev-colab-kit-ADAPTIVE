-- 작업대 단계별 목록 · 대표의 스캔 없이 넘기기 · 단계 변경 이력 (2026-12-10, 요청 req-fankkuk-20261210-1, 카드 fankkuk-20261210-3-d1).
-- 스펙: docs/specs/office-workflow.md INV-W1(보강)·INV-W17·INV-W18, S17~S18f.
--
-- 바뀌는 것 — 표·함수·트리거를 더하기만 한다. 기존 표의 줄·제약·트리거와 기존 함수는 그대로다.
--   1) 단계 변경 이력 표 office_state_changes — 추가만(수정·삭제는 트리거가 거부), 화면·API 직접 권한 없음.
--   2) 상자 표의 상태가 바뀌는 순간 같은 처리에서 이력 줄을 넣는 트리거 — 어느 전환 함수로 바뀌었든 빠지지 않는다.
--      방법: 'manual'(대표의 스캔 없이 넘기기 함수 안) · 'input'(로그인한 운영자의 처리) · 'auto'(예약 작업·팬·크리에이터의 처리).
--      스캔 없이 넘기기 함수는 처리 안에서만 사는 설정(set_config(..., true))으로 표시한다 — 처리가 끝나면 사라지고,
--      앱 경로로 이 설정을 바꿀 길은 없다(PostgREST 는 pg_catalog 함수를 내놓지 않는다).
--   3) office_advance_without_scan(QR, 단계, 운송장 번호) — 대표만. 라벨 부착 확인·검수 완료·출고 확정 셋.
--      검수 완료·출고 확정은 기존 전환 함수(office_scan_inspect·office_confirm_shipment)를 그대로 부른다 — 조건·잠금·알림이 같다.
--      라벨 부착 확인만 「직전에 이 작업자가 출력한 라벨」 조건(스캔으로 실물을 대조하는 조건)이 빠진다 — 같은 잠금(office_lock_qr)·같은 상태 확인 뒤
--      그 상자의 부착 대기 칸을 누구 것이든 지우고(입고한 직원의 다음 입고가 풀린다) 같은 갱신·주문 상태 맞추기를 한다.
--   4) admin_work_stage_list(단계, 건너뛸 줄 수) — 운영자만. 100줄씩, 전체 건수를 줄마다 같이 준다(말없이 잘리지 않음).
--      단계: inbound(아직 안 온 상자, 결제 시각) · inspect(입고 완료·부착 확인·크리에이터 확인 대기) ·
--            outbound_ready / outbound_waiting(검수 완료·송장 출력 가운데 지금 나갈 수 있는 것 / 없는 것).
--      단계에 든 시각 = 이력의 마지막 그 상태 줄, 없으면(이 파일 전 변화) 상자 줄의 단계 시각 칸.
--   5) admin_work_parcel_brief(QR) — 운영자만. 확인창에 보일 상자 번호·크리에이터·물품.
-- 실명·주소·전화번호 칸은 어디에도 없다(INV-W7).
--
-- 한쪽만 적용된 상태: 이 파일이 먼저 적용되고 앱이 늦으면 이력만 쌓이고 화면은 그대로다. 앱이 먼저 배포되면 목록 읽기가 실패해 작업대의 목록 자리에
-- 오류 문구가 뜨고, 스캔 작업은 그대로 된다. pii 는 건드리지 않는다.

-- ── 1) 이력 표 ──
create table public.office_state_changes (
  id bigint generated always as identity primary key,
  -- 상자 줄이 지워져도(주문 삭제 연쇄) 이력이 그 삭제를 막지 않게 외래 키를 두지 않는다
  parcel_id uuid not null,
  from_state public.office_state,
  to_state public.office_state not null,
  actor uuid,
  method text not null check (method in ('input', 'manual', 'auto')),
  at timestamptz not null default now()
);
create index office_state_changes_parcel_idx on public.office_state_changes (parcel_id, at desc, id desc);
alter table public.office_state_changes enable row level security;
revoke all on public.office_state_changes from anon, authenticated;

create trigger office_state_changes_no_update before update on public.office_state_changes
  for each row execute function public.append_only_log();
create trigger office_state_changes_no_delete before delete on public.office_state_changes
  for each row execute function public.append_only_log();

-- ── 2) 상태가 바뀌는 순간 이력 한 줄 ──
create or replace function public.office_parcels_log_state()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_method text;
begin
  if tg_op = 'INSERT' then
    if new.state = 'awaiting' then
      return null; -- 줄이 생긴 것일 뿐 단계가 바뀐 것은 아니다
    end if;
  elsif old.state is not distinct from new.state then
    return null;
  end if;
  v_method := case
    when current_setting('fankkuk.office_method', true) = 'manual' then 'manual'
    when coalesce(public.is_operator(), false) then 'input'
    else 'auto'
  end;
  insert into public.office_state_changes (parcel_id, from_state, to_state, actor, method)
  values (new.id, case when tg_op = 'UPDATE' then old.state end, new.state, auth.uid(), v_method);
  return null;
end $$;
revoke all on function public.office_parcels_log_state() from public, anon, authenticated;

create trigger office_parcels_log_state after insert or update of state on public.office_parcels
  for each row execute function public.office_parcels_log_state();

-- ── 3) 대표의 스캔 없이 넘기기 ──
create or replace function public.office_advance_without_scan(p_qr text, p_step text, p_waybill text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.office_parcels;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception '대표만 스캔 없이 넘긴다' using errcode = '42501';
  end if;
  if p_step is null or p_step not in ('label', 'inspect', 'ship') then
    raise exception '넘길 수 있는 단계가 아니다' using errcode = '22023';
  end if;
  perform set_config('fankkuk.office_method', 'manual', true);

  if p_step = 'inspect' then
    return public.office_scan_inspect(p_qr);
  elsif p_step = 'ship' then
    perform public.office_confirm_shipment(p_qr, p_waybill);
    return 'shipped';
  end if;

  -- 라벨 부착 확인 — office_confirm_label 과 같은 잠금·상태 확인·갱신. 「직전에 이 작업자가 출력한 라벨」만 빠진다.
  v := public.office_lock_qr(p_qr);
  if v.state <> 'received' then
    raise exception '지금 단계에서 할 수 없다' using errcode = '55000';
  end if;
  delete from public.office_label_pending where parcel_id = v.id;
  update public.office_parcels set state = 'labeled', labeled_at = now() where id = v.id;
  perform public.office_sync(v.id);
  return 'labeled';
end $$;
revoke all on function public.office_advance_without_scan(text, text, text) from public, anon;
grant execute on function public.office_advance_without_scan(text, text, text) to authenticated;

-- ── 4) 단계별 목록 ──
create or replace function public.admin_work_stage_list(p_stage text, p_offset integer default 0)
returns table (qr text, kind text, order_no text, sender_nickname text, receiver_name text, tier text, item text,
               state text, next_step text, entered_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_operator(), false) then
    raise exception '운영자만 읽는다' using errcode = '42501';
  end if;
  if p_stage is null or p_stage not in ('inbound', 'inspect', 'outbound_ready', 'outbound_waiting') then
    raise exception '단계 값이 아니다' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 then
    raise exception '건너뛸 줄 수가 아니다' using errcode = '22023';
  end if;
  return query
  with units as (
    -- 들어온 상자 목록(admin_office_parcels)과 같은 상자 고르기
    select p as parcel, 'gift'::text as kind,
           o.order_no || case when (select count(*) from public.boxes x where x.order_id = o.id) > 1 then '-' || b.seq else '' end as order_no,
           f.nickname as sender, c.name as receiver, b.declared_tier::text as tier, o.item_kind as item, o.registered_at as paid_at
    from public.boxes b
    join public.orders o on o.id = b.order_id
    join public.profiles f on f.id = o.fan_id
    join public.creators c on c.id = o.creator_id
    left join public.office_parcels p on p.box_id = b.id
    where b.missing_at is null
      and ((p.id is not null and (p.state <> 'awaiting' or not public.office_parcel_dead(p))) or o.status = 'registered')
    union all
    select p, 'revgift', s.order_no, c.name, f.nickname, s.tier::text, null::text, d.settled_at
    from public.revgift_shares s
    join public.revgift_sends d on d.id = s.send_id and d.status = 'done'
    join public.creators c on c.id = d.creator_id
    join public.profiles f on f.id = s.fan_id
    left join public.office_parcels p on p.share_id = s.id
    where (p.id is not null and (p.state <> 'awaiting' or not public.office_parcel_dead(p)))
       or (s.cancelled_at is null and s.reply in ('waiting', 'accepted'))
  ),
  rows_ as (
    select (u.parcel).qr_code as r_qr, u.kind as r_kind, u.order_no as r_order_no, u.sender as r_sender, u.receiver as r_receiver,
           u.tier as r_tier, u.item as r_item,
           coalesce((u.parcel).state::text, 'no_waybill') as r_state,
           public.office_next_step(u.parcel, u.kind) as r_next,
           case
             when (u.parcel).id is null or (u.parcel).state = 'awaiting' then u.paid_at
             else coalesce(
               (select max(h.at) from public.office_state_changes h where h.parcel_id = (u.parcel).id and h.to_state = (u.parcel).state),
               case (u.parcel).state
                 when 'received' then (u.parcel).received_at
                 when 'labeled' then (u.parcel).labeled_at
                 when 'held' then (u.parcel).inspected_at
                 when 'inspected' then (u.parcel).inspected_at
                 when 'label_printed' then (u.parcel).printed_at
               end)
           end as r_at
    from units u
  ),
  picked as (
    select r.* from rows_ r
    where case p_stage
      when 'inbound' then r.r_state in ('no_waybill', 'awaiting')
      when 'inspect' then r.r_state in ('received', 'labeled', 'held')
      when 'outbound_ready' then r.r_state in ('inspected', 'label_printed') and r.r_next in ('print_label', 'enter_waybill', 'confirm_shipment')
      else r.r_state in ('inspected', 'label_printed') and r.r_next not in ('print_label', 'enter_waybill', 'confirm_shipment')
    end
  )
  select k.r_qr, k.r_kind, k.r_order_no, k.r_sender, k.r_receiver, k.r_tier, k.r_item, k.r_state, k.r_next, k.r_at,
         count(*) over ()
  from picked k
  order by k.r_at asc nulls last, k.r_order_no, k.r_qr
  limit 100 offset p_offset;
end $$;
revoke all on function public.admin_work_stage_list(text, integer) from public, anon;
grant execute on function public.admin_work_stage_list(text, integer) to authenticated;

-- ── 5) 확인창의 상자 요약 ──
create or replace function public.admin_work_parcel_brief(p_qr text)
returns table (qr text, kind text, order_no text, receiver_name text, item text, state text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_operator(), false) then
    raise exception '운영자만 읽는다' using errcode = '42501';
  end if;
  return query
  select p.qr_code,
         case when p.box_id is not null then 'gift' else 'revgift' end,
         coalesce(
           (select o.order_no || case when (select count(*) from public.boxes x where x.order_id = o.id) > 1 then '-' || b.seq else '' end
            from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id),
           (select s.order_no from public.revgift_shares s where s.id = p.share_id)),
         coalesce(
           (select c.name from public.boxes b join public.orders o on o.id = b.order_id join public.creators c on c.id = o.creator_id where b.id = p.box_id),
           (select c.name from public.revgift_shares s join public.revgift_sends d on d.id = s.send_id join public.creators c on c.id = d.creator_id where s.id = p.share_id)),
         (select o.item_kind from public.boxes b join public.orders o on o.id = b.order_id where b.id = p.box_id),
         p.state::text
  from public.office_parcels p
  where p.qr_code = p_qr;
end $$;
revoke all on function public.admin_work_parcel_brief(text) from public, anon;
grant execute on function public.admin_work_parcel_brief(text) to authenticated;
