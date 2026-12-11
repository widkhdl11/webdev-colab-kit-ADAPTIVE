-- 택배사 연결 전 팬 선물 주문의 배송 칸 — 출고 순간 배송 중, 대표만 배송 완료·되돌리기 (2026-12-11 사용자 결정, 카드 fankkuk-20261211-5-d1).
-- 스펙: docs/specs/delivery-status.md INV-DS1(보강)·INV-DS2(보강)·INV-DS15, S15~S15e.
--
-- 바뀌는 것 — 표·함수·트리거를 더하고, 이미 출고된 주문의 빈 배송 칸 하나를 채운다. 기존 표의 제약·트리거와 기존 함수는 그대로다.
--   1) 기록 표 order_delivery_changes — 대표가 배송 칸을 바꿀 때마다 한 줄(주문·바꾸기 전·바꾼 값·누가·언제). 추가만(수정·삭제는 트리거가 거부),
--      화면·API 직접 권한 없음. 주문 줄이 지워져도(5년 보관 뒤 삭제 연쇄) 이력이 그 삭제를 막지 않게 외래 키를 두지 않는다(office_state_changes 와 같다).
--   2) 주문 상태가 출고(shipped)로 바뀌는 순간 같은 처리에서 배송 칸을 배송 중(in_transit)으로 — 설정값이 estimate 이고 칸이 비어 있을 때만.
--      출고로 넣는(insert) 길은 앱에 없어 갱신에만 건다. webhook 이면 택배사 상태(delivery_project)가 채운다.
--   3) 이미 출고됐고 배송 칸이 빈 주문을 배송 중으로 채운다 — estimate 일 때만, 배송 칸만. 다시 돌려도 결과가 같다(빈 칸만 고른다).
--   4) admin_set_order_delivery(주문번호, 바꿀 값) — 대표만. estimate · 출고된 주문 · 배송 완료/배송 중 둘만. 주문 줄을 잠근 뒤 설정값을 읽는다
--      (웹훅 반영 delivery_project 도 같은 줄을 잠근다). 같은 값이면 아무것도 하지 않는다(false). 알림 줄은 만들지 않는다(notifications INV-N12).
--      되돌리면 받은 날짜는 기존 트리거 orders_delivered_at 이 비운다.
--   5) admin_order_deliveries(주문번호 배열, 500개까지) — 운영자만(아니면 빈 결과). 넘긴 주문 가운데 출고된 주문의 배송 칸·받은 날짜만.
--      운영자 목록(화면에 나온 주문번호)·상세(한 개)가 같이 쓴다. 한도 없이 전부 읽는 길은 두지 않는다.
--   6) my_received_boxes() 다시 정의 — 20261109000010 본문 그대로에 주문의 배송 칸(delivery)만 더한다. 크리에이터 「받은 선물」이 대표의 배송 완료를
--      도착으로 보이게(INV-DS2·DS15). 돌려주는 꼴이 바뀌어 지우고 다시 만든다.
-- 주소·실명·전화번호 칸은 어디에도 없다.
--
-- 한쪽만 적용된 상태: 이 파일이 먼저 적용되고 앱이 늦으면 출고 순간 배송 중이 되어 팬·크리에이터 화면이 배송 중으로 보이고(결정대로), 운영자 화면에는
-- 버튼이 아직 없다. 또 6) 의 칸이 하나 늘어 배포 전 앱의 크리에이터 「받은 선물」 읽기가 꼴 검사에서 실패한다(앱 배포까지) — 앱과 같이 내보낸다.
-- 앱이 먼저 배포되면 운영자 주문 목록·상세가 배송 칸 읽기에 실패한다 — 화면은 그 읽기를 빼고(출고로) 그리고, 버튼은 눌러도 거부된다.
-- 「받은 선물」은 배송 칸이 없어도 읽는다(칸이 빠지면 없음으로 본다).
-- pii 는 건드리지 않는다. 주의: 이 파일을 적용하면 3) 이 운영 DB 의 출고된 주문(estimate)을 배송 중으로 바꾼다 — 결정이 정한 동작이다.

-- ── 1) 기록 표 ──
create table public.order_delivery_changes (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  from_delivery text check (from_delivery in ('in_transit', 'delivered')),
  to_delivery text not null check (to_delivery in ('in_transit', 'delivered')),
  actor uuid,
  at timestamptz not null default now()
);
create index order_delivery_changes_order_idx on public.order_delivery_changes (order_id, at desc, id desc);
alter table public.order_delivery_changes enable row level security;
revoke all on public.order_delivery_changes from anon, authenticated;

create trigger order_delivery_changes_no_update before update on public.order_delivery_changes
  for each row execute function public.append_only_log();
create trigger order_delivery_changes_no_delete before delete on public.order_delivery_changes
  for each row execute function public.append_only_log();

