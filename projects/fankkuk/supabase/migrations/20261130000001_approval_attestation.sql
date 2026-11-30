-- 승인 서명 확인 도장 — address-protection INV-P4 (a), 2026-11-30 (사용자 「A로 해라」, DECISIONS 같은 날).
-- 스펙: docs/specs/address-protection.md INV-P4 (a), approval-signature.md INV-S12.
--
-- 왜: 카카오 인증기관 인증서가 없어(드림시큐리티가 제공하지 않음) 송장 출력 때 저장된 서명문을 체인까지 다시 검증할 수 없다.
--   대신 승인 서명 결과를 확인한 순간 서명 게이트웨이가 자기만 가진 비밀 값으로 (서명 요청 ID · 원문 · 서명값)에 도장(HMAC)을 찍어 앱에 주고,
--   앱이 이 표에 저장한다. 송장 출력 때 게이트웨이가 같은 계산을 다시 해서 맞을 때만 주소를 연다. DB 에 쓸 수 있어도 비밀 값이 없으면
--   맞는 도장을 만들 수 없다 — 그래서 이 표에 줄을 심는 것만으로는 주소가 열리지 않는다(도장 값이 맞아야 한다).
--
-- 무엇을 바꾸나
--   1) approval_attestations 표 — 서명 요청 하나에 도장 하나. 추가만(고치기·지우기 없음, approval_signatures 와 같은 규칙).
--      approval_signatures 는 추가만 되는 표라 칸을 더해 나중에 채울 수 없어 표를 따로 둔다.
--   2) record_approval_attestation(사람, 서명 요청, 도장) — 앱 서버(서비스 키) 전용. 그 크리에이터의 카카오 서명 요청에만 적는다.
--      앱은 승인(settle_approval_sign)보다 **먼저** 부른다 — 승인이 저장되면 다음 확인은 「승인됨」으로 끝나 다시 적을 기회가 없다.
--      승인되지 않은 요청의 도장은 쓰이지 않는다(송장 재료는 무효가 아닌 가장 최근 승인 서명의 요청 도장만 읽는다).
--      같은 값이 이미 있으면 already, 다른 값이 있으면 conflict(덮어쓰지 않는다).
--   3) invoice_print_context — 20261102000001 의 정의 그대로에 두 칸(sign_request_id · attestation)만 더했다.
--
-- 개인정보 구역(pii)은 건드리지 않는다. create or replace 와 if not exists 라 다시 돌려도 결과가 같다.
--
-- 한쪽만 적용된 상태
--   이 파일만(새 앱·새 게이트웨이 없음): 표가 비어 있고, 옛 송장 출력 묶음은 두 칸을 읽지 않는다 — 지금과 같다.
--   새 앱만(이 파일 없음): 도장 기록 함수를 찾지 못해 카카오 승인이 저장되지 않는다(화면은 기다림 — 닫힌 쪽). 가짜 서명 승인은 그대로 된다.

-- ── 1) 도장 표 ──────────────────────────────────────────

create table if not exists public.approval_attestations (
  sign_request_id uuid primary key references public.approval_sign_requests (id) on delete cascade,
  -- base64url HMAC-SHA256 — 43자
  attestation text not null check (attestation ~ '^[A-Za-z0-9_-]{43}$'),
  created_at timestamptz not null default now()
);
alter table public.approval_attestations enable row level security;
revoke all on public.approval_attestations from public, anon, authenticated, service_role;

create or replace function public.approval_attestations_append_only()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- 탈퇴·보관 기간 정리로 서명 요청이 지워질 때(on delete cascade)는 지나가게 둔다 — 그 밖의 고치기·지우기는 막는다
  if tg_op = 'DELETE' and not exists (select 1 from public.approval_sign_requests r where r.id = old.sign_request_id) then
    return old;
  end if;
  raise exception 'approval_attestations 는 추가만 된다' using errcode = '42501';
end $$;
drop trigger if exists approval_attestations_no_update on public.approval_attestations;
create trigger approval_attestations_no_update before update or delete on public.approval_attestations
for each row execute function public.approval_attestations_append_only();
revoke all on function public.approval_attestations_append_only() from public, anon, authenticated, service_role;

-- ── 2) 도장 적기 ────────────────────────────────────────
-- 결과: recorded | already | conflict | not_found | bad_attestation

create or replace function public.record_approval_attestation(p_actor_id uuid, p_sign_request_id uuid, p_attestation text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_existing text;
begin
  if p_attestation is null or p_attestation !~ '^[A-Za-z0-9_-]{43}$' then
    return 'bad_attestation';
  end if;
  -- 그 사람이 크리에이터인 주문의 카카오 서명 요청이어야 한다(승인 저장보다 먼저 부르므로 서명 기록은 아직 없다)
  if not exists (
    select 1
    from public.approval_sign_requests r
    join public.approval_requests q on q.request_id = r.approval_request_id
    join public.orders o on o.id = q.order_id
    join public.creators c on c.id = o.creator_id
    where r.id = p_sign_request_id and r.method = 'kakao' and p_actor_id is not null and c.profile_id = p_actor_id
  ) then
    return 'not_found';
  end if;
  insert into public.approval_attestations (sign_request_id, attestation)
  values (p_sign_request_id, p_attestation)
  on conflict (sign_request_id) do nothing;
  if found then
    return 'recorded';
  end if;
  select a.attestation into v_existing from public.approval_attestations a where a.sign_request_id = p_sign_request_id;
  return case when v_existing = p_attestation then 'already' else 'conflict' end;
end $$;
revoke all on function public.record_approval_attestation(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_approval_attestation(uuid, uuid, text) to service_role;

-- ── 3) 송장 출력 재검증 재료 — 서명 요청 ID 와 도장을 더한다 ──

create or replace function public.invoice_print_context(p_qr text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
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
    -- INV-P4 (a): 서명값 그대로 — kakao 면 송장 출력 함수(게이트웨이)가 확인 도장과 서명문 속 원문을 다시 확인한다
    'signature', s.signature,
    'signer_method', s.method,
    'recorded_hash', coalesce(s.content_hash, case when s.signed_content is not null
                       then encode(extensions.digest(convert_to(s.signed_content, 'UTF8'), 'sha256'), 'hex') end),
    'approval_plaintext', coalesce(sr.plaintext, s.signed_content),
    -- INV-P4 (a) 확인 도장의 재료(2026-11-30): 게이트웨이가 도장을 찍을 때 쓴 서명 요청 ID 와 저장된 도장
    'sign_request_id', s.sign_request_id,
    'attestation', (select a.attestation from public.approval_attestations a where a.sign_request_id = s.sign_request_id)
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
end $$;
