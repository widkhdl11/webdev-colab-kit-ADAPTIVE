-- 운영자 회원 목록·회원 상세 (docs/specs/member-admin.md INV-MA1~MA6, 2026-12-03 승인).
--
-- 읽기 함수 셋. 쓰기 함수는 없다 — 상세의 조치는 이미 있는 채널 확인 승인·반려와 회원 탈퇴를 그대로 부른다(INV-MA5).
--   1) admin_members(구분, 상태, 가입일 처음·끝, 채널 확인 대기만, 찾기) — 회원 목록(INV-MA1·MA2·MA3·MA4)
--   2) admin_member_detail(회원 ID) — 회원 상세 한 줄(INV-MA1·MA2·MA3·MA4·MA5)
--   3) admin_member_keys(회원 ID) — 결제·환불, 1:1 문의 화면의 「이 회원으로 거르기」에 쓸 열쇠 목록(INV-MA6)
--
-- 공통
--   · 운영자 판정은 admin-console INV-K1 의 is_operator() — 운영자가 아니면 빈 결과다.
--   · 운영자 계정(역할 operator)은 어느 함수에도 나오지 않는다(INV-MA3).
--   · 「최근 로그인」은 auth.users.last_sign_in_at 이다. 비밀번호 로그인(signInWithPassword)과 로그인 링크(verifyOtp)가 둘 다
--     이 값을 새로 적는다(세션 이어 받기는 적지 않는다). 대표(is_owner())에게만 채우고 직원에게는 null(INV-MA2).
--   · 반환 칸에 주소·실명·이메일·휴대폰 번호가 없다(INV-MA1). 크리에이터 휴대폰은 기존 「전화번호 보기」(INV-K14)로만 본다.
--   · 탈퇴 줄(가명 계정, withdrawn_at 이 찍힌 profiles 줄)은 「탈퇴」로 거를 때만 나오고, 닉네임 「탈퇴한 회원」·구분·탈퇴일만 채운다(INV-MA4).
--   · 승인 서명 연결 여부는 개인정보 구역 쪽 공개 함수 creator_signature_linked(manual/0027·0041)로 읽는다 — 참/거짓 하나만.
--     그 함수가 없는 DB 에서는 목록·상세 읽기가 실패한다(지어낸 값으로 채우지 않는다). 본문 검사는 그래서 끈다.

set check_function_bodies = off;

-- ── 1) 회원 목록 ────────────────────────────────────────

create or replace function public.admin_members(
  p_role text default null,
  p_status text default null,
  p_joined_from date default null,
  p_joined_to date default null,
  p_waiting_only boolean default false,
  p_query text default null
)
returns table (
  id uuid, role text, login_id text, nickname text, joined_at timestamptz, last_sign_in_at timestamptz,
  status text, withdrawn_at timestamptz,
  verified boolean, verification_waiting boolean, signature_linked boolean, link_handle text
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_status text := coalesce(nullif(btrim(p_status), ''), 'active');
  v_role text := nullif(btrim(coalesce(p_role, '')), '');
  v_query text := btrim(coalesce(p_query, ''));
  v_pattern text;
  v_owner boolean;
  -- 가입일은 한국 날짜로 거른다 — 처음 날 0시부터 끝 날 다음 0시 전까지
  v_from timestamptz := case when p_joined_from is null then null else p_joined_from::timestamp at time zone 'Asia/Seoul' end;
  v_to timestamptz := case when p_joined_to is null then null else (p_joined_to + 1)::timestamp at time zone 'Asia/Seoul' end;
begin
  if not public.is_operator() then
    return;
  end if;
  -- 믿지 않는 값 — 정해진 값이 아니면 거르기 없음이 아니라 빈 결과
  if v_status not in ('active', 'withdrawn') or (v_role is not null and v_role not in ('fan', 'creator'))
     or char_length(v_query) > 40 then
    return;
  end if;
  v_owner := public.is_owner();
  -- 찾기 글의 %·_·\ 는 글자 그대로 찾는다
  v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  if v_status = 'withdrawn' then
    -- INV-MA4: 「탈퇴한 회원」·구분·탈퇴일만. 아이디(가명)·가입일·최근 로그인·크리에이터 칸은 비운다.
    -- 가입일 거르기·채널 확인 대기는 탈퇴 줄에 없는 칸이라 걸지 않는다. 찾기는 보이는 닉네임에만.
    return query
      select null::uuid, p.role::text, null::text, '탈퇴한 회원'::text, null::timestamptz, null::timestamptz,
             'withdrawn'::text, p.withdrawn_at, null::boolean, null::boolean, null::boolean, null::text
      from public.profiles p
      where p.withdrawn_at is not null and p.role in ('fan', 'creator')
        and (v_role is null or p.role::text = v_role)
        and not coalesce(p_waiting_only, false)
        and (v_query = '' or '탈퇴한 회원' like v_pattern)
      order by p.withdrawn_at desc, p.id
      limit 500;
    return;
  end if;

  return query
    select p.id, p.role::text, p.login_id, p.nickname, p.created_at,
           case when v_owner then u.last_sign_in_at end,
           'active'::text, null::timestamptz,
           case when c.id is null then null else c.identity_verified end,
           case when c.id is null then null else w.waiting end,
           case when c.id is null then null else public.creator_signature_linked(c.id) end,
           h.handle
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join public.creators c on c.profile_id = p.id and p.role = 'creator'
    left join lateral (
      select h0.handle from public.creator_handles h0 where h0.creator_id = c.id and h0.retired_until is null limit 1
    ) h on true
    cross join lateral (
      select exists (select 1 from public.creator_verification_applications a where a.account_id = p.id and a.status = 'posted') as waiting
    ) w
    where p.withdrawn_at is null and p.role in ('fan', 'creator')
      and (v_role is null or p.role::text = v_role)
      and (v_from is null or p.created_at >= v_from)
      and (v_to is null or p.created_at < v_to)
      and (not coalesce(p_waiting_only, false) or (p.role = 'creator' and w.waiting))
      and (v_query = '' or p.login_id ilike v_pattern or coalesce(p.nickname, '') ilike v_pattern)
    order by p.created_at desc, p.id
    limit 500;
end $$;

-- ── 2) 회원 상세 ────────────────────────────────────────

