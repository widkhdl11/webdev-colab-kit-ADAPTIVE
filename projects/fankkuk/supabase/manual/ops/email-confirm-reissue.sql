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

-- ① 대상 보기 (읽기만) — 확인 대기 이메일이 있는데 확인된 이메일이 없는 회원 중 닉네임 「잼댕」. 탈퇴 가명 계정은 뺀다.
--    한 줄도 안 나오면: 닉네임이 다르거나, 이미 이메일 확인을 마쳤거나, 확인 대기 이메일이 없는 것이다.
select c.account_id,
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
   and p.nickname = '잼댕';  -- 2026-12-03 대상은 이 회원 하나(운영진 시험 계정은 빼기 위해). 다른 회원에게 보내려면 이 줄의 닉네임을 바꾼다

-- ② 새 확인 기록 만들기 — 살아 있는 기록이 없는 대상에게만 하나씩. 나온 account_id 를 2단계 스크립트에 넘긴다.
-- token_hash 는 자리만 채우는 값이다 — 2단계에서 링크를 발급할 때 새 토큰의 해시로 바뀐다.
insert into pii.email_verifications (account_id, email, token_hash, expires_at)
select c.account_id, c.pending_email, extensions.gen_random_bytes(32), now() + interval '24 hours'
  from pii.account_contacts c
  join public.profiles p on p.id = c.account_id
 where c.email is null
   and c.pending_email is not null
   and p.login_id not like 'withdrawn\_%'
   and p.nickname = '잼댕'  -- 2026-12-03 대상은 이 회원 하나(운영진 시험 계정은 빼기 위해). 다른 회원에게 보내려면 이 줄의 닉네임을 바꾼다
   and not exists (
     select 1 from pii.email_verifications v
      where v.account_id = c.account_id and v.email = c.pending_email
        and v.used_at is null and v.revoked_at is null and v.expires_at > now()
   )
returning account_id;
