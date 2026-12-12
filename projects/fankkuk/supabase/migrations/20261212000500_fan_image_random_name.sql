-- 팬 사진·배경 파일 이름에 무작위 글자 (스펙 my-account INV-A14 · S14c · S14d, 요청 req-fankkuk-20261212-5 I2 · I3).
-- 더하기만 한다: 새 함수 둘. 기존 함수(set_fan_image · fan_image_next)와 칸은 그대로 둔다(2026-12-09 사용자 지시 — DB 의 행·칸·함수는 지우지 않는다).
--   앱은 이 파일 뒤에 배포되는 판부터 set_fan_image_named 를 부른다. 그 전에 옛 앱이 set_fan_image 로 올린 사진(옛 꼴 이름)은
--   이름 옮기기 스크립트(scripts/move-fan-photo-names.mjs)가 옮긴다 — 순서는 docs/ops/fan-photo-rename.md.
--
-- 새 꼴: {팬 계정 id}/p-{판}-{무작위}.webp · {팬 계정 id}/bg-{판}-{무작위}.webp
--   무작위 = 암호학적 난수 16바이트(128비트)를 소문자 16진수 32자로. 앱이 만들고 DB 는 꼴만 본다.
--   경로 꼴의 정본은 앱의 src/entities/fan/model/fan-profile.ts(FAN_IMAGE_TOKEN_SHAPE · fanImagePath)다. 이 파일과 scripts/move-fan-photo-names.mjs 는
--   같은 꼴을 따로 적는다 — 정본을 고치면 같이 고친다(이미 적용된 이 파일은 고치지 않고 새 마이그레이션으로).

-- 판을 붙인다 — set_fan_image 와 같고, 경로에 무작위 글자가 들어간다. p_version 이 null 이면 사진을 뗀다(p_token 은 보지 않는다).
-- 돌려주는 값은 그전 경로(앱이 옛 파일을 지운다).
create or replace function public.set_fan_image_named(p_profile_id uuid, p_kind text, p_version integer, p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.profiles;
  v_old text;
  v_cur integer;
  v_new_path text;
begin
  if p_kind is null or p_kind not in ('photo', 'background') then
    raise exception '사진 종류는 photo·background 다' using errcode = '22023';
  end if;
  if p_version is not null and (p_token is null or p_token !~ '^[0-9a-f]{32}$') then
    raise exception '파일 이름의 무작위 글자는 16진수 32자다' using errcode = '22023';
  end if;
  select * into v from public.profiles p where p.id = p_profile_id and p.role = 'fan' for update;
  if not found then
    raise exception '팬 계정이 없다' using errcode = 'P0002';
  end if;
  if p_kind = 'photo' then
    v_old := v.fan_photo_path;
    v_cur := v.fan_photo_version;
  else
    v_old := v.fan_bg_path;
    v_cur := v.fan_bg_version;
  end if;
  if p_version is not null and p_version <> v_cur + 1 then
    raise exception '다른 요청이 사진을 먼저 바꿨다' using errcode = '40001';
  end if;
  v_new_path := case
    when p_version is null then null
    else v.id::text || '/' || case when p_kind = 'photo' then 'p-' else 'bg-' end || p_version::text || '-' || p_token || '.webp'
  end;
  if p_kind = 'photo' then
    update public.profiles p set fan_photo_path = v_new_path, fan_photo_version = v_cur + 1 where p.id = v.id;
  else
    update public.profiles p set fan_bg_path = v_new_path, fan_bg_version = v_cur + 1 where p.id = v.id;
  end if;
  return v_old;
end $$;

-- 이미 올라간 사진의 경로를 새 꼴로 바꾼다(이름 옮기기 스크립트 전용). 판 번호는 그대로다.
-- 지금 경로가 p_from 일 때만, p_to 가 같은 사람·같은 종류·같은 판의 새 꼴일 때만 바꾼다 — 그사이 사진을 바꿨으면 false(스크립트가 건너뛴다).
create or replace function public.move_fan_image_path(p_profile_id uuid, p_kind text, p_from text, p_to text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_ver text;
  n integer;
begin
  if p_kind is null or p_kind not in ('photo', 'background') then
    raise exception '사진 종류는 photo·background 다' using errcode = '22023';
  end if;
  v_prefix := p_profile_id::text || '/' || case when p_kind = 'photo' then 'p-' else 'bg-' end;
  -- 옛 꼴 {id}/p-{판}.webp 에서 판을 꺼낸다
  v_ver := substring(p_from from '^' || v_prefix || '([1-9][0-9]{0,8})\.webp$');
  if v_ver is null or p_to !~ ('^' || v_prefix || v_ver || '-[0-9a-f]{32}\.webp$') then
    raise exception '옮길 경로 꼴이 아니다' using errcode = '22023';
  end if;
  if p_kind = 'photo' then
    update public.profiles p set fan_photo_path = p_to where p.id = p_profile_id and p.role = 'fan' and p.fan_photo_path = p_from;
  else
    update public.profiles p set fan_bg_path = p_to where p.id = p_profile_id and p.role = 'fan' and p.fan_bg_path = p_from;
  end if;
  get diagnostics n = row_count;
  return n = 1;
end $$;

revoke all on function public.set_fan_image_named(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.move_fan_image_path(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.set_fan_image_named(uuid, text, integer, text) to service_role;
grant execute on function public.move_fan_image_path(uuid, text, text, text) to service_role;
