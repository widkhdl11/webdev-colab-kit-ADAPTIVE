-- 선물함 결제 기한을 하나로 (revgift-box INV-GB18 2026-12-05 개정, 사용자 「A로하자」)
-- 바뀌는 값은 pay_due_hours 72 → 168 하나다. 반송 시각(unpaid_return_hours 168)은 그대로라 크리에이터가 결제할 수 있는 기간은 줄지 않는다.
-- 예약 작업(revgift_box_tick)은 손대지 않는다 — ⑥ 결제 기한 지남 표시와 ⑦ 착불 반송이 같은 168시간을 보므로, 같은 처리에서
-- 결제 「승인 중」이 없으면 곧바로 반송되고, 승인 중이면 결제 기한 지남으로 남아 결과를 기다린다(INV-GB19 그대로).
-- 명세서·선물함 화면의 결제 기한(pay_due_at)도 이 값을 읽으므로 같이 7일로 보인다.

create or replace function public.revgift_box_rules()
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'capacity_max', 100,        -- INV-GB3 받을 인원
    'name_max', 14,             -- INV-GB3 이름 (Q3, 2026-11-11 40 → 14)
    'description_max', 30,      -- 간단한 설명(2026-11-11 100 → 30)
    'early_max_rank', 50,       -- INV-GB14 초기 크리에이터(혜택은 계정을 유지하는 동안 — 2026-11-09)
    'early_monthly_lines', 30,  -- INV-GB15 한 달 300원 줄
    'personal_max_krw', 100000, -- INV-GB16 개인접수 실비 상한 (Q13)
    'cod_max_krw', 100000,      -- INV-GB13 착불 큰 상자 택배비 상한 (Q13)
    'tier_limits', jsonb_build_array(                                   -- INV-GB12 실측 구간(작은 것부터)
      jsonb_build_object('tier', 'xsmall', 'size_cm', 80, 'weight_kg', 2),
      jsonb_build_object('tier', 'small', 'size_cm', 100, 'weight_kg', 5),
      jsonb_build_object('tier', 'medium', 'size_cm', 120, 'weight_kg', 10),
      jsonb_build_object('tier', 'large', 'size_cm', 140, 'weight_kg', 15)),
    'carton_count_max', 100,    -- INV-GB11 보낸 상자 수(1 이상 — 상한은 선물함 받을 인원과 같게)
    'carton_wait_hours', 168,   -- INV-GB11 첫 큰 상자 입고 뒤 도착 안 함까지
    'awaiting_box_hours', 720,  -- INV-GB1 Q10 「다음」 뒤 큰 상자가 하나도 없으면 자동 취소
    'hold_hours', 168,          -- INV-GB12 Q11 확인 필요 카드 기한
    'cancelled_arrival_hours', 168, -- INV-GB23 취소한 선물함 상자 카드 기한
    'pay_due_hours', 168,       -- INV-GB18 결제 기한 = 반송 시각(2026-12-05 72 → 168, 기한 하나). 결제 기한 지남은 승인 중이라 반송을 미룬 선물함에만
    'unpaid_return_hours', 168, -- INV-GB19 명세서 발행 + 168시간까지 결제가 없으면 착불 반송
    'pending_payment_hours', 24, -- INV-GB18 결제 대기는 만든 지 24시간이 지나면 닫힌다(payment INV-M15)
    'copy_after_ship_hours', 72, -- INV-GB20 출고 확정 + 72시간에 사본 삭제(reverse-gift INV-R9)
    'print_max', 3              -- INV-GB20 한 신청에 주소 열기 최대 3회(다시 출력 포함)
  )
$$;

-- 이미 「결제 기한 지남」인 선물함(옛 규칙으로 72시간에 바뀐 것)을 결제 요청으로 되돌린다 — 새 화면은 결제 기한 지남에 결제 버튼을 두지 않으므로,
-- 168시간 전이면 결제할 수 있는데 길이 없어진다(2026-12-05 보안 리뷰). 새 규칙에서는 168시간 전에 결제 기한 지남이 생기지 않아 다시 돌려도 바뀌는 줄이 없다.
update public.revgift_boxes
set status = 'invoiced'
where status = 'overdue'
  and clock_timestamp() < invoiced_at + make_interval(hours => (public.revgift_box_rules() ->> 'unpaid_return_hours')::integer);
