-- 초기 크리에이터 본인 혜택 상태 읽기(revgift-box INV-GB25 · S25~S25d, 결정 카드 fankkuk-20261210-2-d1 「추천대로」 2026-12-10).
--
-- 로그인 뒤 홈 역할별 구역의 한 줄(docs/ux/pages/home.md `member-early`)이 읽는다. 돌려주는 값은 넷뿐이다.
--   rank          : 자기 순번(1~50)
--   left_lines    : 이번 달(한국 시간 달력 달) 300원 줄의 남은 건수 = 한도 − 그 달 사용, 0 아래로 내려가지 않는다
--   monthly_lines : 한 달 한도(revgift_box_rules 의 early_monthly_lines)
--   early_fee_krw : 지금 초기 크리에이터 서비스료(요금 설정값 — 요금 화면이 이미 공개하는 값)
-- 인자를 받지 않는다 — 로그인 계정(auth.uid())의 크리에이터만 본다. 다른 크리에이터의 순번·사용량을 읽는 길은 없다(S25d).
-- 혜택 기간 밖(순번 없음·탈퇴 — early_creator_active 와 같은 판정)·팬·크리에이터 아님이면 null.
-- 월 사용 줄·달 기준은 명세서 생성·요금표(revgift_box_price_table)와 같은 식이다 — 읽기와 명세서가 다른 수를 말하지 않게.
-- 순번 표·월 사용 표의 권한은 바꾸지 않는다. 손님(anon)은 실행하지 못한다(S25c).

create or replace function public.my_early_creator_status()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'rank', e.rank::integer,
    'left_lines', greatest(0, (public.revgift_box_rules() ->> 'early_monthly_lines')::integer
                   - coalesce((select u.used::integer from public.early_creator_monthly_usage u
                               where u.creator_id = c.id
                                 and u.month = date_trunc('month', now() at time zone 'Asia/Seoul')::date), 0)),
    'monthly_lines', (public.revgift_box_rules() ->> 'early_monthly_lines')::integer,
    'early_fee_krw', s.box_early_service_fee_krw)
  from public.creators c
  join public.early_creators e on e.creator_id = c.id
  cross join public.pricing_settings s
  where auth.uid() is not null
    and c.profile_id = auth.uid()
    and public.early_creator_active(c.id, now());
$$;
revoke all on function public.my_early_creator_status() from public, anon, service_role;
grant execute on function public.my_early_creator_status() to authenticated;
