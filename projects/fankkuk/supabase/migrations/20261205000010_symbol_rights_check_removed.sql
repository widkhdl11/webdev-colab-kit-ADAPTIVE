-- 팬마크(팬덤 심볼)의 권리 확인 체크를 없앤다 (docs/specs/creator-link.md INV-E12 — 2026-12-05 다시 씀).
--
-- 왜: 2026-12-05 사용자 결정으로 팬마크 업로드의 체크 칸(「직접 제작했거나 사용 권한이 있는 이미지입니다」)을 빼고,
--   업로드 버튼 아래 안내 목록의 마지막 줄(「직접 만들었거나 사용 권한이 있는 이미지만 올려 주세요. 권리를 침해한 이미지는 삭제될 수 있습니다.」)로 바꿨다.
--   크리에이터가 체크하지 않으므로 「체크한 시각」도 더 남기지 않는다.
--
-- 무엇을 바꾸나
--   1) creators_symbol_path_shape 제약 — 「심볼이 있으면 체크 시각도 있어야 한다」를 빼고 경로 모양만 본다.
--   2) set_creator_image — 20261014000005 의 정의를 그대로 옮기고 두 군데만 바꿨다: P0095(체크 없음) 거부를 지웠고,
--      심볼을 붙일 때 symbol_rights_at 을 now() 가 아니라 null 로 둔다(옛 심볼에 남은 체크 시각이 새 심볼에 붙어 있지 않게).
--      받는 값의 모양(p_rights_checked 포함)은 그대로 둔다 — 옛 서버 코드가 이 값을 보내도 오류 없이 무시한다.
--
-- 그대로 두는 것: symbol_rights_at 칸. 2026-12-05 전에 올린 심볼의 체크 시각은 그 심볼을 바꾸거나 지울 때까지 남는다
--   (탈퇴·보관 기한 정리 함수들이 이 칸을 null 로 지우므로 칸을 지우면 그 함수들이 깨진다).
--
-- 적용 순서: 이 마이그레이션을 먼저, 새 서버 코드를 그다음에. 새 코드는 체크 값을 보내지 않아서, 옛 함수(P0095)가 남아 있으면 팬마크 업로드가 거부된다.
--   반대로 이 마이그레이션만 먼저 적용된 동안은 옛 화면(체크 칸)이 그대로 동작한다 — 체크 시각만 남지 않는다.

-- ── 1) 제약 ─────────────────────────────────────────────────────────────────────

alter table public.creators drop constraint if exists creators_symbol_path_shape;
alter table public.creators add constraint creators_symbol_path_shape
  check (symbol_path is null or symbol_path = id::text || '/sym-' || symbol_version::text || '.webp');

comment on column public.creators.symbol_rights_at is
  '2026-12-05 전에 팬마크를 올리며 권리 확인 체크를 한 시각. 그 뒤로는 체크가 없어 새로 쓰지 않는다(INV-E12). 심볼을 바꾸거나 지우면 null.';

-- ── 2) 붙이기·떼기 함수 ─────────────────────────────────────────────────────────

-- p_version 이 있으면 그 판의 파일을 붙이고, null 이면 뗀다(판은 그래도 하나 올린다 — 미리보기 주소가 바뀌게).
-- 돌려주는 값: 옛 파일 경로(없으면 null — 서버가 저장소에서 지운다)와 바꾼 뒤의 미리보기 고르기. 그 사이 다른 요청이 판을 올렸으면 40001.
-- p_rights_checked 는 받기만 하고 쓰지 않는다(옛 서버 코드와 맞추려고 남긴 자리).
create or replace function public.set_creator_image(p_profile_id uuid, p_kind text, p_version integer, p_rights_checked boolean default false)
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
    set bg_path = case when p_version is null then null else c.id::text || '/bg-' || p_version::text || '.webp' end,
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

revoke all on function public.set_creator_image(uuid, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.set_creator_image(uuid, text, integer, boolean) to service_role;

notify pgrst, 'reload schema';
