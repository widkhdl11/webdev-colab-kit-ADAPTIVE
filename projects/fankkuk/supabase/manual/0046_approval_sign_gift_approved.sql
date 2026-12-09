-- 0046 승인 알림 — 승인하면 보낸 팬에게 「선물 승인」 알림 줄 하나 (2026-12-10 알림 채널 정리, DECISIONS 2026-12-09).
-- 스펙: docs/specs/notifications.md INV-N24 · approval-signature.md INV-S7·S12(승인 입구는 그대로)
--
-- 사람이 직접 적용한다(승인 함수가 개인정보 구역 pii.creator_addresses 를 읽는다). 에이전트는 로컬에도 적용하지 않는다.
-- 0028 뒤에 적용한다 — 0028 이 같은 함수를 만들므로, 0028 을 이 파일 뒤에 다시 돌리면 알림 줄이 빠진다.
-- 마이그레이션 20261210000100_alert_channel_cleanup.sql 뒤에 적용한다 — 그 파일이 발송 줄 종류에 gift_approved 를 더한다.
--   그 전에 적용하면 승인할 때 발송 줄 종류 검사에 걸려 승인이 실패한다(파일 첫 검사가 막는다).
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0046.sh
-- 운영: 마이그레이션 20261210000100 을 적용한 뒤 Supabase SQL 편집기에 이 파일 내용을 그대로 붙여 넣어 실행한다.
-- 확인: npx vitest run --config vitest.integration.config.mts alert-channel-cleanup notifications-db
--   → 「INV-N24」 승인 알림 시험이 적용 전에는 실패하고(승인해도 gift_approved 줄이 없다) 적용 뒤에는 통과한다.
--
-- 무엇을 바꾸나 — settle_approval_sign 은 0028 의 정의 그대로에 승인 직후 알림 줄 넣기 한 줄만 더한다.
--   알림 줄은 승인과 같은 처리 안에서 들어간다 — 승인이 되돌려지면 줄도 없다. 이미 승인된 요청(already)·실패 갈래에서는 넣지 않는다.

begin;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification_outbox'::regclass
      and contype = 'c' and pg_get_constraintdef(oid) like '%gift_approved%'
  ) then
    raise exception '마이그레이션 20261210000100_alert_channel_cleanup.sql 을 먼저 적용하세요 (발송 줄 종류에 gift_approved 가 없습니다)';
  end if;
  if to_regprocedure('public.settle_approval_sign(uuid,uuid,text,text,timestamptz,text)') is null then
    raise exception 'manual/0028_approval_sign_requests.sql 을 먼저 적용하세요';
  end if;
end $$;

create or replace function public.settle_approval_sign(
  p_actor_id uuid,
  p_sign_request_id uuid,
  p_signed_plaintext text,
  p_signature text,
  p_signed_at timestamptz,
  p_method text
)
returns text
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_sr public.approval_sign_requests;
  v_req public.approval_requests;
  v_order public.orders;
  v_now timestamptz := now();
