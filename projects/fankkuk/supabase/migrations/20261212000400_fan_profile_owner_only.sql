-- 팬 프로필 읽기(fan_profile)를 그 팬 본인만 부르게 좁힌다 (카드 fankkuk-20261212-3-d4, 2026-12-12 「그렇게 하자」 · my-account INV-A13 개정).
-- 예전(2026-10-16, 카드 d91)에는 로그인 안 한 사람을 포함해 누구나 팬 id 로 사진 경로·배경 경로·자기소개를 읽었다.
-- 개인정보처리방침은 예전 판·새 판 모두 「누구나」라고 하지 않고, 새 판의 「팔로우한 크리에이터에게 프로필 표시」는
-- 시행일(fan_profile_visible_from, 2026-12-12) 전에는 사진을 주지 않는 my_follower_fans 가 맡는다 — 이 함수가 그 길을 우회하지 않게 한다.
-- 이 함수를 부르는 화면은 셋이고 모두 로그인한 팬 자신의 id 로 부른다(내 프로필 수정 · 홈 · 상단 바 사진).
-- 바꾸는 것은 함수 본문과 실행 권한뿐이다. 행·칸·함수를 지우지 않고, 돌려주는 네 칸의 모양도 그대로다.

create or replace function public.fan_profile(p_profile_id uuid)
returns table (nickname text, photo_path text, bg_path text, intro text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- 본인이 아니면 거부한다 — 빈 결과가 아니라 권한 오류로, 부른 쪽이 「없는 팬」과 「못 읽음」을 섞지 않게.
  if auth.uid() is null or p_profile_id is distinct from auth.uid() then
    raise exception 'fan_profile: 본인 프로필만 읽을 수 있습니다' using errcode = '42501';
  end if;
  return query
    select p.nickname, p.fan_photo_path, p.fan_bg_path, p.fan_intro
    from public.profiles p
    where p.id = p_profile_id and p.role = 'fan';
end;
$$;

revoke all on function public.fan_profile(uuid) from public;
revoke execute on function public.fan_profile(uuid) from anon;
grant execute on function public.fan_profile(uuid) to authenticated;
