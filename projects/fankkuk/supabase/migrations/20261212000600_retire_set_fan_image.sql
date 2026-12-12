-- 옛 사진 붙이기 함수 set_fan_image 를 거부만 하게 한다 (my-account INV-A14 · S14e, docs/ops/fan-photo-rename.md 「마지막 단계」)
-- 이 함수는 무작위 글자 없는 옛 이름({팬 id}/p-{판}.webp)을 붙인다. 운영 앱은 2026-12-12 배포(08c8659e)부터 set_fan_image_named 만 부르고,
-- 운영에 옛 이름 팬 사진은 0장이다(같은 날 사용자 확인 — 사진 있는 팬 0 · fan-photos 파일 0 · 스크립트 미리 보기 0).
-- 함수는 지우지 않고 본문만 바꾼다(2026-12-09 사용자 「마이그레이션은 행·칸·함수를 지우지 않는다」). 이름·인자·권한(서버 키만)은 그대로다.
create or replace function public.set_fan_image(p_profile_id uuid, p_kind text, p_version integer)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  raise exception '옛 사진 붙이기 함수는 쓰지 않는다 — set_fan_image_named 를 쓴다' using errcode = '0A000';
end $fn$;

revoke all on function public.set_fan_image(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.set_fan_image(uuid, text, integer) to service_role;

notify pgrst, 'reload schema';
