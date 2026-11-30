-- 0041 승인 서명 연결 도장 (2026-11-30, DECISIONS 「승인 서명 연결 도장」 · 보안 리뷰 높음).
-- 스펙: docs/specs/approval-signature.md INV-S16 「연결 도장」 (S16f·S16g·S16h) · address-protection INV-P4 (a)
--
-- 사람이 직접 적용한다(개인정보 구역 pii 의 표에 칸, 함수). 에이전트는 로컬에도 적용하지 않는다.
-- manual 0027·0028(승인 서명 요청)·0037·0040 다음에 적용한다(파일 첫 검사가 본다).
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0041.sh
-- 확인: npx vitest run --config vitest.integration.config.mts signature-link-attestation-db approval-attestation-db
--   → 적용 전에는 새 시험이 칸·함수가 없다고 실패하고, 적용 뒤에는 통과한다.
--
-- 왜: 연결 기록(pii.signature_links)이 게이트웨이를 거쳤다는 증거 없이 서비스 키로 적혔다. 서비스 키가 있으면 공개키로 봉인한 남의 봉투를
--   넣어 승인·주소 등록 서명이 그 사람 폰으로 가고, 정상 승인 도장까지 받았다. 이제 연결은 게이트웨이가 연결 서명을 확인한 순간
--   자기만 가진 비밀 값으로 (용도 link · 크리에이터 ID · 연결 요청 ID · 봉투 해시)에 찍은 도장과 함께 적힐 때만 성립하고,
--   게이트웨이는 승인·주소 등록 서명 요청을 받을 때마다 그 도장을 다시 계산한다. DB 는 도장을 검증할 수 없다(비밀 값이 없다) —
--   DB 가 지키는 것은 「도장 없는 연결은 연결이 아니다」와 「도장은 연결 기록과 한 처리에서만 적힌다」 둘이다.
--
-- 무엇을 바꾸나
--   1) pii.signature_links 에 칸 둘 — link_request_id(도장을 찍은 연결 서명 요청 ID) · attestation(연결 도장, base64url 43자). 둘 다 비거나 둘 다 있다.
--      옛 줄은 비어 있다 = 미연결(S16f). 인정하는 길(날짜 예외·운영자 수동 인정)은 만들지 않는다.
--      pii.signup_sign_requests 에 칸 하나 — link_attestation(가입 3단계 서명 결과의 연결 도장. 계정을 만들 때 연결 기록으로 옮긴다).
--   2) pii.valid_signature_link(크리에이터) — 「유효한 연결」 판정은 이 함수 하나다(도장 있는 연결 줄만 돌려준다). 아래가 모두 이것을 쓴다:
--      my_signature_link(설정 「연결됨」·처리할 일 줄) · creator_signature_linked(링크 페이지) · reject_for_unsigned(주문 생성 거부)
--      · start_approval_sign(not_linked) · start_creator_address_sign(not_linked) · settle_signature_link(이미 연결됨의 연결한 때).
--   3) start_approval_sign · start_creator_address_sign — 0028·0040 본문 그대로에 새 요청(started)이면 그 연결의 link_request_id·link_attestation 을
--      같이 돌려준다(앱이 게이트웨이에 넘겨 다시 계산하게). 반환 칸이 바뀌어 지우고 다시 만든다.
--   4) 연결을 적는 두 길이 도장을 받아 한 처리에서 적는다 — 도장이 없거나 꼴이 틀리면 연결하지 않는다:
--      settle_signature_link(…, p_link_attestation) — 0028 본문 그대로에 도장 인자. 다시 연결하면 봉투와 함께 도장·요청 ID 도 바꾼다.
--      settle_signup_sign(…, p_link_attestation) — 0037 본문 그대로에 도장 인자. 도장 없는 signed 는 failed. 도장은 그 요청 줄에 둔다.
--      pii.signup_sign_link — 0037 본문 그대로에 도장 확인. 도장이 없으면 FKU01(가입 멈춤 — 계정만 생기고 연결이 없는 상태를 만들지 않는다).
--      옛 다섯 인자 판 두 함수는 지운다 — 옛 앱이 도장 없이 연결을 적는 길이 남지 않게.
--   5) 가짜 서명 허용 줄(allow_fake_signatures — 로컬 seed 만)이 있는 DB 에서만: 시드 크리에이터(0027 이 넣은 fake 연결)에 시험용 도장을 채운다.
--      운영 DB 에는 그 줄이 없어 아무것도 하지 않는다.
--
-- 한쪽만 적용된 상태 (이 파일 = SQL, 앱 = 새 앱 코드, 게이트웨이 = 새 게이트웨이) — 어느 조합이든 연결·승인·주소 등록 서명은 멈추는 쪽으로만 실패한다
--   SQL 만(옛 앱·옛 게이트웨이): 옛 연결은 전부 도장이 없어 미연결 — 새 주문 거부(FKS16)·승인 not_linked·주소 서명 not_linked.
--     옛 앱의 설정 연결·가입 결과 적기는 다섯 인자 판 함수를 찾지 못해 실패한다(연결·크리에이터 가입이 멈춤). 운영 적용 순서의 첫 단계가 이 상태다.
--   앱만(옛 SQL): 연결 적기·가입 결과 적기가 여섯 인자 판을 찾지 못해 실패, 승인·주소 서명 시작은 연결 도장 칸이 없어 앱이 보내지 않고 끝낸다.
--     **주의 — 주문은 막히지 않는다**: 옛 주문 거부 함수는 도장 없는 옛 연결을 연결로 보므로 팬 결제는 들어오고, 승인은 SQL 이 올라갈 때까지 멈춘다.
--     그래서 순서는 언제나 SQL 먼저다(docs/deploy-runbook.md).
--   게이트웨이만(옛 앱): 옛 앱은 용도(purpose)를 보내지 않아 모든 서명 요청이 400 — 연결·가입·승인·주소 등록 서명이 멈춘다.
--   SQL + 앱(옛 게이트웨이): 옛 게이트웨이 결과에는 연결 도장이 없어 앱이 연결하지 않는다(설정 연결 실패·가입 서명 failed). 유효한 연결이 생기지 않으므로
--     승인·주소 서명은 not_linked. 운영 적용 순서의 두 번째 단계가 이 상태다 — 게이트웨이 재설치로 풀린다.
--   SQL + 게이트웨이(옛 앱): 옛 앱 → 400(용도 없음). 앱 + 게이트웨이(옛 SQL): 「앱만」과 같다(주문은 들어온다 — 위 주의).
-- 파일 전체가 한 트랜잭션이다 — 중간에 실패하면 아무것도 남지 않는다. 다시 적용해도 결과가 같다.
--
-- 되돌리기는 없다 — 거두면 서비스 키로 연결 봉투를 바꿔 넣는 길(보안 높음)이 다시 열린다.

