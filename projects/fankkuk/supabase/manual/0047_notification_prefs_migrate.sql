-- 0047 알림 수신 설정 옮기기 + 연락처 함수 정리 (req-fankkuk-20261211-1 I2·I3, 카드 fankkuk-20261211-1-d1 승인)
-- 스펙: docs/specs/notification-preferences.md INV-NP2(연락처를 내주는 함수는 연락처만 내준다) · INV-NP3(옛 설정은 한 번 옮긴다)
--
-- 사람이 직접 적용한다(개인정보 구역 pii.account_contacts 의 옛 칸을 읽고, 그 구역을 읽는 연락처 함수를 고친다). 에이전트는 로컬에도 적용하지 않는다.
--
-- 적용 순서: 마이그레이션 20261211000200_notification_preferences 를 먼저 적용한 뒤 이 파일.
--   그 마이그레이션이 없으면 이 파일은 첫 줄(옮기기 함수 확인)에서 멈추고 아무것도 바꾸지 않는다(한 트랜잭션).
--   0045 의 규칙(꼭 가는 알림은 템플릿이 없으면 이메일 칸을 꺼도 메일)은 그 마이그레이션의 판정 함수가 대신하므로 이 파일이 0045 판을 덮어도 된다.
--   이 파일 뒤에 0044·0045 를 다시 돌리면 옛 칸 확인이 되살아난다 — 다시 돌리지 않는다.
--
-- 부분 적용 위험(마이그레이션만 있고 이 파일이 없을 때):
--   ① 옛 칸을 그대로 확인하므로, 옛 「이메일 알림」을 끈 회원이 새 화면에서 이메일 알림을 골라도 끌 수 있는 알림 메일이 가지 않는다(연락처가 빈 값 → 건너뜀).
--      옛 「카카오톡 알림」을 끈 회원이 카카오톡 알림을 골라도 끌 수 있는 알림톡이 가지 않는다.
--   ② 옮기기 전이라 옛 설정이 「이메일만」인 회원도 새 판정에서는 기본값(카카오톡 알림)이다 — 템플릿이 있는 끌 수 있는 알림은 카카오 줄을 고르는데,
--      옛 카카오 칸이 꺼져 있어 연락처가 빈 값이 되고 메일도 가지 않는다(other_channel). 끌 수 없는 알림은 지금처럼 간다.
--   → 마이그레이션을 배포한 뒤 되도록 바로 이 파일을 적용한다. 이 파일만 먼저 적용하는 조합은 위 첫 줄에서 막힌다.
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0047.sh
-- 운영: Supabase SQL 편집기에 이 파일 내용을 그대로 붙여 넣어 실행한다(마이그레이션 20261211000200 배포 뒤).
-- 확인: npx vitest run --config vitest.integration.config.mts notification-preferences
--   → 「INV-NP2 (manual/0047 뒤)」 시험이 적용 전에는 실패하고(옛 이메일 칸을 끈 회원에게 연락처가 빈 값) 적용 뒤에는 통과한다.
--   옮긴 결과: select channel, count(distinct account_id) from public.notification_channel_prefs group by 1;
--     (옛 설정 이메일만 = email 계정 수, 둘 다 끔 = none 계정 수. 둘 다 켬·카카오만은 줄이 없다 — 기본값 카카오톡 알림)
--   여러 번 돌려도 같다 — 이미 새 설정이 있는 회원은 건너뛴다(notification_prefs_migrate_one 이 「kept」).

begin;

do $$
begin
  if to_regprocedure('public.notification_prefs_migrate_one(uuid, boolean, boolean)') is null
     or to_regprocedure('public.notification_send_decision(uuid)') is null then
    raise exception '마이그레이션 20261211000200_notification_preferences 를 먼저 적용해야 한다';
  end if;
end $$;

-- 1. 옛 설정 옮기기(INV-NP3) — 판정은 마이그레이션의 함수가 한다. 여기서는 옛 두 값을 읽어 계정마다 부른다
select r.result, count(*) as accounts
from (
  select public.notification_prefs_migrate_one(c.account_id, c.notify_kakao, c.notify_email) as result
  from pii.account_contacts c
  join public.profiles p on p.id = c.account_id
) r
group by r.result
order by r.result;

-- 2. 연락처 함수는 연락처만 내준다(INV-NP2) — 보낼지·어느 통로인지는 notification_send_decision 이 정한다.
--    옛 칸(notify_kakao·notify_email)과 꼭 가는 알림 확인을 뺀다. 「보내는 중」 줄만, 앱 서버 키만은 그대로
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
    and n.status = 'sending';
$fn$;

revoke all on function public.notification_contact(uuid) from public, anon, authenticated;
grant execute on function public.notification_contact(uuid) to service_role;

commit;
