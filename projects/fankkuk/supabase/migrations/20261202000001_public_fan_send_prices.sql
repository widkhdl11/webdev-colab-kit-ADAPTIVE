-- 「팬에게 보내기」 공개 요금 읽기 (2026-12-02 사용자 — 이용약관 제12조·FAQ·크리에이터 이용 안내가 금액을 설정값에서 읽어 보여 준다).
-- 로그인 전에도 읽는다. 돌려주는 것은 공개하기로 한 값뿐이다 — 구간별 택배비(fan_send_fees) · 서비스료 정가와 초기 크리에이터 서비스료 ·
-- 초기 크리에이터 인원·한 달 건수(revgift_box_rules 의 고정 값) · 제주·도서 할증. 택배사 계약 원가·순번·사용 건수는 없다.
-- 표 권한은 그대로다(20261114000020 — anon·authenticated·service_role 모두 표를 직접 읽지 못한다). 이 함수만 표 소유자 권한으로 읽는다.
-- 다시 돌려도 결과가 같다.

create or replace function public.public_fan_send_prices()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'fees', (select jsonb_object_agg(f.tier, f.fee_krw) from public.fan_send_fees f),
    'service_fee_krw', s.box_service_fee_krw,
    'early_fee_krw', s.box_early_service_fee_krw,
    'early_max_rank', (public.revgift_box_rules() ->> 'early_max_rank')::integer,
    'early_monthly_lines', (public.revgift_box_rules() ->> 'early_monthly_lines')::integer,
    'surcharge', (select jsonb_object_agg(x.region, x.fee_krw) from public.surcharge_fees x)
  )
  from public.pricing_settings s;
$$;

revoke all on function public.public_fan_send_prices() from public;
grant execute on function public.public_fan_send_prices() to anon, authenticated, service_role;