begin
  -- INV-S11: 승인하는 사람이 그 주문의 크리에이터일 때만. 아니면 없는 요청과 같은 답(S17d).
  select r.* into v_sr
  from public.approval_sign_requests r
  join public.approval_requests q on q.request_id = r.approval_request_id
  join public.orders o on o.id = q.order_id
  join public.creators c on c.id = o.creator_id
  where r.id = p_sign_request_id and p_actor_id is not null and c.profile_id = p_actor_id;
  if v_sr.id is null then
    return 'not_found';
  end if;

  -- 잠그는 순서는 서명 요청 만들기와 같다: 승인 요청 → 서명 요청(같은 서명이 동시에 두 번 와도 승인은 한 번, INV-S5)
  select q.* into v_req from public.approval_requests q where q.request_id = v_sr.approval_request_id for update;
  select r.* into v_sr from public.approval_sign_requests r where r.id = p_sign_request_id for update;
  if v_req.status = 'approved' then
    return 'already';
  end if;
  if v_sr.state = 'expired' then
    return 'sign_expired';
  end if;
  if v_sr.state <> 'pending' then
    return 'sign_failed';
  end if;
  -- INV-S17: 만든 때부터 5분이 지난 요청의 결과는 받지 않는다(S17c)
  if v_now > v_sr.expires_at then
    update public.approval_sign_requests r set state = 'expired', finished_at = v_now where r.id = v_sr.id;
    return 'sign_expired';
  end if;

  -- INV-S2·S11: 서명된 원문은 저장한 원문과 같아야 하고(바이트 그대로), 방식은 요청 때와 같아야 하고, 가짜는 허용 줄이 있는 DB 에서만.
  -- 게이트웨이 거래 ID 없이 온 결과는 게이트웨이를 거치지 않은 것이다.
  if p_method is null or p_method not in ('kakao', 'fake') or p_method <> v_sr.method
     or (p_method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures'))
     or v_sr.gateway_tx_id is null
     or p_signed_plaintext is distinct from v_sr.plaintext
     or p_signature is null or char_length(p_signature) not between 1 and 65536
     or p_signed_at is null then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'signature_mismatch';
  end if;

  select o.* into v_order from public.orders o where o.id = v_req.order_id;
  -- INV-S6 (2026-10-10): 대기 중인데 결제 완료부터 168시간이 지났으면 「기한 지남」 — 반려는 자동 처리가 한다
  if v_req.status = 'waiting' and v_order.approved_at is null and v_now >= v_order.registered_at + interval '168 hours' then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'expired';
  end if;
  if v_req.status <> 'waiting'
     or v_order.approved_at is not null
     or v_order.status not in ('registered', 'received', 'labeled', 'inspected')
     or v_order.inspection_result is not distinct from 'returned'
     or v_now >= v_order.registered_at + interval '168 hours' then
    update public.approval_sign_requests r set state = 'failed', finished_at = v_now where r.id = v_sr.id;
    return 'not_approvable';
  end if;
  -- INV-S13 (2026-10-14): 받는 주소를 등록하지 않은 크리에이터는 승인하지 못한다. 서명 요청은 기한까지 그대로 둔다 —
  -- 주소를 등록하고 「승인 요청 보내기」를 다시 누르면 같은 요청을 이어 기다린다.
  if not exists (select 1 from pii.creator_addresses a where a.creator_id = v_order.creator_id) then
    return 'no_address';
  end if;

  perform set_config('fankkuk.approving', 'on', true);
  update public.approval_requests q set status = 'approved', decided_at = v_now where q.id = v_req.id;
  update public.orders o set approved_at = v_now where o.id = v_req.order_id;
  perform set_config('fankkuk.approving', '', true);
  -- INV-S12: 승인과 서명 저장은 한 처리. 서명값·원문 해시·서명 시각·방식만 — 원문은 서명 요청 줄에 있다
  insert into public.approval_signatures (request_id, signed_content, signer_id, content_hash, signature, method, signed_at, sign_request_id)
  values (v_req.request_id, null, null,
          encode(extensions.digest(convert_to(v_sr.plaintext, 'UTF8'), 'sha256'), 'hex'),
          p_signature, p_method, p_signed_at, v_sr.id);
  update public.approval_sign_requests r set state = 'signed', finished_at = v_now where r.id = v_sr.id;
  -- 알림 INV-N24 (2026-12-09): 승인했다고 그 주문의 보낸 팬에게 한 번. 본문의 크리에이터 공개 이름은 꺼낼 때 DB 가 넣는다(notification_claim)
  perform public.notification_enqueue('gift_approved', v_req.order_id, null, 1::smallint, v_order.fan_id, v_now);
  return 'approved';
end;
$fn$;

revoke all on function public.settle_approval_sign(uuid, uuid, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.settle_approval_sign(uuid, uuid, text, text, timestamptz, text) to service_role;

commit;
