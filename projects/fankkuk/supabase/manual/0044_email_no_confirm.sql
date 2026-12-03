-- 0044 이메일 확인 절차 없애기 (2026-12-03 사용자 결정 「'이메일 주소 확인' 없이도 가입되게 하고 … 이메일은 보조적인 수단으로」, DECISIONS 같은 날).
-- 스펙: docs/specs/signup.md INV-U7 · my-account.md INV-A7·A8 · notifications.md INV-N6
--
-- 사람이 직접 적용한다(개인정보 구역 pii 의 표·함수). 에이전트는 로컬에도 적용하지 않는다.
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0044.sh
-- 운영: Supabase SQL 편집기에 이 파일 내용을 그대로 붙여 넣어 실행한다. 앱 배포와 순서는 상관없다
--   (먼저 배포돼도 새 가입·변경 주소는 확인 대기에 들어갔다가, 이 파일이 적용되는 순간 ③ 이 사용 중으로 옮긴다).
-- 확인: npx vitest run --config vitest.integration.config.mts my-account-mail
--   → 「바로 바뀌고 예전 주소로 변경 안내」 시험이 적용 전에는 실패하고 적용 뒤에는 통과한다.
--
-- 무엇을 바꾸나
--   ① 트리거: 이메일 칸 표(pii.account_contacts)에 확인 대기(pending_email)로 들어온 주소를 그 자리에서 사용 중(email)으로 옮긴다.
--      가입(sign-up 함수들)과 내 정보 저장(update_my_account)이 모두 이 표에 확인 대기로 쓰므로, 함수들을 다시 만들지 않고 한 곳에서 바꾼다.
--      두 함수가 남기는 확인 기록(pii.email_verifications)은 그대로 쌓인다 — update_my_account 의 「한 시간 다섯 번」 한도가 그 기록을 세므로
--      이메일 바꾸기 한도로 그대로 쓰인다(INV-A8). 확인 링크는 더 이상 보내지 않는다(앱).
--   ② 알림 연락처: 이메일 줄은 이메일 알림을 켠 사람에게만 — 꼭 가는 알림이라도 이메일을 끈 사람에게는 메일로 가지 않는다(INV-N6).
--      카카오 줄의 꼭 가는 알림 규칙은 그대로다.
--   ③ 지금 확인 대기에 있는 주소를 모두 사용 중으로 옮긴다(① 트리거가 옮긴다). 대상은 확인 대기가 있는 줄뿐이라 다시 돌려도 결과가 같다.

begin;

-- ① 확인 대기 → 사용 중
create or replace function pii.account_contacts_email_direct()
returns trigger
language plpgsql set search_path = ''
as $fn$
begin
  if new.pending_email is not null then
    new.email := new.pending_email;
    new.pending_email := null;
  end if;
  return new;
end;
$fn$;

revoke all on function pii.account_contacts_email_direct() from public, anon, authenticated;

drop trigger if exists account_contacts_email_direct on pii.account_contacts;
create trigger account_contacts_email_direct
  before insert or update of pending_email on pii.account_contacts
  for each row execute function pii.account_contacts_email_direct();

-- ② 알림 연락처 — 0028 의 정의에서 이메일 줄의 꼭 가는 알림 예외만 뺐다
create or replace function public.notification_contact(p_outbox_id uuid)
returns text
language sql stable security definer set search_path = ''
as $fn$
  select case n.channel
           when 'email' then c.email
           when 'kakao' then case when c.phone_sealed is null then null
                                  else jsonb_build_object('account', n.account_id, 'sealed', c.phone_sealed)::text end
         end
  from public.notification_outbox n
  join pii.account_contacts c on c.account_id = n.account_id
  where n.id = p_outbox_id
    and n.status = 'sending'
    and (
      (n.channel = 'email' and c.notify_email)
      or (n.channel = 'kakao' and (public.notification_kind_must_deliver(n.kind) or c.notify_kakao))
    );
$fn$;

-- ③ 지금 확인 대기인 주소를 사용 중으로(트리거가 옮긴다). 살아 있는 확인 링크는 쓸 일이 없어 무효로 둔다
update pii.account_contacts set pending_email = pending_email where pending_email is not null;
update pii.email_verifications set revoked_at = now() where used_at is null and revoked_at is null;

-- 확인: 확인 대기가 하나도 남지 않아야 한다
do $chk$
begin
  if exists (select 1 from pii.account_contacts where pending_email is not null) then
    raise exception '확인 대기 이메일이 남았다 — 되돌린다';
  end if;
end
$chk$;

commit;
