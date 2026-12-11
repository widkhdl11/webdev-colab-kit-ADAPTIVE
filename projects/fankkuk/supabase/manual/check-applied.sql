-- 수동 SQL(supabase/manual)이 이 DB 에 어디까지 적용됐는지 — 읽기만 한다(아무것도 바꾸지 않는다).
-- Supabase SQL 편집기에 통째로 붙여 넣고 Run. 결과: 파일 번호 · 적용됨(true/false) · 무엇으로 판정했는지.
--
-- 같은 함수를 여러 파일이 차례로 고쳐 쓰는 경우(송장 출력 0008→0009→0010→0015 등)는 그 판에만 있는 줄·낱말이
-- 지금 함수 본문에 있는지로 가린다. false 인 첫 번호부터 번호순으로 적용하면 된다 — 앞 번호를 다시 돌리지 않는다
-- (0008 처럼 create function 으로 시작하는 파일은 두 번 돌리면 「이미 있음」으로 멈춘다).
-- 0001~0007·0011~0014 는 표시를 두지 않았다 — 0008 이상이 true 면 그 앞도 적용된 것으로 본다(앞 파일이 만든 표·함수를 쓴다).

with fn as (
  select n.nspname || '.' || p.proname as name, string_agg(pg_get_functiondef(p.oid), E'\n') as def
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'pii')
  group by 1
),
body as (select name, coalesce(def, '') as def from fn)
select file, applied, marker
from (values
  ('0008', exists (select 1 from body where name = 'public.invoice_claim_print'),
           '송장 출력 함수(invoice_claim_print)가 있다'),
  ('0009', exists (select 1 from body where name = 'public.invoice_claim_print' and def like '%insert into public.decrypt_log (order_id, box_id,%'),
           '송장 출력이 열람 기록에 상자를 남긴다'),
  ('0010', exists (select 1 from body where name = 'public.invoice_claim_print' and def like '%decrypt_releases%'),
           '송장 출력이 돌려준 줄을 뺀다'),
  ('0015', exists (select 1 from body where name = 'public.invoice_claim_print' and def like '%shipped%'),
           '출고 뒤 재출력을 받는다'),
  ('0016', exists (select 1 from body where name = 'public.notification_contact' and def like '%notification_kind_must_deliver%'),
           '꼭 보내야 하는 알림 연락처 판정'),
  ('0017', exists (select 1 from information_schema.columns where table_schema = 'pii' and table_name = 'creator_addresses' and column_name = 'label'),
           '크리에이터 주소 이름표 칸'),
  ('0018', exists (select 1 from body where name = 'public.create_account' and def like '%nickname_problem%'),
           '가입이 닉네임을 검사한다'),
  ('0019', exists (select 1 from body where name = 'public.set_my_fan_address'),
           '팬 주소 등록 함수'),
  ('0020', to_regclass('pii.return_addresses') is not null,
           '반송 주소 표'),
  ('0021', exists (select 1 from body where name = 'public.close_revgift_share' and def like '%p_outcome = ''disposed''%'),
           '역조공 처분 닫기'),
  ('0022', exists (select 1 from body where name = 'public.return_claim_print' and def like '%''confirmed_at'', v.return_confirmed_at%'),
           '반송 송장이 확인 시각을 본다'),
  ('0023', to_regclass('pii.unmatched_phone_last4') is not null,
           '전화번호 뒤 4자리 표'),
  ('0024', exists (select 1 from body where name = 'public.office_drop_address_copies'),
           '주소 복사본 72시간 지우기'),
  ('0025', exists (select 1 from body where name = 'pii.withdraw_account'),
           '탈퇴 처리 함수'),
  ('0026', exists (select 1 from body where name = 'public.check_phone_code'),
           '문자 인증번호 확인 함수'),
  ('0027', exists (select 1 from body where name = 'public.settle_signature_link'),
           '승인 서명 연결 함수'),
  ('0028', exists (select 1 from body where name = 'public.start_approval_sign' and def like '%v_env, v_order.creator_id;%'),
           '승인 서명 요청 — 「승인」 누를 때 서명 요청·결과로 승인 (서명 요청이 크리에이터 ID 를 같이 돌려주는 판)'),
  ('0029', not exists (select 1 from information_schema.columns where table_schema = 'pii' and table_name = 'account_contacts' and column_name = 'phone'),
           '번호 평문 칸을 지웠다'),
  ('0030', exists (select 1 from information_schema.columns where table_schema = 'pii' and table_name = 'creator_addresses' and column_name = 'surcharge_region'),
           '주소 할증 구분 칸'),
  ('0031', to_regclass('pii.revgift_box_addresses') is not null,
           '선물함 신청 주소 사본 표'),
  ('0032', to_regclass('pii.order_return_addresses') is not null and to_regclass('pii.fan_addresses') is null,
           '팬 등록 주소를 지우고 주문 반송 주소 사본 표가 있다'),
  ('0033', to_regprocedure('pii.revgift_box_regions(uuid[])') is not null,
           '명세서가 읽는 신청 사본 할증 구분 함수'),
  ('0034', to_regprocedure('public.revgift_box_claim_print(text,uuid)') is not null,
           '선물함 송장 출력이 사본을 내주는 함수'),
  ('0035', coalesce((select prosrc like '%delivery_copy_drop_due%' from pg_proc where oid = to_regprocedure('public.office_drop_address_copies()')), false),
           '역조공 몫 사본 삭제가 배송 설정값을 따른다'),
  ('0036', coalesce((select prosrc like '%waitlist_at_close%' from pg_proc where oid = to_regprocedure('pii.revgift_box_drop_copies(uuid[],text)')), false),
           '사본 삭제 까닭에 「마감 때 고르지 않은 대기 신청」'),
  ('0037', to_regclass('pii.signup_sign_requests') is not null,
           '크리에이터 가입 카카오 서명 요청 표'),
  ('0038', to_regprocedure('pii.signup_sign_down_window()') is not null,
           '장애 기록 시간 기준 함수 · 장애 기록 넘기기'),
  ('0039', coalesce((select prosrc like '%크리에이터 가입은 닉네임을 받지 않는다%' from pg_proc where oid = to_regprocedure('public.create_account(uuid,text,text,text,text,uuid,jsonb,text)')), false),
           '크리에이터 가입은 닉네임 없이(채널 만들기로)'),
  ('0040', to_regclass('pii.creator_address_sign_requests') is not null,
           '크리에이터 주소 저장 서명 요청 표'),
  ('0041', to_regprocedure('pii.valid_signature_link(uuid)') is not null,
           '승인 서명 연결 도장 — 도장 있는 연결만 연결'),
  ('0042', exists (select 1 from body where name = 'public.start_creator_address_sign'
                   and (position('v_day_start) >= 10 then' in def) > 0 or position('v_day_start) >= 20 then' in def) > 0)),
           '카카오톡 서명 요청 한도 1시간·하루 10번'),
  ('0043', exists (select 1 from body where name = 'public.start_creator_address_sign' and position('v_day_start) >= 20 then' in def) > 0),
           '카카오톡 서명 요청 한도 1시간·하루 20번'),
  -- 0047 이 같은 함수를 덮는다(그 규칙은 판정 함수가 대신한다) — 0047 이 적용됐으면 0045 도 적용된 것으로 본다
  ('0045', exists (select 1 from body where name = 'public.notification_contact'
                   and (position('notification_kakao_templates' in def) > 0 or position('notify_email' in def) = 0)),
           '템플릿 없는 꼭 가는 알림은 이메일을 끈 사람에게도 메일'),
  ('0046', exists (select 1 from body where name = 'public.settle_approval_sign' and position('gift_approved' in def) > 0),
           '승인하면 보낸 팬에게 선물 승인 알림 줄'),
  ('0047', exists (select 1 from body where name = 'public.notification_contact' and position('notify_email' in def) = 0),
           '알림 수신 설정 옮기기 · 연락처 함수는 연락처만')
) as v(file, applied, marker)
order by file;
