-- 크리에이터 배경사진을 PC(2.8:1)·모바일(2:1) 두 장으로 저장한다 (docs/specs/creator-link.md INV-E9 — 2026-12-06 사용자 결정).
--
-- 왜: 상세 페이지는 화면 폭 1024 이상에서 2.8:1, 그 아래와 크리에이터 카드에서 2:1 로 배경을 보여 준다. 한 장으로는 두 모양에 다 맞지 않아,
--   크리에이터가 같은 사진에서 PC 구역·모바일 구역을 따로 잘라 올린다.
--
-- 무엇을 바꾸나
--   1) creators_bg_path_shape 제약 — 경로 꼴 {ID}/bg-{판}.webp(예전 한 장)에 더해 {ID}/bgm-{판}.webp(모바일 짝이 있는 PC 사진)를 받는다.
--      모바일 짝 {ID}/bgm-{판}-m.webp 는 DB 에 적지 않는다 — 파일 이름으로 정해진다(서버가 같은 판으로 함께 올리고 함께 지운다).
--      그래서 배경 경로를 돌려주는 공개 읽기 함수들은 그대로 둔다.
--   2) set_creator_image — 20261205000010 의 정의를 그대로 옮기고 p_pair(기본 false)를 끝에 더했다. p_pair 가 true 면 배경 경로를 bgm- 로 만든다.
--      받는 값이 늘어 함수 모양이 바뀌므로 옛 모양(4개)을 지우고 새로 만든다 — 옛 서버 코드(3개 이름 붙여 부름)도 기본값으로 그대로 맞는다.
--
-- 적용 순서: 이 마이그레이션을 먼저, 새 서버 코드를 그다음에. 새 코드가 짝을 올리며 p_pair 를 보내는데 옛 함수가 남아 있으면 배경 올리기가 거부된다.
--   이 마이그레이션만 먼저 적용된 동안은 옛 코드가 그대로 한 장(bg-)으로 저장한다.
-- 여러 번 돌려도 결과가 같다(제약은 지우고 다시, 함수는 if exists 로 지우고 다시).

-- ── 1) 제약 ─────────────────────────────────────────────────────────────────────

alter table public.creators drop constraint if exists creators_bg_path_shape;
alter table public.creators add constraint creators_bg_path_shape
  check (bg_path is null
         or bg_path = id::text || '/bg-' || bg_version::text || '.webp'
         or bg_path = id::text || '/bgm-' || bg_version::text || '.webp');

-- ── 2) 붙이기·떼기 함수 ─────────────────────────────────────────────────────────

drop function if exists public.set_creator_image(uuid, text, integer, boolean);

-- p_version 이 있으면 그 판의 파일을 붙이고, null 이면 뗀다(판은 그래도 하나 올린다 — 미리보기 주소가 바뀌게).
-- 돌려주는 값: 옛 파일 경로(없으면 null — 서버가 저장소에서 지운다. bgm- 면 서버가 모바일 짝도 지운다)와 바꾼 뒤의 미리보기 고르기.
-- 그 사이 다른 요청이 판을 올렸으면 40001. p_rights_checked 는 받기만 하고 쓰지 않는다(옛 서버 코드와 맞추려고 남긴 자리).
-- p_pair: 배경사진에 모바일 짝(같은 판의 -m 파일)을 함께 올렸는가 — 심볼에는 쓰지 않는다.
create or replace function public.set_creator_image(p_profile_id uuid, p_kind text, p_version integer, p_rights_checked boolean default false, p_pair boolean default false)
returns table (old_path text, preview_pick text)
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_creator public.creators;
  v_old text;
  v_now_version integer;
  v_pick text;
begin
  if p_kind is null or p_kind not in ('background', 'symbol') then
    raise exception '사진 종류는 background·symbol 이다' using errcode = '22023';
  end if;
  if coalesce(p_pair, false) and p_kind <> 'background' then
    raise exception '짝 사진은 배경사진에만 있다' using errcode = '22023';
  end if;
  select * into v_creator from public.creators c where c.profile_id = p_profile_id for update;
  if not found then
    raise exception '크리에이터 줄이 없다' using errcode = 'P0002';
  end if;

  if p_kind = 'background' then
    v_old := v_creator.bg_path;
    v_now_version := v_creator.bg_version;
  else
    v_old := v_creator.symbol_path;
    v_now_version := v_creator.symbol_version;
  end if;
  if p_version is not null and p_version <> v_now_version + 1 then
    raise exception '다른 요청이 사진을 먼저 바꿨다' using errcode = '40001';
  end if;

  if p_kind = 'background' then
    update public.creators c
    set bg_path = case
          when p_version is null then null
          when coalesce(p_pair, false) then c.id::text || '/bgm-' || p_version::text || '.webp'
          else c.id::text || '/bg-' || p_version::text || '.webp'
        end,
        bg_version = v_now_version + 1,
        bg_updated_at = now()
    where c.id = v_creator.id
    returning c.preview_pick into v_pick;
  elsif p_version is null then
    update public.creators c
    set symbol_path = null, symbol_version = v_now_version + 1, symbol_updated_at = now(), symbol_rights_at = null, preview_pick = 'photo'
    where c.id = v_creator.id
    returning c.preview_pick into v_pick;
  else
    -- INV-E12: 체크 없이 붙인다. 옛 심볼에 남은 체크 시각은 지운다
    update public.creators c
    set symbol_path = c.id::text || '/sym-' || p_version::text || '.webp', symbol_version = p_version,
        symbol_updated_at = now(), symbol_rights_at = null
    where c.id = v_creator.id
    returning c.preview_pick into v_pick;
  end if;
  return query select v_old, v_pick;
end $fn$;

revoke all on function public.set_creator_image(uuid, text, integer, boolean, boolean) from public, anon, authenticated;
grant execute on function public.set_creator_image(uuid, text, integer, boolean, boolean) to service_role;

notify pgrst, 'reload schema';