begin;

do $$
begin
  if to_regprocedure('public.record_signature_link_tx(uuid,uuid,text)') is null then
    raise exception 'manual 0027·0028_approval_sign_requests 를 먼저 적용해야 한다';
  end if;
  if to_regclass('pii.signup_sign_requests') is null then
    raise exception 'manual 0037_signup_kakao_sign 을 먼저 적용해야 한다';
  end if;
  if to_regclass('pii.creator_address_sign_requests') is null then
    raise exception 'manual 0040_creator_address_sign 을 먼저 적용해야 한다';
  end if;
end $$;

-- ── 1) 칸 ───────────────────────────────────────────────

alter table pii.signature_links
  add column if not exists link_request_id uuid,
  add column if not exists attestation text;
alter table pii.signature_links drop constraint if exists signature_links_attestation_shape;
alter table pii.signature_links add constraint signature_links_attestation_shape
  check (attestation is null or attestation ~ '^[A-Za-z0-9_-]{43}$');
alter table pii.signature_links drop constraint if exists signature_links_attestation_pair;
alter table pii.signature_links add constraint signature_links_attestation_pair
  check ((link_request_id is null) = (attestation is null));

alter table pii.signup_sign_requests add column if not exists link_attestation text;
alter table pii.signup_sign_requests drop constraint if exists signup_sign_requests_link_attestation_shape;
alter table pii.signup_sign_requests add constraint signup_sign_requests_link_attestation_shape
  check (link_attestation is null or link_attestation ~ '^[A-Za-z0-9_-]{43}$');

