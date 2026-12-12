-- 사이드바 「팔로우한 크리에이터」 구역 · 상단 바 크리에이터 자동완성(스펙 docs/specs/sidebar-follow-autocomplete.md, 요청 req-fankkuk-20261212-3 I2).
--
-- 새 함수 다섯을 더하기만 한다(INV-SM1 — 표·칸·기존 함수는 지우지도 다시 만들지도 않는다). 다시 적용해도 결과가 같다(create or replace 는 이 파일의 새 함수에만).
--
-- 1) follow_gift_counted(등록 시각, 상태, 검수 결과) — 「선물 보낸 횟수」에 세는 주문(INV-FZ8 ③). 결제가 끝났고(등록 시각 있음) 환불 대상이 아닌 주문.
--    환불 대상은 결제 환불액 계산(refund_due_of_payment)이 정한 그대로: 거절·7일 자동 반려·팬 취소·검수 불합격 반송. 주문 하나 = 결제 하나 = 한 번.
-- 2a) follow_zone_rows(팬 id) — 그 팬이 팔로우한 크리에이터 전원(공개 조건은 찾기·목록 읽기와 같고 찾기 노출은 보지 않는다 — INV-FZ2)와 정렬 키 셋.
--    순서: 선물 보낸 횟수 많은 순 → 마지막으로 보낸 시각 최근 순 → 팔로우한 시각 최근 순 → id(INV-FZ8). 안에서만 쓴다 — 로그인 키로는 부를 수 없다.
-- 2b) my_follow_zone() — 사이드바 구역. 2a 에서 선물한 사람 앞 3명(INV-FZ8 ②) + 나머지에서 무작위로 고른 사람, 합쳐 최대 10행(INV-FZ3, 2026-12-12 사용자
--    「100명 다 나오면 데이터 낭비에 쓸모도 없고 불편해」). 돌려주는 순서는 2a 순서이고, 아래쪽을 섞는 것은 앱(서버)이 한다.
--    3 · 10 은 앱 상수 FOLLOW_TOP_COUNT · FOLLOW_ZONE_MAX(src/entities/creator/model/follow-order.ts)와 같다 — 통합 시험이 그 상수로 대조한다.
--    인자가 없고 로그인한 사람 기준, 로그인 전에는 실행 권한이 없다(INV-FZ1).
-- 3) my_following_creators() — 팔로우 목록 화면(/me/following)용. 2a 의 결과 전원을 그 순서 그대로 받아 카드 칸(creator_rows)만 붙인다(상한 없음) —
--    구역의 사람은 이 목록의 일부이고, 위 3명은 두 곳이 같다(INV-FZ2).
-- 4) suggest_creators(검색어, 개수) — 자동완성. 찾기 목록 읽기(find_creators)가 낸 줄을 그 순서 그대로 검색 규칙으로 걸러 앞 8명까지(INV-CQ1~CQ6).
--    검색 규칙은 브라우저 쪽 matchesCreatorQuery(src/entities/creator/model/creator-card.ts)와 같다 — 같은 사례 표를 두 쪽에 돌리는 대조 시험이 묶는다(INV-CQ2).
--    공백: 자바스크립트의 \s 와 같은 글자 묶음(띄어쓰기·탭·줄바꿈·U+00A0·U+3000 등). 검색어는 앞뒤 공백을 빼고 50자에서 자른 뒤 모든 공백을 빼고 소문자로.
--    글자 그대로 들어 있는지(strpos)로 본다 — % _ \ 를 무엇에나 맞는 기호로 읽지 않는다.

-- ── 1) 세는 선물 ──────────────────────────────────────────

create or replace function public.follow_gift_counted(p_registered_at timestamptz, p_status public.order_status, p_inspection_result text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_registered_at is not null
     and p_status in ('registered', 'received', 'labeled', 'inspected', 'label_printed', 'shipped')
     and p_inspection_result is distinct from 'returned';
$$;

revoke all on function public.follow_gift_counted(timestamptz, public.order_status, text) from public, anon, authenticated;

-- ── 2) 사이드바 팔로우 구역 ────────────────────────────────

create or replace function public.follow_zone_rows(p_fan uuid)
returns table (id uuid, name text, handle text, photo_path text, face_tone text, gift_count integer, last_gift_at timestamptz, followed_at timestamptz)
language sql stable set search_path = ''
as $$
  select c.id, c.name,
         (select h.handle from public.creator_handles h where h.creator_id = c.id and h.retired_until is null),
         c.photo_path, c.face_tone,
         g.n, g.last_at, f.created_at
  from public.follows f
  join public.creators c on c.id = f.creator_id
  cross join lateral (
    select count(*)::integer as n, max(o.registered_at) as last_at
    from public.orders o
    where o.fan_id = f.fan_id and o.creator_id = c.id
      and public.follow_gift_counted(o.registered_at, o.status, o.inspection_result)
  ) g
  where f.fan_id = p_fan
    and c.name is not null and c.withdrawn_at is null and not public.account_suspended(c.profile_id) and not public.creator_verification_sanctioned(c.id)
  order by g.n desc, g.last_at desc nulls last, f.created_at desc, c.id;
