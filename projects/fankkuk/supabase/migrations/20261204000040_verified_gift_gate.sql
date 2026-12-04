-- 채널 인증 전 크리에이터에게 가는 새 선물 등록을 거부한다 (docs/specs/creator-verification.md INV-V22 — 2026-12-04 다시 씀 · INV-V24 · INV-V10).
--
-- 왜: 12-03(20261203000020)에 확인 전 크리에이터를 공개하면서 선물 등록의 확인됨 조건도 같이 뺐다. 12-04 사용자 결정으로 확인됨은
--   「보이게 하는 조건」이 아니라 「선물을 받는 조건」이 됐다 — 채널 주인인지 확인되지 않은 계정(사칭일 수 있다)이 팬의 선물을 받지 않게.
--   찾기·공개 페이지·팔로우는 그대로 열려 있다(그 함수들은 건드리지 않는다).
--
-- 무엇을 바꾸나
--   register_order — 20261203000020 의 정의를 그대로 옮기고 한 군데만 더했다: 받는 크리에이터 행을 공유 잠금(for share)으로 잡은 뒤
--   존재·제재 확인 → 확인됨 확인(아니면 FKV22 「채널 인증 전」) → 이사 중(FKV10) 순서. 팬 → 크리에이터와 크리에이터 → 크리에이터가 같은 함수다.
--   앱 서버는 같은 판정을 먼저 보고 FKV22 를 「인증 전」 사유로 바꾼다.
--
-- 그대로 두는 것(INV-V24 확인): 승인 취소 본체 cv_revoke(운영자 취소 admin_revoke_creator 와 유예 끝 cv_expire_link_grace 가 같이 부른다)와
--   cv_expire_link_grace 는 이미 creators 행을 for no key update 로 잡는다. 이 잠금은 등록의 for share 와 서로 기다리므로
--   「취소가 끝난 뒤에 생긴 주문」은 없다 — 취소가 먼저면 등록이 기다렸다가 거짓을 읽고, 등록이 먼저면 취소가 그 등록의 끝을 기다린다.
--   for update 로 올리지 않는다: for update 는 주문 줄 넣기의 외래 키 확인(for key share)까지 막아 쓸데없이 기다림만 늘린다.
--   이미 등록된 주문은 받는 크리에이터가 뒤에 인증 전이 되어도 그대로 간다(INV-V10) — 여기서는 새 등록만 막는다.

set check_function_bodies = off;

