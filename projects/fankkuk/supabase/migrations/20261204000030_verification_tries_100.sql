-- creator-verification INV-V15: 한 계정·한 채널의 확인 요청 한도를 10번에서 100번으로 늘린다(2026-12-04 사용자 결정
-- 「그냥 100번 할 수 있게 해. 악의적으로 많이 요청하면 그때 정지나 경고 먹이면 되지」).
-- 한도는 이 함수 한 곳에서 읽는다 — 요청 거부(request_creator_verification)와 남은 횟수 계산이 같은 값을 본다.
-- 함수 본문만 바꾼다. 다시 돌려도 결과가 같다.

create or replace function public.cv_verification_tries()
returns integer
language sql immutable set search_path = ''
as $$ select 100; $$;
revoke all on function public.cv_verification_tries() from public, anon, authenticated;
