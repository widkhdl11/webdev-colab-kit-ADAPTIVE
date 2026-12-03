-- 이메일 확인 메일 다시 보내기 — 1단계(사람이 Supabase SQL 편집기에서 실행한다. 에이전트는 실행하지 않는다).
-- 2026-12-03: Resend 연결 전에 가입한 회원은 가입 확인 메일을 받지 못해 이메일이 「확인 대기」에 머물러 있다.
-- 확인된 이메일이 없으면 알림 메일이 가지 않는다(notifications INV-N6 — 연락처는 확인된 이메일만).
--
-- 확인 링크는 「24시간 안에 만든, 쓰지 않은 확인 기록」이 있어야 발급된다(issue_email_verification).
-- 가입 때 만든 기록은 이미 지났으므로 여기서 새 기록을 만들고, 2단계 스크립트가 그 기록으로 링크를 발급해 메일을 보낸다.
-- 2단계는 이 SQL 을 실행하고 24시간 안에 돌려야 한다.
--
-- 이 파일은 일회성이다 — apply-all-local.sh 가 읽는 supabase/manual/*.sql 밖(ops/)에 둔다.
-- 출력에는 계정 ID 만 나온다(이메일 주소는 나오지 않는다).

-- Supabase SQL 편집기는 여러 쿼리를 한 번에 돌리면 마지막 결과만 보여 주고, 확인 없이 다음 쿼리까지 실행한다 — 그래서 확인(1)과 기록 만들기(2)를 파일로 나눈다.

-- ① 대상 보기 (읽기만) — 확인 대기 이메일이 있는데 확인된 이메일이 없는 회원 중 아래에 적은 아이디들. 탈퇴 가명 계정은 뺀다.
--    아이디는 member-lookup-1-accounts.sql ① 로 찾는다. 한 줄도 안 나오면: 아이디가 다르거나, 이미 이메일 확인을 마쳤거나, 확인 대기 이메일이 없는 것이다.
select p.login_id, c.account_id,
       exists (
         select 1 from pii.email_verifications v
          where v.account_id = c.account_id and v.email = c.pending_email
            and v.used_at is null and v.revoked_at is null and v.expires_at > now()
       ) as has_live_record
  from pii.account_contacts c
  join public.profiles p on p.id = c.account_id
 where c.email is null
   and c.pending_email is not null
   and p.login_id not like 'withdrawn\_%'
   and p.login_id = any (array['여기에_아이디']);  -- 대상 아이디들 — 따옴표로 감싸 쉼표로 여러 개(예: array['nahee_202', 'apla']). 넣기 전에는 한 줄도 나오지 않는다
