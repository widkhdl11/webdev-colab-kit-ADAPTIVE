-- 되돌리기: 20261130000001_approval_attestation 적용 전 운영의 invoice_print_context 정의 (2026-11-30 운영에서 읽기 전용으로 받음)
-- 권한(적용 전): {postgres=X/postgres,address_decryptor=X/postgres} — create or replace 는 권한을 바꾸지 않는다.
-- 이 파일만 돌리면 송장 재료에서 sign_request_id·attestation 두 칸이 빠진다. 표·도장 함수는 남겨도 해가 없다(추가만 되는 빈 표).
-- 표·함수까지 지우려면 아래 주석의 세 줄을 함께 돌린다.
--   drop function if exists public.record_approval_attestation(uuid, uuid, text);
--   drop table if exists public.approval_attestations;
--   drop function if exists public.approval_attestations_append_only();

CREATE OR REPLACE FUNCTION public.invoice_print_context(p_qr text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.office_parcels;
  r jsonb;
begin
  if p_qr is null or p_qr !~ '^Q-[0-9]{6}$' then
    raise exception 'QR 꼴이 아니다' using errcode = '22023';
  end if;
  select * into v from public.office_parcels where qr_code = p_qr;
  if v.id is null then
    return null;
  end if;
  if v.box_id is null then
    return jsonb_build_object('kind', 'share');
  end if;
  select jsonb_build_object(
    'kind', 'gift',
    'order_id', o.id,
    'box_id', b.id,
    'order_no', o.order_no,
    'order_status', o.status,
    'parcel_state', v.state,
    'creator_profile_id', c.profile_id,
    'difference_unpaid', exists (select 1 from public.payments d where d.order_id = o.id and d.kind = 'difference' and d.status <> 'done'),
    -- INV-P5: 이 상자에서 주소를 연 횟수 = 연 줄 − 돌려준 줄(INV-P15)
    'decrypt_count', (select count(*) from public.decrypt_log l where l.box_id = b.id and l.result = 'opened')
                   - (select count(*) from public.decrypt_releases rl where rl.box_id = b.id),
    'signature_present', s.id is not null and (s.signature is not null or s.signed_content is not null),
    -- INV-P4 (a): 서명값 그대로 — kakao 면 송장 출력 함수(게이트웨이)가 전자서명문을 다시 검증한다
    'signature', s.signature,
    'signer_method', s.method,
    'recorded_hash', coalesce(s.content_hash, case when s.signed_content is not null
                       then encode(extensions.digest(convert_to(s.signed_content, 'UTF8'), 'sha256'), 'hex') end),
    'approval_plaintext', coalesce(sr.plaintext, s.signed_content)
  ) into r
  from public.boxes b
  join public.orders o on o.id = b.order_id
  join public.creators c on c.id = o.creator_id
  -- INV-AC3: 그 주문의 무효가 아닌(취소 기록에 걸리지 않은) 가장 최근 서명 하나
  left join lateral (
    select s0.*
    from public.approval_requests q
    join public.approval_signatures s0 on s0.request_id = q.request_id
    where q.order_id = o.id
      and not exists (select 1 from public.approval_cancellations x where x.signature_id = s0.id)
    order by s0.signed_at desc, s0.id desc
    limit 1
  ) s on true
  left join public.approval_sign_requests sr on sr.id = s.sign_request_id and sr.state = 'signed'
  where b.id = v.box_id;
  return r;
end $function$
;
