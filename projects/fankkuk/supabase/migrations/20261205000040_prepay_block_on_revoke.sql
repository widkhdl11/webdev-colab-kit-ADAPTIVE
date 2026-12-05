-- 승인 취소 뒤에는 결제 전 주문의 결제가 시작되지 않는다 (docs/specs/creator-verification.md INV-V10·V24, payment.md INV-M22 ⑥ — 2026-12-05).
--
-- 왜: 12-04(20261204000040)부터 인증 전 크리에이터에게 가는 새 등록은 막혔지만, 취소 직전에 등록만 되고 결제 전인 주문은
--   24시간 안에 결제 확정(claim_payment)·이어 하기(resume_gift_payment)로 결제가 끝날 수 있었다. 「채널 주인 아님」으로 취소된 사칭 계정에
--   걸린 주문이 그렇게 결제되면 돈이 그 계정 몫으로 들어간다. 사용자 「추천대로」 — 사유와 관계없이 막는다.
--   받는 크리에이터의 이용 정지는 이 규칙이 아니다 — member-suspension INV-MS9 그대로(사용자 「인증취소는 그냥 인증 취소다. 정지는 따로 한다」).
--
-- 무엇을 바꾸나
--   1) resume_gift_payment — 지금까지 그대로 이어 하기가 열려 있는 주문(gift_payment_resumable)인데 받는 크리에이터가 확인됨이 아니면
--      FKV22(등록 함수와 같은 「인증 전」 코드). 결제 번호를 바꾸지 않는다.
--      지금 할 일 「결제 미완료」 줄·보낸 선물 카드·선물 상세는 그대로 보인다 — 그 셋이 쓰는 판정(gift_payment_resumable)은 건드리지 않는다.
--      판정에 인증을 넣으면 줄만이 아니라 카드와 상세(404)까지 사라져 팬이 이유 없이 주문을 잃는다(2026-12-05 코드 리뷰). 누르면 이유를 듣는다.
--   2) claim_payment — 팬 선물 첫 결제 줄이면 받는 크리에이터 행을 공유 잠금(for share)으로 잡은 뒤 확인됨을 보고, 아니면 FKV22.
--      INV-V24: 승인 취소 본체(cv_revoke)는 같은 행을 for no key update 로 잡으므로 둘은 서로 기다린다 — 취소가 먼저면 이 함수는 기다렸다가
--      취소 뒤의 값을 읽고, 이 함수가 먼저면 취소가 기다린다. 그래서 취소가 끝난 뒤에 승인 중이 된 결제 전 주문의 결제는 없다.
--      차액 등 다른 종류의 줄은 이 판정을 하지 않는다(결제까지 끝난 주문의 일 — INV-V10 「결제까지 끝난 주문은 그대로」). 나머지 조건은 지금 그대로.
--      plpgsql 로 바꾸는 이유: 잠금을 잡은 뒤의 문장이 새로 읽어야 한다(sql 함수 한 문장 안에서는 잠금 전 값으로 판정한다).
--      이 함수를 stable 로 표시하지 않는다 — stable 이면 함수 전체가 한 스냅숏으로 읽어 잠금 뒤에도 취소 전 값을 본다(기본값 volatile 이라 문장마다 새로 읽는다).

-- ── 1) 이어 하기 ──
create or replace function public.resume_gift_payment(p_order_no text)
returns table (toss_order_id text, amount_krw integer, order_no text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_order public.orders;
  v_pay public.payments;
  v_new text;
begin
  select o.* into v_order from public.orders o where o.order_no = p_order_no and o.fan_id = auth.uid();
  if v_order.id is null then
    raise exception '결제할 주문을 찾을 수 없다' using errcode = 'P0002';
  end if;
  -- 결제 줄을 잠근다 — 결제 확정 시작(claim_payment)·24시간 닫기와 같은 줄이라 둘 중 하나만 반영된다(S22b·S15c)
  select p.* into v_pay from public.payments p where p.order_id = v_order.id and p.kind = 'initial' for update;
  if v_pay.id is null then
    raise exception '결제할 주문을 찾을 수 없다' using errcode = 'P0002';
  end if;
  if v_pay.status = 'confirming' and v_order.status = 'pending_payment' then
    raise exception '결제를 처리하고 있다' using errcode = 'P0024';
  end if;
  if not public.gift_payment_resumable(v_pay, v_order) then
    raise exception '결제할 주문을 찾을 수 없다' using errcode = 'P0002';
  end if;
  -- creator-verification INV-V10 (2026-12-05): 열려 있어도 받는 크리에이터의 승인이 취소됐으면 「인증 전」 — 자기 주문에만 알려 준다(위에서 보낸 사람 확인).
  -- 결제 확정 시작(claim_payment)이 잠금을 잡고 다시 보므로 여기는 잠그지 않는다 — 여기는 결제창을 띄우기 전에 이유를 알리는 자리다
  if not exists (select 1 from public.creators c where c.id = v_order.creator_id and c.identity_verified) then
    raise exception '채널 인증이 취소된 크리에이터라 결제할 수 없다' using errcode = 'FKV22';
  end if;

  v_new := 'pay_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.payment_superseded_attempts (toss_order_id, payment_id) values (v_pay.toss_order_id, v_pay.id);
  -- 금액·칸·처음 만든 때는 그대로 — 결제 번호와 상태만
  update public.payments p
  set toss_order_id = v_new, status = 'pending', payment_key = null, settled_at = null
  where p.id = v_pay.id;
  return query select v_new, v_pay.amount_krw, v_order.order_no;
end $$;
revoke all on function public.resume_gift_payment(text) from public, anon;
grant execute on function public.resume_gift_payment(text) to authenticated;

-- ── 2) 결제 확정 시작 ──
create or replace function public.claim_payment(p_toss_order_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_creator uuid;
begin
  select p.* into v_pay from public.payments p where p.toss_order_id = p_toss_order_id;
  if v_pay.id is null or v_pay.status <> 'pending' then
    return false;
  end if;
  if v_pay.kind = 'initial' then
    -- 팬 선물 첫 결제 줄만 24시간을 본다. 다른 줄은 지금 그대로(차액·역조공은 각자의 확정 시작 함수가 판정)
    if now() >= v_pay.created_at + interval '24 hours' then
      return false;
    end if;
    -- creator-verification INV-V10·V24 (2026-12-05): 받는 크리에이터 행을 공유 잠금으로 잡은 뒤(승인 취소와 서로 기다린다) 확인됨을 본다
    select o.creator_id into v_creator from public.orders o where o.id = v_pay.order_id;
    perform 1 from public.creators c where c.id = v_creator for share;
    if not exists (select 1 from public.creators c where c.id = v_creator and c.identity_verified) then
      raise exception '채널 인증이 취소된 크리에이터라 결제를 시작할 수 없다' using errcode = 'FKV22';
    end if;
  end if;
  -- INV-M5: 결제 대기인 줄만 승인 중으로 — 조건부 갱신 한 문장. 이어 하기가 그사이 번호를 바꿨으면 맞는 줄이 없다
  update public.payments as p set status = 'confirming', confirming_at = now()
  where p.id = v_pay.id and p.toss_order_id = p_toss_order_id and p.status = 'pending'
    -- member-suspension INV-MS3: 내는 팬이 이용 정지면 승인하지 않는다. 받는 크리에이터의 정지는 보지 않는다(INV-MS9)
    and not exists (select 1 from public.orders o where o.id = p.order_id and public.account_suspended(o.fan_id));
  return found;
end $$;
