-- 0045 꼭 가는 알림 메일 — 알림톡 템플릿이 없는 종류는 이메일을 끈 사람에게도 (2026-12-09 알림 채널 정리, DECISIONS 같은 날).
-- 스펙: docs/specs/notifications.md INV-N6 「이 예외의 예외(2026-12-09)」 · 시나리오 S6g
--
-- 사람이 직접 적용한다(연락처 함수가 개인정보 구역 pii.account_contacts 를 읽는다). 에이전트는 로컬에도 적용하지 않는다.
-- 0044 다음에 적용한다 — 0044 가 같은 함수를 고쳐 쓰므로, 0044 를 이 파일 뒤에 다시 돌리면 이 규칙이 빠진다.
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0045.sh
-- 운영: Supabase SQL 편집기에 이 파일 내용을 그대로 붙여 넣어 실행한다. 앱 배포·마이그레이션 20261210000100 과 순서는 상관없다
--   (이 파일은 그 마이그레이션이 만든 것을 쓰지 않는다 — 꼭 가는 알림 판정 함수와 템플릿 표는 전부터 있다).
-- 확인: npx vitest run --config vitest.integration.config.mts alert-channel-cleanup
--   → 「INV-N6 (S6g)」 시험이 적용 전에는 실패하고(템플릿이 있는 꼭 가는 알림도 이메일을 끈 사람에게 간다 — 0044 전이면 / 결제 완료 메일이 안 간다 — 0044 뒤면)
--     적용 뒤에는 통과한다.
--
-- 무엇을 바꾸나 — 알림 연락처의 이메일 줄만:
--   이메일 칸을 켠 사람에게는 지금처럼 간다. 끈 사람에게는 「꼭 가는 알림이면서 그 종류의 알림톡 템플릿 코드가 아직 없는」 줄만 간다
--   (알림톡이 나가지 못하는 동안 메일이 유일한 통로라서). 템플릿 코드가 생기는 순간 그 종류는 이메일 칸을 따른다(0044 규칙).
--   카카오 줄의 규칙은 그대로다.

begin;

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
      (n.channel = 'email' and (
        c.notify_email
        or (public.notification_kind_must_deliver(n.kind)
            and not exists (select 1 from public.notification_kakao_templates t where t.kind = n.kind))))
      or (n.channel = 'kakao' and (public.notification_kind_must_deliver(n.kind) or c.notify_kakao))
    );
$fn$;

revoke all on function public.notification_contact(uuid) from public, anon, authenticated;
grant execute on function public.notification_contact(uuid) to service_role;

commit;