-- ── 2) 출고 순간 배송 중 ──
create or replace function public.orders_ship_in_transit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.delivery is null and public.delivery_status_source() = 'estimate' then
    new.delivery := 'in_transit';
  end if;
  return new;
end $$;
revoke all on function public.orders_ship_in_transit() from public, anon, authenticated;

create trigger orders_ship_in_transit before update of status on public.orders
  for each row when (new.status = 'shipped' and old.status is distinct from 'shipped')
  execute function public.orders_ship_in_transit();

-- ── 3) 이미 출고된 주문의 빈 칸 ──
update public.orders o set delivery = 'in_transit'
where o.status = 'shipped' and o.delivery is null and public.delivery_status_source() = 'estimate';

-- ── 4) 대표의 배송 완료·되돌리기 ──
create or replace function public.admin_set_order_delivery(p_order_no text, p_to text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v public.orders;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception '대표만 배송 상태를 바꾼다' using errcode = '42501';
  end if;
  if p_to is null or p_to not in ('in_transit', 'delivered') then
    raise exception '바꿀 수 있는 배송 상태가 아니다' using errcode = '22023';
  end if;
  -- 웹훅 반영(delivery_project)과 같은 줄을 잠근다. 설정값은 잠근 뒤 읽는다 — 기다리는 동안 바뀐 설정으로 판정한다
  select * into v from public.orders o where o.order_no = p_order_no for update;
  if not found then
    raise exception '없는 주문이다' using errcode = 'P0002';
  end if;
  -- 설정 줄도 공유 잠금으로 읽는다 — 이 거래가 끝나기 전에 webhook 으로 넘어가는 변경과 엇갈리지 않게
  perform 1 from public.delivery_settings for share;
  if public.delivery_status_source() <> 'estimate' then
    raise exception '택배사 연결 뒤에는 택배사 상태만 배송 칸을 쓴다' using errcode = '55000';
  end if;
  if v.status <> 'shipped' then
    raise exception '출고된 주문만 배송 상태를 바꾼다' using errcode = '55000';
  end if;
  if v.delivery is not distinct from p_to then
    return false;
  end if;
  update public.orders set delivery = p_to where id = v.id;
  insert into public.order_delivery_changes (order_id, from_delivery, to_delivery, actor)
  values (v.id, v.delivery, p_to, auth.uid());
  return true;
end $$;
revoke all on function public.admin_set_order_delivery(text, text) from public, anon;
grant execute on function public.admin_set_order_delivery(text, text) to authenticated;

-- ── 5) 운영자 읽기 ──
create or replace function public.admin_order_deliveries(p_order_nos text[])
returns table (order_no text, delivery text, delivered_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_order_nos is null or cardinality(p_order_nos) > 500 then
    raise exception '주문번호는 500개까지 넘긴다' using errcode = '22023';
  end if;
  return query
    select o.order_no, o.delivery, o.delivered_at
    from public.orders o
    where coalesce(public.is_operator(), false)
      and o.order_no = any (p_order_nos)
      and o.status = 'shipped' and o.delivery is not null;
end $$;
revoke all on function public.admin_order_deliveries(text[]) from public, anon;
grant execute on function public.admin_order_deliveries(text[]) to authenticated;

-- ── 6) 크리에이터가 받은 상자 — 주문의 배송 칸을 더한다 ──
drop function if exists public.my_received_boxes();
create or replace function public.my_received_boxes()
returns table (box_id uuid, order_no text, box_seq integer, box_count integer, sender_nickname text, item_category text, item_kind text,
               shipped_on date, received_on date, reply_state text, phrase text, line text, replied_on date, carrier text, delivery text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, o.order_no, b.seq::integer,
         (select count(*)::integer from public.boxes x where x.order_id = o.id),
         f.nickname, o.item_category, o.item_kind,
         public.receiving_today_at(p.shipped_at),
         public.receiving_today_at(r.received_at),
         case when r.box_id is null then 'none'
              when r.deleted_at is not null then 'deleted'
              when r.phrase is not null then 'replied'
              else 'confirmed' end,
         r.phrase, r.line,
         case when r.deleted_at is null then public.receiving_today_at(r.replied_at) end,
         (select t.carrier_state from public.delivery_trackings t where t.parcel_id = p.id order by t.created_at desc limit 1),
         o.delivery
  from public.office_parcels p
  join public.boxes b on b.id = p.box_id
  join public.orders o on o.id = b.order_id
  join public.creators c on c.id = o.creator_id
  join public.profiles me on me.id = c.profile_id and me.role = 'creator'
  join public.profiles f on f.id = o.fan_id
  left join public.gift_replies r on r.box_id = b.id
  where c.profile_id = auth.uid() and p.state = 'shipped'
  order by p.shipped_at desc, o.order_no, b.seq
  limit 200;
$$;
revoke all on function public.my_received_boxes() from public, anon;
grant execute on function public.my_received_boxes() to authenticated;