create or replace function public.admin_member_detail(p_id uuid)
returns table (
  id uuid, role text, login_id text, nickname text, joined_at timestamptz, last_sign_in_at timestamptz,
  creator_id uuid, verified boolean, verification_waiting boolean, signature_linked boolean, link_handle text,
  order_count integer, inquiry_count integer
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_owner boolean;
begin
  if not public.is_operator() or p_id is null then
    return;
  end if;
  v_owner := public.is_owner();
  -- 운영자 계정(INV-MA3)·탈퇴한 회원(INV-MA4)은 상세가 열리지 않는다
  return query
    select p.id, p.role::text, p.login_id, p.nickname, p.created_at,
           case when v_owner then u.last_sign_in_at end,
           c.id,
           case when c.id is null then null else c.identity_verified end,
           case when c.id is null then null
                else exists (select 1 from public.creator_verification_applications a where a.account_id = p.id and a.status = 'posted') end,
           case when c.id is null then null else public.creator_signature_linked(c.id) end,
           (select h.handle from public.creator_handles h where h.creator_id = c.id and h.retired_until is null limit 1),
           -- 등록된(결제를 거친) 선물 주문 — 팬은 보낸 것, 크리에이터는 받은 것
           (select count(*)::integer from public.orders o
             where o.registered_at is not null and (o.fan_id = p.id or (c.id is not null and o.creator_id = c.id))),
           (select count(*)::integer from public.inquiries q where q.author_id = p.id)
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join public.creators c on c.profile_id = p.id and p.role = 'creator'
    where p.id = p_id and p.withdrawn_at is null and p.role in ('fan', 'creator');
end $$;

-- ── 3) 회원으로 거르기의 열쇠 (INV-MA6) ─────────────────────
-- kind: gift(결제 ID) · box(상자 ID — 상자 환불 줄과 보관 중인 상자) · revgift(역조공 몫 ID) · revgift_box(선물함 명세서 줄 ID)
--       · toss(결제 주문 ID — 확인 필요 결제) · inquiry(문의 ID).
-- 팬은 그 회원이 낸 결제, 크리에이터는 그 회원이 받은 선물의 결제와 그 회원이 낸 결제(역조공·선물함)다. 쓴 문의는 둘 다.

create or replace function public.admin_member_keys(p_member uuid)
returns table (kind text, key text)
language sql stable security definer set search_path = ''
as $$
  with m as (
    select p.id, c.id as creator_id
    from public.profiles p
    left join public.creators c on c.profile_id = p.id and p.role = 'creator'
    where public.is_operator() and p.id = p_member and p.withdrawn_at is null and p.role in ('fan', 'creator')
  ),
  o as (
    select o.id from public.orders o, m where o.fan_id = m.id or (m.creator_id is not null and o.creator_id = m.creator_id)
  )
  select 'gift', p.id::text from public.payments p join o on o.id = p.order_id
  union all
  select 'toss', p.toss_order_id from public.payments p join o on o.id = p.order_id where p.toss_order_id is not null
  union all
  select 'box', b.id::text from public.boxes b join o on o.id = b.order_id
  union all
  select 'revgift', s.id::text from public.revgift_shares s join public.revgift_sends d on d.id = s.send_id join m on d.sender_id = m.id
  union all
  select 'toss', d.toss_order_id from public.revgift_sends d join m on d.sender_id = m.id where d.toss_order_id is not null
  union all
  select 'revgift_box', l.id::text
  from public.revgift_box_invoice_lines l
  join public.revgift_box_applications a on a.id = l.application_id
  join public.revgift_boxes gb on gb.id = a.box_id
  join m on gb.creator_id = m.creator_id
  union all
  select 'inquiry', q.id::text from public.inquiries q join m on q.author_id = m.id;
$$;

set check_function_bodies = on;

revoke all on function public.admin_members(text, text, date, date, boolean, text) from public, anon;
revoke all on function public.admin_member_detail(uuid) from public, anon;
revoke all on function public.admin_member_keys(uuid) from public, anon;
grant execute on function public.admin_members(text, text, date, date, boolean, text) to authenticated;
grant execute on function public.admin_member_detail(uuid) to authenticated;
grant execute on function public.admin_member_keys(uuid) to authenticated;