$$;

-- 남의 팬 id 를 넣어 부르는 길을 막는다 — 아래 두 함수(security definer, 소유자 권한)만 부른다
revoke all on function public.follow_zone_rows(uuid) from public, anon, authenticated;

create or replace function public.my_follow_zone()
returns table (id uuid, name text, handle text, photo_path text, face_tone text, gift_count integer, last_gift_at timestamptz, followed_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with z as (
    select r.id, r.name, r.handle, r.photo_path, r.face_tone, r.gift_count, r.last_gift_at, r.followed_at, r.ord
    from public.follow_zone_rows(auth.uid()) with ordinality as r(id, name, handle, photo_path, face_tone, gift_count, last_gift_at, followed_at, ord)
  ),
  top as (
    select z.* from z where z.gift_count > 0 order by z.ord limit 3
  ),
  rest as (
    select z.*, row_number() over (order by random()) as pick
    from z where not exists (select 1 from top t where t.id = z.id)
  ),
  chosen as (
    select top.id, top.name, top.handle, top.photo_path, top.face_tone, top.gift_count, top.last_gift_at, top.followed_at, top.ord from top
    union all
    select rest.id, rest.name, rest.handle, rest.photo_path, rest.face_tone, rest.gift_count, rest.last_gift_at, rest.followed_at, rest.ord
    from rest where rest.pick <= 10 - (select count(*) from top)
  )
  select chosen.id, chosen.name, chosen.handle, chosen.photo_path, chosen.face_tone, chosen.gift_count, chosen.last_gift_at, chosen.followed_at
  from chosen
  order by chosen.ord;
$$;

revoke all on function public.my_follow_zone() from public, anon;
grant execute on function public.my_follow_zone() to authenticated;

-- ── 3) 팔로우 목록 화면 ────────────────────────────────────

create or replace function public.my_following_creators()
returns table (id uuid, slug text, name text, channel text, channel_title text, tags text[], intro text, alias text, avg_approval_hours integer,
               face_tone text, approval_minutes_from_orders integer, handle text, photo_path text,
               personal_color text, fan_color text, verified boolean, gift_count integer)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug, r.name, r.channel, r.channel_title, r.tags, r.intro, r.alias, r.avg_approval_hours, r.face_tone,
         r.approval_minutes_from_orders, r.handle, r.photo_path, r.personal_color, r.fan_color, r.verified, z.gift_count
  from public.follow_zone_rows(auth.uid()) with ordinality z
  cross join lateral public.creator_rows(z.id) r
  order by z.ordinality;
$$;

revoke all on function public.my_following_creators() from public, anon;
grant execute on function public.my_following_creators() to authenticated;

-- ── 4) 자동완성 ────────────────────────────────────────────

create or replace function public.suggest_creators(p_q text, p_limit integer default 8)
returns table (id uuid, name text, handle text, photo_path text, face_tone text, alias text, tags text[], platform text, verified boolean)
language sql stable security definer set search_path = ''
as $$
  with ws as (
    -- 자바스크립트 \s 와 같은 공백 묶음(ECMAScript WhiteSpace + LineTerminator)
    select '[\t\n\v\f\r    -     　﻿]'::text as cls
  ), q as (
    select lower(regexp_replace(
             left(regexp_replace(left(coalesce(p_q, ''), 200), '^' || ws.cls || '+|' || ws.cls || '+$', '', 'g'), 50), -- 공백 정규식 전에 200자로 먼저 자른다(아주 긴 입력에 정규식이 오래 돌지 않게). 앞 공백이 150자 이하면 결과가 같다 — 화면 입력칸은 50자까지라 그보다 길게 오지 않는다
             ws.cls, '', 'g')) as v
    from ws
  )
  select f.id, f.name, f.handle, f.photo_path, f.face_tone, f.alias, f.tags, f.channel, f.verified
  from public.find_creators() with ordinality f, q, ws
  where q.v <> ''
    and strpos(
          lower(regexp_replace(concat_ws(' ', f.name, f.alias, array_to_string(f.tags, ' '), f.channel), ws.cls, '', 'g')),
          q.v) > 0
  order by f.ordinality
  limit greatest(1, least(coalesce(p_limit, 8), 8));
$$;

revoke all on function public.suggest_creators(text, integer) from public;
grant execute on function public.suggest_creators(text, integer) to anon, authenticated;
