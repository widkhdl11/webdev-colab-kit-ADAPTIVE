-- 광고 배너 — 자리(큰 배너·옆 세로 배너)와 그림 배너 + 「그림 속 글자」 (docs/specs/banners.md 2026-12-08 고침: INV-Y4·Y6·Y7·Y8·Y11).
-- 사용자 「관리자에서 바꿀 수 있게 해 줘」(메인 배너) 후 답: 큰 배너는 목록 하나(메인·팬 홈·크리에이터 홈·크리에이터 찾기 공통),
-- 옆 세로 배너는 따로, 제목·설명 대신 「그림 속 글자」 한 칸 필수(그림 안 글을 옮긴 대체 글, 사용자 「업계 표준대로」).
-- - INV-Y11: 배너마다 자리 하나(main·side). 만들 때 정하고 고치는 함수에는 자리 인자가 없다. 공개 읽기는 자리를 받아 그 자리만 돌려준다.
-- - INV-Y6: 설명 칸을 없애고 제목 칸을 「그림 속 글자」(alt_text, 앞뒤 공백 뺀 1~200자·제어 문자 없음)로 바꾼다. 옛 제목(1~30자)은 이 조건을 만족해 그대로 옮겨진다.
--   공개 읽기가 이 값을 돌려주고 화면은 그림의 대체 글로만 쓴다. 기록 표의 제목 칸에는 그때의 그림 속 글자를 적는다.
-- - INV-Y8: 순서는 자리 안에서. 새 배너는 그 자리의 맨 끝, 순서 바꾸기는 한 자리의 배너만 받는다.
-- - INV-Y1·Y10: 운영자 확인(is_operator)·기록 한 줄은 그대로. 표·기록 표에 화면 쪽 키의 정책을 두지 않는 것도 그대로.
-- - 그림 비율(INV-Y4 — 큰 배너 3:1, 옆 세로 916:1717)은 DB 가 그림을 열어 볼 수 없어 서버 저장 경로가 본다.
-- - 옛 카드식 배너(그림이 정사각형에 가깝고 글은 따로 그렸다)는 새 칸에 맞지 않는다 — 아직 끝나지 않은 줄을 한국 날짜 어제로 끝낸다.
--   운영자가 한 일이 아니라 기록 표에는 남기지 않는다(기록 표는 운영자 ID 가 필수다). 줄은 지우지 않는다 — 운영자가 보고 내린다.
-- 오류 꼴: 42501 권한 없음 · 22023 입력이 조건 밖 · P0002 대상 없음.

-- ── 옛 카드식 배너 끝내기 ─────────────────────────────────

update public.banners b
set ends_on = public.banner_korea_date(now()) - 1,
    starts_on = least(b.starts_on, public.banner_korea_date(now()) - 1),
    updated_at = now()
where b.ends_on is null or b.ends_on >= public.banner_korea_date(now());

-- ── 옛 함수(글 인자·글 칸이 있는 꼴)를 지운다 ─────────────────

drop function public.list_banners();
drop function public.list_banners_at(timestamptz);
drop function public.admin_banners();
drop function public.admin_banners_at(timestamptz);
drop function public.admin_edit_banner_with_image(uuid, text, text, text, boolean, date, date, text);
drop function public.admin_save_banner(uuid, text, text, text, boolean, date, date, text);
drop function public.admin_set_banner_image(uuid, text);
drop function public.admin_set_banner_order(uuid[]);
drop function public.admin_remove_banner(uuid);

-- ── 표: 글 칸을 빼고 자리를 더한다 ──────────────────────────

alter table public.banners drop constraint banners_text_ok;
alter table public.banners drop column description;
drop function public.banner_text_ok(text, text);