-- ── 2) 유효한 연결 판정 — 이 함수 하나 ────────────────────

-- 도장 있는 연결 줄만. 연결 여부를 읽는 모든 함수가 이것을 쓴다(INV-S16 강제 위치 「한 판정 함수」).
-- 도장 값이 맞는지는 DB 가 볼 수 없다(비밀 값은 게이트웨이에만) — 맞는지는 서명 요청 때 게이트웨이가 다시 계산해 본다(S16g).
create or replace function pii.valid_signature_link(p_creator uuid)
returns setof pii.signature_links
language sql stable security definer set search_path = ''
as $fn$
  select l.* from pii.signature_links l
   where l.creator_id = p_creator and l.attestation is not null and l.link_request_id is not null;
$fn$;

-- 0027 그대로에 판정만 바꿨다 — 도장 없는 연결은 「연결됨」이 아니다(S16f: 처리할 일 맨 앞 「승인 서명 연결」 줄이 다시 뜬다)
create or replace function public.my_signature_link()
returns table (linked boolean, linked_at timestamptz)
language sql stable security definer set search_path = ''
as $fn$
  select l.creator_id is not null, l.linked_at
  from public.creators c
  left join lateral pii.valid_signature_link(c.id) l on true
  where auth.uid() is not null and c.profile_id = auth.uid();
$fn$;

-- 0027 그대로에 판정만 — 링크 페이지 「승인 수단 등록 전」(creator-link INV-E15)
create or replace function public.creator_signature_linked(p_creator uuid)
returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from pii.valid_signature_link(p_creator));
$fn$;

-- 0027 그대로에 판정만 — 도장 없는 연결의 크리에이터 앞 주문도 거부(FKS16)
create or replace function public.reject_for_unsigned()
returns trigger
language plpgsql security definer set search_path = ''
as $fn$
begin
  -- 탈퇴한 크리에이터는 탈퇴 거부(orders_reject_withdrawn, INV-S15)가 답한다 — 탈퇴하면 연결 줄도 지워지므로 여기서 먼저 막으면 이유가 바뀐다
  if exists (select 1 from public.creators c where c.id = new.creator_id and c.withdrawn_at is not null) then
    return new;
  end if;
  if not exists (select 1 from pii.valid_signature_link(new.creator_id)) then
    raise exception '승인 서명 연결 전인 크리에이터' using errcode = 'FKS16', hint = 'unsigned';
  end if;
  return new;
end;
$fn$;

-- ── 3) 서명 요청 만들기 — 연결 도장을 같이 돌려준다 ───────────