create or replace function public.register_order(p_fan_id uuid, p_creator_id uuid, p_order_no text, p_item_kind text, p_has_electronics_or_metal boolean, p_tiers public.parcel_tier[], p_toss_order_id text, p_goods_krw integer, p_service_fee_krw integer, p_inspection_fee_krw integer, p_shipping_fee_krw integer, p_amount_krw integer, p_anniversary_name text default null, p_item_category text default 'other', p_hard_notice_category text default null, p_memo_title text default null, p_memo_body text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_n integer := coalesce(array_length(p_tiers, 1), 0);
  v_role public.user_role;
  c record;
  v_today date := public.receiving_today();
  v_limit smallint;
  v_mark text;
  v_item_name text;
  v_metal boolean;
  v_notice text;
  v_memo_title text := nullif(public.app_trim(p_memo_title), '');
  v_memo_body text := nullif(public.app_trim(p_memo_body), '');
  v_region text;
  v_fee integer := 0;
begin
  if v_n = 0 or v_n > 10 then
    raise exception '상자는 1~10개 (입력 경계와 같다)' using errcode = '22023';
  end if;
  -- together INV-F7: 나만 보는 메모 — 이름은 앞뒤 공백을 뺀 한 줄 20자까지, 내용은 200자까지(줄바꿈 허용). 틀리면 주문도 만들지 않는다
  if v_memo_title is not null and (char_length(v_memo_title) > 20 or v_memo_title ~ '[\r\n]') then
    raise exception '선물 이름은 한 줄 20자까지' using errcode = '22023';
  end if;
  if v_memo_body is not null and char_length(v_memo_body) > 200 then
    raise exception '메모 내용은 200자까지' using errcode = '22023';
  end if;
  -- hard-items INV-H1: 물품 종류는 여덟 가지 중 하나. 기타면 1~30자 글이 물품 이름, 나머지는 글 없이 종류 이름이 물품 이름이다.
  if public.item_category_label(p_item_category) is null then
    raise exception '목록에 없는 물품 종류' using errcode = '22023';
  end if;
  if p_item_category = 'other' then
    v_item_name := public.app_trim(p_item_kind);
    if v_item_name is null or char_length(v_item_name) not between 1 and 30 then
      raise exception '기타 물품은 1~30자로 적는다' using errcode = '22023';
    end if;
  else
    if p_item_kind is not null then
      raise exception '기타가 아닌 물품 종류에는 글을 받지 않는다' using errcode = '22023';
    end if;
    v_item_name := public.item_category_label(p_item_category);
  end if;
  -- hard-items INV-H2: 전자기기를 고르면 신고를 켠다(팬이 「없어요」를 보내도)
  v_metal := coalesce(p_has_electronics_or_metal, false) or p_item_category = 'electronics';
  -- INV-K3: 등록하는 순간의 요금표로 계산한 금액과 칸마다 같아야 한다. 아니면 요금이 바뀐 것이다 — 다시 계산해 오게 한다.
  select * into c from public.fan_charge_of(p_tiers);
  if c.found <> v_n then
    raise exception '받을 수 없는 상자 구간' using errcode = '22023';
  end if;
  if p_goods_krw <> 0 or p_amount_krw <> c.total or p_shipping_fee_krw <> c.carrier or p_inspection_fee_krw <> c.inspection
     or p_service_fee_krw <> c.total - c.carrier - c.inspection then
    raise exception '요금이 바뀌었다 — 다시 계산해야 한다' using errcode = 'P0031';
  end if;

  select p.role into v_role from public.profiles p where p.id = p_fan_id;
  if v_role is null or v_role not in ('fan', 'creator') then
    raise exception '선물을 보낼 수 있는 계정이 아니다' using errcode = '42501';
  end if;
  -- INV-V12: 받는 크리에이터 행을 공유 잠금 — 이사 신청(같은 행 for no key update)이 끝날 때까지 기다리고, 끝난 뒤의 상태로 판단한다
  -- creator-receiving INV-B2·B4: 받는 상태·한도 저장(같은 행 for no key update)도 이 잠금에서 줄을 선다
  -- hard-items INV-H7: 받기 어려운 품목 저장(같은 행 for no key update)도 이 잠금에서 줄을 선다
  -- payment INV-M24: 주소 저장(같은 행 for update)도 이 잠금에서 줄을 선다 — 아래 구분 읽기는 그 저장 앞이나 뒤의 값 하나다
  perform 1 from public.creators cr where cr.id = p_creator_id for share;
  -- 공개 조건: 채널이 있고 탈퇴하지 않았고 사칭·규칙 위반으로 취소된 채가 아니어야 한다(INV-V10, 이용 정지는 줄 넣기 트리거가 거부)
  if not exists (select 1 from public.creators where id = p_creator_id and name is not null and withdrawn_at is null)
     or public.creator_verification_sanctioned(p_creator_id) then
    raise exception '선물을 받을 수 없는 크리에이터' using errcode = '22023';
  end if;
  -- INV-V22 (2026-12-04): 확인됨은 선물을 받는 조건이다 — 인증 전이면 팬·크리에이터 누가 보내든 거부한다(보내는 쪽 인증은 보지 않는다).
  -- INV-V24: 위의 공유 잠금 뒤에 읽는다 — 승인 취소(cv_revoke 의 for no key update)가 끝날 때까지 기다린 뒤의 값이다.
  if not exists (select 1 from public.creators where id = p_creator_id and identity_verified) then
    raise exception '채널 인증 전인 크리에이터라 선물을 등록할 수 없다' using errcode = 'FKV22';
  end if;
  if public.cv_moving(p_creator_id) then
    raise exception '채널 이사 중인 크리에이터라 지금은 선물을 등록할 수 없다' using errcode = 'FKV10';
  end if;
  -- creator-receiving INV-B2: 쉬는 중(다시 받는 날이 한국 시간 오늘보다 뒤)이면 새 주문을 만들지 않는다. 그날 0시부터는 받는다.
  if exists (select 1 from public.creators cr where cr.id = p_creator_id and cr.resume_on > v_today) then
    raise exception '잠시 선물 받기를 쉬는 크리에이터' using errcode = 'FKR01';
  end if;
  -- hard-items INV-H7: 살아 있는 설정이 「등록 막기」이고 고른 종류가 받기 어려운 품목에 있으면 만들지 않는다. 「안내만」·끝난 설정은 지나간다.
  if exists (select 1 from public.creator_hard_items h
              where h.creator_id = p_creator_id and h.action = 'block' and p_item_category = any(h.categories)
                and public.hard_items_live(h.ends_on, v_today)) then
    raise exception '받기 어려운 품목으로 등록을 막아 둔 크리에이터' using errcode = 'FKR03';
  end if;
  -- metrics INV-Q5: 화면이 보낸 안내 품목은 같은 잠금 안에서 그때 살아 있는 받기 어려운 품목과 다시 맞춰 본다 — 없으면 버린다(거부하지 않는다)
  select p_hard_notice_category into v_notice
  from public.creator_hard_items h
  where h.creator_id = p_creator_id and p_hard_notice_category = any(h.categories) and public.hard_items_live(h.ends_on, v_today);
  if v_role = 'creator' then
    if exists (select 1 from public.creators c2 where c2.id = p_creator_id and c2.profile_id = p_fan_id) then
      raise exception '자기 자신에게는 선물을 보낼 수 없다' using errcode = 'P0011';
    end if;
  end if;
  -- INV-L9: 팬·크리에이터 모두 — 보내는 사람이 받는 크리에이터를 팔로우하고 있어야 한다
  if not exists (select 1 from public.follows f where f.fan_id = p_fan_id and f.creator_id = p_creator_id) then
    raise exception '팔로우한 크리에이터에게만 보낼 수 있다' using errcode = 'P0012';
  end if;
  -- INV-D7: 차단 쓰기와 같은 쌍 잠금을 잡고 확인한다 — 이 등록이 끝날 때까지 차단은 줄을 서고, 차단 뒤에는 이 확인이 막는다.
  -- 차단을 말하지 않고 받을 수 없는 크리에이터(탈퇴·채널 없음)와 같은 오류를 낸다(카드 d26).
  -- creator-receiving INV-B4: 같은 쌍 잠금 안에서 세고 만든다 — 같은 팬의 동시 등록은 여기서 줄을 서서 앞 등록이 만든 주문을 센다.
  perform public.lock_sender_pair(p_creator_id, p_fan_id);
  if public.sender_blocked(p_creator_id, p_fan_id) then
    raise exception '선물을 받을 수 없는 크리에이터' using errcode = '22023';
  end if;
  select cr.monthly_fan_limit into v_limit from public.creators cr where cr.id = p_creator_id;
  if v_limit is not null and public.receiving_counted_orders(p_fan_id, p_creator_id) >= v_limit then
    raise exception '이번 달 한도에 닿았다' using errcode = 'FKR02';
  end if;
  -- creator-receiving INV-B9: 표시는 서버가 그날 다시 계산한다 — 그 크리에이터의 기념일 중 이름이 같고 D-7 ~ D-day 인 것만.
  -- 아니면 표시 없이 저장한다(거부하지 않는다). 이름은 지금 기념일 이름을 복사해 둔다.
  -- 이름은 지금 필터를 다시 거친다 — 저장 뒤 금칙어가 늘어 공개 읽기(creator_receiving)에서 빠진 이름은 표시로도 붙지 않는다.
  if p_anniversary_name is not null then
    select a.name into v_mark
    from public.creator_anniversaries a
    where a.creator_id = p_creator_id and a.name = public.app_trim(p_anniversary_name)
      and public.creator_tag_text_problem(a.name) is null
      and public.receiving_next_date(a.month, a.day, v_today) - v_today between 0 and 7
    order by a.position
    limit 1;
  end if;

  -- payment INV-M24: 결제 순간 그 크리에이터가 등록해 둔 주소의 구분(주소가 없으면 「할증 없음」). 구분 읽기는 이 함수 안에서만(⑤).
  -- 제주·도서면 상자마다 그 할증(설정값)을 배송비 칸에 더한다. 설정값 줄이 없으면 할증을 정할 수 없으니 등록하지 않는다.
  v_region := public.creator_surcharge_region(p_creator_id);
  if v_region in ('jeju', 'island') then
    select f.fee_krw into v_fee from public.surcharge_fees f where f.region = v_region;
    if v_fee is null then
      raise exception '할증 설정값이 없다(%)', v_region using errcode = 'P0032';
    end if;
  elsif v_region is distinct from 'none' then
    raise exception '모르는 할증 구분(%)', v_region using errcode = 'P0032';
  end if;

  insert into public.orders (order_no, fan_id, creator_id, item_kind, item_category, has_electronics_or_metal, anniversary_name, hard_notice_category)
  values (p_order_no, p_fan_id, p_creator_id, v_item_name, p_item_category, v_metal, v_mark, v_notice)
  returning id into v_order_id;

  -- together INV-F7: 메모는 같은 처리에서 따로 된 표에 — 둘 다 비면 줄을 만들지 않는다. 주인은 이 주문의 보낸 사람(p_fan_id)이다
  if v_memo_title is not null or v_memo_body is not null then
    insert into public.gift_memos (order_id, title, body) values (v_order_id, v_memo_title, v_memo_body);
  end if;

  -- INV-M14: 상자마다 등록 순간의 요금(신고 구간)을 적는다. 합은 위에서 검사한 결제 금액과 같다(처리 끝에 DB 가 다시 확인).
  -- INV-M24 ①: 할증은 상자마다 같은 몫을 금액·배송비 칸에 더하고 그 몫을 할증 칸에 적는다.
  insert into public.boxes (order_id, seq, declared_tier, price_krw, shipping_fee_krw, inspection_fee_krw, surcharge_krw)
  select v_order_id, t.ord::smallint, t.tier, tp.price_krw + v_fee, tp.carrier_cost_krw + v_fee, tp.inspection_fee_krw, v_fee
  from unnest(p_tiers) with ordinality as t(tier, ord)
  join public.tier_prices tp on tp.tier = t.tier;

  insert into public.payments (order_id, kind, toss_order_id, amount_krw, goods_krw, service_fee_krw, inspection_fee_krw, shipping_fee_krw, surcharge_krw)
  values (v_order_id, 'initial', p_toss_order_id, p_amount_krw + v_fee * v_n, p_goods_krw, p_service_fee_krw, p_inspection_fee_krw,
          p_shipping_fee_krw + v_fee * v_n, v_fee * v_n);

  return v_order_id;
end $$;

revoke all on function public.register_order(uuid, uuid, text, text, boolean, public.parcel_tier[], text, integer, integer, integer, integer, integer, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.register_order(uuid, uuid, text, text, boolean, public.parcel_tier[], text, integer, integer, integer, integer, integer, text, text, text, text, text) to service_role;

reset check_function_bodies;