-- INV-Y6: 그림 속 글자 — 앞뒤 공백 없이 1~200자(DB char_length), 제어 문자 없음. 저장 함수가 앞뒤 공백을 걷어 낸 뒤 이 검사를 본다.
create function public.banner_alt_ok(p_alt text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_alt is not null
    and char_length(p_alt) between 1 and 200
    and p_alt !~ '^[\x01-\x20\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]|[\x01-\x20\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]$'
    and p_alt !~ '[\x01-\x1f\u007f-\u009f\u2028\u2029]';
$$;

alter table public.banners rename column title to alt_text;
alter table public.banners add constraint banners_alt_ok check (public.banner_alt_ok(alt_text));   -- INV-Y6

-- INV-Y11: 자리는 둘 중 하나 — 큰 배너(main) · 옆 세로 배너(side)
create function public.banner_slot_ok(p_slot text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_slot is not null and p_slot in ('main', 'side');
$$;

-- 있던 줄은 모두 큰 배너 자리였다(옆 세로 배너는 코드 고정이었다). 기본값은 그 한 번만 쓰고 지운다 — 새 줄은 자리를 꼭 정한다
alter table public.banners add column slot text not null default 'main';
alter table public.banners alter column slot drop default;
alter table public.banners add constraint banners_slot_ok check (public.banner_slot_ok(slot));   -- INV-Y11

-- ── 읽기 ─────────────────────────────────────────────────

-- 시각을 받는 안쪽 함수 — 시험이 「그 시각의 오늘」을 정해 부른다. 화면 쪽 키에는 열지 않는다.
-- INV-Y2·Y8·Y11: 그 자리의, 그 시각 한국 날짜로 보이는 배너만, 순서 값 → 만든 때 → id 순. 만든 사람·기간은 내보내지 않는다.
create function public.list_banners_at(p_at timestamptz, p_slot text)
returns table (id uuid, alt_text text, link text, is_ad boolean, image_path text)
language sql stable security definer set search_path = ''
as $$
  select b.id, b.alt_text, b.link, b.is_ad, b.image_path
  from public.banners b
  where b.slot = p_slot
    and public.banner_state(b.starts_on, b.ends_on, public.banner_korea_date(p_at)) = 'live'
  order by b.sort_order, b.created_at, b.id;
$$;

-- 운영자 목록의 안쪽 함수 — 모든 배너와 그 시각의 상태, 자리별로 보이는 순서대로
create function public.admin_banners_at(p_at timestamptz)
returns table (
  id uuid, slot text, alt_text text, link text, is_ad boolean, image_path text,
  sort_order integer, starts_on date, ends_on date, state text
)
language sql stable security definer set search_path = ''
as $$
  select b.id, b.slot, b.alt_text, b.link, b.is_ad, b.image_path, b.sort_order, b.starts_on, b.ends_on,
    public.banner_state(b.starts_on, b.ends_on, public.banner_korea_date(p_at))
  from public.banners b
  order by b.slot, b.sort_order, b.created_at, b.id;
$$;

revoke all on function public.list_banners_at(timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_banners_at(timestamptz) from public, anon, authenticated;

-- 공개 읽기 — 누구나(로그인 없이). 보는 사람에 따라 달라지지 않는다(INV-Y11)
create function public.list_banners(p_slot text)
returns table (id uuid, alt_text text, link text, is_ad boolean, image_path text)
language sql stable security definer set search_path = ''
as $$
  select * from public.list_banners_at(now(), p_slot);
$$;
revoke all on function public.list_banners(text) from public;
grant execute on function public.list_banners(text) to anon, authenticated;

-- 운영자 목록 — 운영자가 아니면 빈 목록
create function public.admin_banners()
returns table (
  id uuid, slot text, alt_text text, link text, is_ad boolean, image_path text,
  sort_order integer, starts_on date, ends_on date, state text
)
language sql stable security definer set search_path = ''
as $$
  select * from public.admin_banners_at(now()) where public.is_operator();
$$;
revoke all on function public.admin_banners() from public, anon;
grant execute on function public.admin_banners() to authenticated;

-- ── 쓰기 (운영자만, 기록 한 줄씩) ────────────────────────

-- 공통 검사 — 링크(INV-Y3)·기간(INV-Y2). 다듬은 링크를 돌려준다.
create function public.banner_checked_link(p_link text, p_is_ad boolean, p_starts_on date, p_ends_on date)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_link text := public.banner_trim(p_link);
begin
  if not public.banner_link_ok(v_link) then
    raise exception '누르면 가는 곳은 팬꾹 주소 또는 https 주소다' using errcode = '22023';
  end if;
  if p_is_ad is null or p_starts_on is null or (p_ends_on is not null and p_ends_on < p_starts_on) then
    raise exception '끝 날짜는 시작 날짜보다 앞설 수 없다' using errcode = '22023';
  end if;
  return v_link;
end $$;
revoke all on function public.banner_checked_link(text, boolean, date, date) from public, anon, authenticated;

-- 만들기 — 자리는 여기서만 정한다(INV-Y11). 그 자리의 맨 끝 순서로 들어간다(INV-Y8). 돌려주는 값은 배너 id.
create function public.admin_create_banner(
  p_slot text, p_alt_text text, p_link text, p_is_ad boolean, p_starts_on date, p_ends_on date, p_image_path text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_alt text := public.banner_trim(p_alt_text);
  v_link text;
  v_id uuid;
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  if not public.banner_alt_ok(v_alt) then
    raise exception '그림 속 글자는 1~200자다' using errcode = '22023';
  end if;
  if not public.banner_slot_ok(p_slot) then
    raise exception '배너 자리는 main 또는 side 다' using errcode = '22023';
  end if;
  v_link := public.banner_checked_link(p_link, p_is_ad, p_starts_on, p_ends_on);
  if not public.banner_image_path_ok(p_image_path) then
    raise exception '새 배너에는 그림이 있어야 한다' using errcode = '22023';
  end if;
  insert into public.banners (slot, alt_text, link, is_ad, starts_on, ends_on, sort_order, image_path, created_by, updated_by)
  values (p_slot, v_alt, v_link, p_is_ad, p_starts_on, p_ends_on,
    coalesce((select max(b.sort_order) from public.banners b where b.slot = p_slot), 0) + 1, p_image_path, auth.uid(), auth.uid())
  returning id into v_id;
  insert into public.banner_changes (acted_by, banner_id, title, action, note) values (auth.uid(), v_id, v_alt, 'create', p_slot);
  return v_id;
end $$;

-- 고치기 — 그림 속 글자·링크·광고 표시·기간. 자리 인자는 없다(INV-Y11), 그림은 그림 바꾸기로만.
create function public.admin_edit_banner(p_id uuid, p_alt_text text, p_link text, p_is_ad boolean, p_starts_on date, p_ends_on date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_alt text := public.banner_trim(p_alt_text);
  v_link text;
  v_id uuid;
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  if not public.banner_alt_ok(v_alt) then
    raise exception '그림 속 글자는 1~200자다' using errcode = '22023';
  end if;
  v_link := public.banner_checked_link(p_link, p_is_ad, p_starts_on, p_ends_on);
  update public.banners b
  set alt_text = v_alt, link = v_link, is_ad = p_is_ad, starts_on = p_starts_on, ends_on = p_ends_on, updated_at = now(), updated_by = auth.uid()
  where b.id = p_id
  returning b.id into v_id;
  if v_id is null then
    raise exception '없는 배너다' using errcode = 'P0002';
  end if;
  insert into public.banner_changes (acted_by, banner_id, title, action) values (auth.uid(), v_id, v_alt, 'edit');
  return v_id;
end $$;

-- 그림 바꾸기 — 옛 경로를 돌려준다(서버가 옛 파일을 지운다, INV-Y4)
create function public.admin_set_banner_image(p_id uuid, p_image_path text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_old text;
  v_alt text;
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  if not public.banner_image_path_ok(p_image_path) then
    raise exception '그림 경로가 조건 밖이다' using errcode = '22023';
  end if;
  select b.image_path, b.alt_text into v_old, v_alt from public.banners b where b.id = p_id for update;
  if v_old is null then
    raise exception '없는 배너다' using errcode = 'P0002';
  end if;
  update public.banners b set image_path = p_image_path, updated_at = now(), updated_by = auth.uid() where b.id = p_id;
  insert into public.banner_changes (acted_by, banner_id, title, action, note) values (auth.uid(), p_id, v_alt, 'edit', 'image');
  return v_old;
end $$;

-- 고칠 때 링크·기간과 그림을 한 처리로(20261018000002 와 같은 까닭 — 반쯤 저장된 배너가 남지 않게). 돌려주는 값은 옛 그림 경로.
create function public.admin_edit_banner_with_image(
  p_id uuid, p_alt_text text, p_link text, p_is_ad boolean, p_starts_on date, p_ends_on date, p_image_path text
)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception '고칠 배너가 없다' using errcode = '22023';
  end if;
  perform public.admin_edit_banner(p_id, p_alt_text, p_link, p_is_ad, p_starts_on, p_ends_on);
  return public.admin_set_banner_image(p_id, p_image_path);
end $$;

-- 순서 정하기 — 한 자리 안에서, 받은 id 순서대로 순서 값 1, 2, 3 …(INV-Y8). 값이 바뀐 배너마다 기록 한 줄.
-- 이미 내려진 id 는 건너뛴다. 다른 자리의 배너가 섞이면 거부한다 — 두 자리의 순서가 서로 끼어들지 않게.
create function public.admin_set_banner_order(p_slot text, p_ids uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  if not public.banner_slot_ok(p_slot) or p_ids is null or array_position(p_ids, null) is not null
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception '순서 목록이 조건 밖이다' using errcode = '22023';
  end if;
  if exists (select 1 from public.banners b where b.id = any (p_ids) and b.slot <> p_slot) then
    raise exception '다른 자리의 배너가 섞였다' using errcode = '22023';
  end if;
  for r in
    update public.banners b
    set sort_order = o.ord, updated_at = now(), updated_by = auth.uid()
    from unnest(p_ids) with ordinality as o (id, ord)
    where b.id = o.id and b.slot = p_slot and b.sort_order <> o.ord
    returning b.id, b.alt_text, o.ord
  loop
    insert into public.banner_changes (acted_by, banner_id, title, action, note)
    values (auth.uid(), r.id, r.alt_text, 'order', r.ord::text);
  end loop;
end $$;

-- 내리기 — 배너를 지우고 그림 경로를 돌려준다(서버가 그 파일을 지운다, INV-Y4). 기록은 남는다.
create function public.admin_remove_banner(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.banners;
begin
  if not public.is_operator() then
    raise exception '운영자만 배너를 바꾼다' using errcode = '42501';
  end if;
  delete from public.banners b where b.id = p_id returning * into v_old;
  if v_old.id is null then
    raise exception '없는 배너다' using errcode = 'P0002';
  end if;
  insert into public.banner_changes (acted_by, banner_id, title, action, note) values (auth.uid(), p_id, v_old.alt_text, 'remove', v_old.slot);
  return v_old.image_path;
end $$;

revoke all on function public.admin_create_banner(text, text, text, boolean, date, date, text) from public, anon;
revoke all on function public.admin_edit_banner(uuid, text, text, boolean, date, date) from public, anon;
revoke all on function public.admin_set_banner_image(uuid, text) from public, anon;
revoke all on function public.admin_edit_banner_with_image(uuid, text, text, boolean, date, date, text) from public, anon;
revoke all on function public.admin_set_banner_order(text, uuid[]) from public, anon;
revoke all on function public.admin_remove_banner(uuid) from public, anon;
grant execute on function public.admin_create_banner(text, text, text, boolean, date, date, text) to authenticated;
grant execute on function public.admin_edit_banner(uuid, text, text, boolean, date, date) to authenticated;
grant execute on function public.admin_set_banner_image(uuid, text) to authenticated;
grant execute on function public.admin_edit_banner_with_image(uuid, text, text, boolean, date, date, text) to authenticated;
grant execute on function public.admin_set_banner_order(text, uuid[]) to authenticated;
grant execute on function public.admin_remove_banner(uuid) to authenticated;

notify pgrst, 'reload schema';