-- 0028 의 정의 그대로에: 유효한 연결 판정 · 새 요청이면 link_request_id·link_attestation 두 칸. 반환 칸이 바뀌어 지우고 다시 만든다.
drop function if exists public.start_approval_sign(uuid, text, text);
create function public.start_approval_sign(p_actor_id uuid, p_request_id text, p_method text)
returns table (result text, sign_request_id uuid, plaintext text, expires_at timestamptz, envelope jsonb, creator_id uuid, link_request_id uuid, link_attestation text)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_req public.approval_requests;
  v_order public.orders;
  v_withdrawn timestamptz;
  v_env jsonb;
  v_link_req uuid;
  v_link_att text;
  v_sr public.approval_sign_requests;
  v_now timestamptz := now();
  v_id uuid := gen_random_uuid();
  v_plain text;
  -- 하루 = 한국 시간 0시부터(승인 서명 연결·가입 인증번호와 같다)
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  -- 승인 요청 줄을 잠근다 — 같은 주문의 「승인」이 두 탭에서 동시에 와도 차례로 본다(INV-S17 S17b)
  select q.* into v_req
  from public.approval_requests q
  join public.orders o on o.id = q.order_id
  join public.creators c on c.id = o.creator_id
  where q.request_id = p_request_id and p_actor_id is not null and c.profile_id = p_actor_id
  for update of q;
  if v_req.id is null then
    return query select 'not_found'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  select o.* into v_order from public.orders o where o.id = v_req.order_id;
  select c.withdrawn_at into v_withdrawn from public.creators c where c.id = v_order.creator_id;

  if p_method is null or p_method not in ('kakao', 'fake')
     or (p_method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures')) then
    return query select 'method_refused'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  if v_req.status = 'approved' then
    return query select 'already'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  -- INV-S6: 결제 완료부터 168시간이 지났으면 「기한 지남」(승인 함수와 같은 답)
  if v_req.status = 'waiting' and v_order.approved_at is null and v_now >= v_order.registered_at + interval '168 hours' then
    return query select 'expired'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  -- INV-S15: 탈퇴한 크리에이터에게는 새 승인 요청이 없다
  if v_req.status <> 'waiting' or v_withdrawn is not null
     or v_order.approved_at is not null
     or v_order.status not in ('registered', 'received', 'labeled', 'inspected')
     or v_order.inspection_result is not distinct from 'returned' then
    return query select 'not_approvable'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  -- INV-S13: 받는 주소가 없으면 서명 요청(카카오톡)을 보내지 않는다 — 승인 함수도 같은 답을 한다
  if not exists (select 1 from pii.creator_addresses a where a.creator_id = v_order.creator_id) then
    return query select 'no_address'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  -- INV-S16·S4: 서명 대상은 연결 때 등록한 정보로 지정한다 — 연결 전이면 보낼 곳이 없다
  -- INV-S16 연결 도장(0041): 도장 있는 연결만 연결이다(pii.valid_signature_link). 도장 없는 옛 연결은 not_linked
  select l.envelope, l.link_request_id, l.attestation into v_env, v_link_req, v_link_att from pii.valid_signature_link(v_order.creator_id) l;
  if v_env is null then
    return query select 'not_linked'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- 기한이 지난 기다림은 끝낸다. 기한 안의 기다림이 있으면 새로 만들지 않고 그것을 돌려준다(INV-S17)
  update public.approval_sign_requests r set state = 'expired', finished_at = v_now
   where r.approval_request_id = p_request_id and r.state = 'pending' and v_now > r.expires_at;
  select r.* into v_sr from public.approval_sign_requests r where r.approval_request_id = p_request_id and r.state = 'pending';
  if v_sr.id is not null then
    return query select 'pending'::text, v_sr.id, v_sr.plaintext, v_sr.expires_at, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- 요청마다 크리에이터 카카오톡으로 서명 요청이 간다 — 승인 요청 하나에 하루 다섯 번
  if (select count(*) from public.approval_sign_requests r
      where r.approval_request_id = p_request_id and r.created_at >= v_day_start) >= 5 then
    return query select 'too_many_day'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- INV-S1: 원문은 원문 함수 하나가 주문에서 만든다
  v_plain := public.approval_sign_plaintext_of_order(v_order.id);
  insert into public.approval_sign_requests (id, approval_request_id, plaintext, method, created_at, expires_at)
  values (v_id, p_request_id, v_plain, p_method, v_now, v_now + interval '5 minutes');
  -- 그 연결의 연결 요청 ID·도장을 같이 돌려준다 — 게이트웨이가 다시 계산해 맞을 때만 카카오톡을 보낸다(S16g)
  return query select 'started'::text, v_id, v_plain, v_now + interval '5 minutes', v_env, v_order.creator_id, v_link_req, v_link_att;
end;
$fn$;

-- 0040 의 정의 그대로에: 유효한 연결 판정 · 새 요청이면 link_request_id·link_attestation 두 칸. 반환 칸이 바뀌어 지우고 다시 만든다.
drop function if exists public.start_creator_address_sign(uuid, jsonb, text, text, text, boolean);
create function public.start_creator_address_sign(
  p_actor_id uuid, p_envelope jsonb, p_label text, p_region text, p_method text, p_resend boolean
)
returns table (result text, request_id uuid, payload text, expires_at timestamptz, envelope jsonb, creator_id uuid, link_request_id uuid, link_attestation text)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_creator_id uuid;
  v_existing boolean;
  v_signup_req uuid;
  v_link jsonb;
  v_link_req uuid;
  v_link_att text;
  v_pending pii.creator_address_sign_requests%rowtype;
  v_id uuid := gen_random_uuid();
  v_now timestamptz := now();
  v_payload text;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  if not pii.is_sealed_envelope(p_envelope) then
    raise exception '봉인된 주소가 아니다' using errcode = '22023';
  end if;
  -- INV-P16: 이름표는 정해진 목록에서만
  if p_label is null or p_label not in ('home', 'studio', 'office', 'other') then
    raise exception '이름표가 목록에 없다' using errcode = '22023';
  end if;
  -- INV-P20 ②: 할증 구분도 목록에서만
  if p_region is null or p_region not in ('none', 'jeju', 'island') then
    raise exception '할증 구분이 목록에 없다' using errcode = '22023';
  end if;

  -- 크리에이터 줄을 잠근다 — 같은 크리에이터의 요청 둘이 겹쳐도 기다리는 요청은 하나다(③)
  select c.id into v_creator_id
  from public.creators c
  join public.profiles p on p.id = c.profile_id
  where p_actor_id is not null and c.profile_id = p_actor_id and p.role = 'creator' and c.withdrawn_at is null
  for update of c;
  if v_creator_id is null then
    return query select 'not_creator'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- ⑤ 가짜 서명은 허용 줄이 있는 DB(로컬·시험 사이트)에서만
  if p_method is null or p_method not in ('kakao', 'fake')
     or (p_method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures')) then
    return query select 'method_refused'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- ④ 가입 직후 갈음: 주소가 아직 없고, 가입 3단계 서명이 검증된 때(그 요청이 끝난 시각)부터 10분 안. 브라우저 값은 쓰지 않는다.
  select exists (select 1 from pii.creator_addresses a where a.creator_id = v_creator_id) into v_existing;
  if not v_existing then
    select r.id into v_signup_req
    from pii.signup_sign_requests r
    where r.creator_id = v_creator_id and r.state = 'used' and r.finished_at is not null
      and r.finished_at > v_now - interval '10 minutes' and r.finished_at <= v_now
    order by r.finished_at desc
    limit 1;
    if v_signup_req is not null then
      perform pii.write_creator_address(v_creator_id, p_actor_id, p_envelope, p_label, p_region, 'signup', v_signup_req);
      -- 기다리던 주소 서명 요청이 있으면 끝낸다(주소가 생겼으니 그 요청으로는 다시 쓰지 않는다)
      update pii.creator_address_sign_requests r set state = 'superseded', finished_at = v_now, envelope = null
       where r.creator_id = v_creator_id and r.state = 'pending';
      return query select 'saved_signup'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
      return;
    end if;
  end if;

  -- ① 서명 대상은 승인 서명 연결 때 등록한 정보로 지정한다 — 연결 전이면 보낼 곳이 없다
  -- approval-signature INV-S16 연결 도장(0041): 도장 있는 연결만 연결이다. 도장 없는 옛 연결은 not_linked
  select l.envelope, l.link_request_id, l.attestation into v_link, v_link_req, v_link_att from pii.valid_signature_link(v_creator_id) l;
  if v_link is null then
    return query select 'not_linked'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- 기한이 지난 기다림은 끝낸다(봉인 지움)
  update pii.creator_address_sign_requests r set state = 'expired', finished_at = v_now, envelope = null
   where r.creator_id = v_creator_id and r.state = 'pending' and r.expires_at <= v_now;
  -- ③ 같은 봉인 주소·이름표·구분으로 기다리는 요청이 있으면 그것을 이어 보인다(카카오톡을 다시 보내지 않는다)
  select r.* into v_pending from pii.creator_address_sign_requests r where r.creator_id = v_creator_id and r.state = 'pending';
  if v_pending.id is not null and not coalesce(p_resend, false)
     and v_pending.envelope = p_envelope and v_pending.label = p_label and v_pending.surcharge_region = p_region then
    return query select 'pending'::text, v_pending.id, v_pending.payload, v_pending.expires_at, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- ③ 한도 — 승인 서명 연결과 같은 수치
  if (select count(*) from pii.creator_address_sign_requests r
      where r.creator_id = v_creator_id and r.requested_at > v_now - interval '1 hour') >= 5 then
    return query select 'too_many'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;
  if (select count(*) from pii.creator_address_sign_requests r
      where r.creator_id = v_creator_id and r.requested_at >= v_day_start) >= 5 then
    return query select 'too_many_day'::text, null::uuid, null::text, null::timestamptz, null::jsonb, null::uuid, null::uuid, null::text;
    return;
  end if;

  -- 다른 주소로 다시 눌렀거나 「다시 보내기」 — 앞 요청은 끝낸다(기다리는 요청은 하나)
  update pii.creator_address_sign_requests r set state = 'superseded', finished_at = v_now, envelope = null
   where r.creator_id = v_creator_id and r.state = 'pending';

  v_payload := '팬꾹 배송지 ' || case when v_existing then '변경' else '등록' end
               || E'\n요청 ID: ' || v_id::text
               || E'\n요청 시각: ' || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
               || E'\n주소 별칭: ' || case p_label when 'home' then '집' when 'studio' then '작업실' when 'office' then '사무실' else '기타' end;
  insert into pii.creator_address_sign_requests (id, creator_id, actor_id, envelope, label, surcharge_region, payload, method, requested_at, expires_at)
  values (v_id, v_creator_id, p_actor_id, p_envelope, p_label, p_region, v_payload, p_method, v_now, v_now + interval '5 minutes');

  return query select 'started'::text, v_id, v_payload, v_now + interval '5 minutes', v_link, v_creator_id, v_link_req, v_link_att;
end;
$fn$;

-- ── 4) 연결을 적는 두 길 — 도장과 한 처리에서 ───────────────

-- 0028 의 정의 그대로에 도장 인자. result: linked · failed · expired · not_found · method_refused (그대로)
drop function if exists public.settle_signature_link(uuid, uuid, text, text, text);
drop function if exists public.settle_signature_link(uuid, uuid, text, text, text, text);
create function public.settle_signature_link(p_actor_id uuid, p_request_id uuid, p_outcome text, p_signed_content text, p_method text, p_link_attestation text)
returns table (result text, linked_at timestamptz)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_req pii.signature_link_requests%rowtype;
  v_now timestamptz := now();
begin
  select r.* into v_req
  from pii.signature_link_requests r
  join public.creators c on c.id = r.creator_id
  where r.id = p_request_id and p_actor_id is not null and c.profile_id = p_actor_id and c.withdrawn_at is null
  for update of r;
  if not found then
    return query select 'not_found'::text, null::timestamptz;
    return;
  end if;
  if v_req.state = 'linked' then
    return query select 'linked'::text, (select l.linked_at from pii.valid_signature_link(v_req.creator_id) l);
    return;
  end if;
  if v_req.state <> 'pending' then
    return query select 'failed'::text, null::timestamptz;
    return;
  end if;
  if v_now > v_req.expires_at then
    update pii.signature_link_requests r set state = 'failed', finished_at = v_now where r.id = v_req.id;
    return query select 'expired'::text, null::timestamptz;
    return;
  end if;
  if p_outcome is distinct from 'signed' then
    update pii.signature_link_requests r set state = 'failed', finished_at = v_now where r.id = v_req.id;
    return query select 'failed'::text, null::timestamptz;
    return;
  end if;
  if p_method is distinct from v_req.method
     or (p_method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures')) then
    return query select 'method_refused'::text, null::timestamptz;
    return;
  end if;
  -- INV-S2 와 같은 대조 + 게이트웨이를 거친 결과인가(거래 ID)
  -- INV-S16 S16h(0041): 게이트웨이 연결 도장이 없거나 꼴이 틀리면 연결하지 않는다
  if p_signed_content is distinct from v_req.payload or v_req.gateway_tx_id is null
     or p_link_attestation is null or p_link_attestation !~ '^[A-Za-z0-9_-]{43}$' then
    update pii.signature_link_requests r set state = 'failed', finished_at = v_now where r.id = v_req.id;
    return query select 'failed'::text, null::timestamptz;
    return;
  end if;

  update pii.signature_link_requests r set state = 'linked', finished_at = v_now where r.id = v_req.id;
  -- 연결 기록과 연결 도장은 이 한 처리에서만 같이 적힌다. 다시 연결하면 봉투와 함께 도장·요청 ID 도 바뀐다
  insert into pii.signature_links (creator_id, envelope, method, linked_at, link_request_id, attestation)
  values (v_req.creator_id, v_req.envelope, v_req.method, v_now, v_req.id, p_link_attestation)
  on conflict (creator_id) do update set envelope = excluded.envelope, method = excluded.method, linked_at = excluded.linked_at,
    link_request_id = excluded.link_request_id, attestation = excluded.attestation;
  return query select 'linked'::text, v_now;
end;
$fn$;

-- 0037 의 정의 그대로에 도장 인자. result: verified · exists · failed · expired · not_found · method_refused (그대로)
drop function if exists public.settle_signup_sign(uuid, uuid, text, text, text);
drop function if exists public.settle_signup_sign(uuid, uuid, text, text, text, text);
create function public.settle_signup_sign(p_ticket uuid, p_request_id uuid, p_outcome text, p_signed_content text, p_method text, p_link_attestation text)
returns table (result text)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_req pii.signup_sign_requests%rowtype;
  v_now timestamptz := now();
begin
  if p_outcome is null or p_outcome not in ('signed', 'failed') then
    raise exception '결과는 signed·failed 둘뿐이다' using errcode = '22023';
  end if;
  select * into v_req from pii.signup_sign_requests r where r.id = p_request_id and r.ticket = p_ticket for update;
  if not found then
    return query select 'not_found'::text;
    return;
  end if;
  if v_req.state <> 'pending' then
    return query select (case v_req.state when 'used' then 'verified' when 'verified' then 'verified' when 'exists' then 'exists'
                                          when 'expired' then 'expired' else 'failed' end)::text;
    return;
  end if;
  if v_req.expires_at <= v_now then
    update pii.signup_sign_requests r set state = 'expired', finished_at = v_now, envelope = null where r.id = v_req.id;
    return query select 'expired'::text;
    return;
  end if;
  if p_outcome = 'signed' and (p_method is distinct from v_req.method
     or (v_req.method = 'fake' and not exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures'))) then
    return query select 'method_refused'::text;
    return;
  end if;
  -- approval-signature INV-S16 S16h(0041): 가입 3단계 서명은 연결 서명이다 — 연결 도장이 없거나 꼴이 틀리면 검증으로 치지 않는다
  if p_outcome <> 'signed' or p_signed_content is null or p_signed_content <> v_req.payload
     or p_link_attestation is null or p_link_attestation !~ '^[A-Za-z0-9_-]{43}$' then
    update pii.signup_sign_requests r set state = 'failed', finished_at = v_now, envelope = null where r.id = v_req.id;
    return query select 'failed'::text;
    return;
  end if;
  if exists (select 1 from pii.account_contacts c where c.phone_hash = v_req.phone_hash) then
    update pii.signup_sign_requests r set state = 'exists', finished_at = v_now, envelope = null where r.id = v_req.id;
    return query select 'exists'::text;
    return;
  end if;
  update pii.signup_sign_requests r set state = 'verified', finished_at = v_now, link_attestation = p_link_attestation where r.id = v_req.id;
  insert into pii.phone_verifications (id, phone_hash, verified_at, method, sign_request_id)
  values (v_req.ticket, v_req.phone_hash, v_now, 'sign', v_req.id);
  return query select 'verified'::text;
end;
$fn$;

-- 0037 의 정의 그대로에 도장 확인 — 마이그레이션의 create_creator_account 가 부른다(인자 그대로라 create or replace)
create or replace function pii.signup_sign_link(p_creator_id uuid, p_verification_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_ver pii.phone_verifications%rowtype;
  v_req pii.signup_sign_requests%rowtype;
  v_now timestamptz := now();
begin
  select * into v_ver from pii.phone_verifications v where v.id = p_verification_id;
  if not found or v_ver.method <> 'sign' then
    return;
  end if;
  select * into v_req from pii.signup_sign_requests r where r.id = v_ver.sign_request_id for update;
  -- approval-signature INV-S16 S16h(0041): 연결 도장이 없거나 꼴이 틀리면 연결하지 않는다 — 가입은 연결 없이 끝나지 않으므로 가입도 멈춘다
  if not found or v_req.state <> 'verified' or v_req.envelope is null or v_req.creator_id <> p_creator_id
     or v_req.link_attestation is null or v_req.link_attestation !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception '본인 확인을 쓸 수 없다' using errcode = 'FKU01';
  end if;
  insert into pii.signature_links (creator_id, envelope, method, linked_at, signup_linked_at, link_request_id, attestation)
  values (p_creator_id, v_req.envelope, v_req.method, v_now, v_now, v_req.id, v_req.link_attestation);
  update pii.signup_sign_requests r set state = 'used', envelope = null where r.id = v_req.id;
end;
$fn$;

-- ── 5) 로컬 시드 크리에이터 — 시험용 도장 ────────────────────

do $$
begin
  if exists (select 1 from public.local_dev_flags where flag = 'allow_fake_signatures') then
    -- 0027 의 시드 연결(fake)에만. 도장 꼴만 맞춘 시험용 값이다 — 가짜 창구는 도장을 다시 계산하지 않고, 운영 게이트웨이에서는 맞지 않는다
    update pii.signature_links l
       set link_request_id = gen_random_uuid(),
           attestation = rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=')
     where l.method = 'fake' and l.attestation is null
       and l.creator_id::text like '00000000-0000-4000-b000-0000000000%';
  end if;
end $$;

-- ── 권한 ─────────────────────────────────────────────────

revoke all on function pii.valid_signature_link(uuid) from public, anon, authenticated, service_role;
revoke all on function public.my_signature_link() from public, anon, service_role;
grant execute on function public.my_signature_link() to authenticated;
revoke all on function public.creator_signature_linked(uuid) from public;
grant execute on function public.creator_signature_linked(uuid) to anon, authenticated, service_role;
revoke all on function public.reject_for_unsigned() from public, anon, authenticated, service_role;
revoke all on function public.start_approval_sign(uuid, text, text) from public, anon, authenticated;
grant execute on function public.start_approval_sign(uuid, text, text) to service_role;
revoke all on function public.start_creator_address_sign(uuid, jsonb, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.start_creator_address_sign(uuid, jsonb, text, text, text, boolean) to service_role;
revoke all on function public.settle_signature_link(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.settle_signature_link(uuid, uuid, text, text, text, text) to service_role;
revoke all on function public.settle_signup_sign(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.settle_signup_sign(uuid, uuid, text, text, text, text) to service_role;
revoke all on function pii.signup_sign_link(uuid, uuid) from public, anon, authenticated, service_role;

commit;
