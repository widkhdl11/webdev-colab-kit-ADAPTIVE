-- 0043 카카오톡 서명 요청 한도 10 → 20 (2026-11-30 사용자 지시 「요청한도도 20번으로 더 올려줘」, DECISIONS 같은 날). 0042(5 → 10) 바로 뒤.
-- 스펙: docs/specs/signup.md INV-U19 ④ · approval-signature.md INV-S16 (연결 요청 한도) · address-protection.md INV-P22 ③
--
-- 사람이 직접 적용한다(개인정보 구역 pii 의 표를 세는 함수). 에이전트는 로컬에도 적용하지 않는다.
-- manual 0042 다음에 적용한다(아래 첫 검사가 본다).
--
-- 적용(로컬, bash): bash /c/Users/PC/Desktop/dev/webdeb-colab-kit-ADAPTIVE/projects/fankkuk/supabase/manual/apply-0043.sh
-- 운영: Supabase SQL 편집기에 이 파일 내용을 그대로 붙여 넣어 실행한다. 앱 배포와 순서는 상관없다.
-- 확인: npx vitest run --config vitest.integration.config.mts signup-kakao-sign-db signature-link-db creator-address-sign-db
--   → 「스무 번」 시험 넷이 적용 전에는 실패하고 적용 뒤에는 통과한다.
--
-- 무엇을 바꾸나 — 세 길(start_signup_sign · start_signature_link · start_creator_address_sign)의 「1시간」·「하루」 한도만 10 → 20.
--   같은 접속 주소(IP) 하루 20번, 승인 요청(주문당 하루 5번)은 그대로다.
-- 어떻게: 0042 와 같다 — 지금 DB 의 정의에서 한도 줄의 글자만 바꿔 다시 만든다. 바꿀 글자가 함수마다 정확히 한 번 있어야 하고, 없으면 멈춘다.
--   이미 20 이면 건너뛴다(다시 돌려도 결과가 같다).
-- 파일 전체가 한 트랜잭션이다 — 중간에 실패하면 아무것도 남지 않는다.

begin;

do $$
begin
  if position(') >= 10 then' in pg_get_functiondef('public.start_creator_address_sign'::regproc)) = 0
     and position(') >= 20 then' in pg_get_functiondef('public.start_creator_address_sign'::regproc)) = 0 then
    raise exception 'manual/0042 를 먼저 적용해야 한다';
  end if;
end $$;

do $$
declare
  v_edit record;
  v_oid oid;
  v_def text;
  v_count int;
begin
  for v_edit in
    select * from (values
      ('start_signup_sign',
       'r.phone_hash = p_phone_hash and r.requested_at > v_now - interval ''1 hour'') >= 10 then',
       'r.phone_hash = p_phone_hash and r.requested_at > v_now - interval ''1 hour'') >= 20 then'),
      ('start_signup_sign',
       'r.phone_hash = p_phone_hash and r.requested_at >= v_day_start) >= 10' || chr(10),
       'r.phone_hash = p_phone_hash and r.requested_at >= v_day_start) >= 20' || chr(10)),
      ('start_signature_link',
       'r.creator_id = v_creator_id and r.requested_at > v_now - interval ''1 hour'') >= 10 then',
       'r.creator_id = v_creator_id and r.requested_at > v_now - interval ''1 hour'') >= 20 then'),
      ('start_signature_link',
       'r.creator_id = v_creator_id and r.requested_at >= v_day_start) >= 10' || chr(10),
       'r.creator_id = v_creator_id and r.requested_at >= v_day_start) >= 20' || chr(10)),
      ('start_creator_address_sign',
       'r.creator_id = v_creator_id and r.requested_at > v_now - interval ''1 hour'') >= 10 then',
       'r.creator_id = v_creator_id and r.requested_at > v_now - interval ''1 hour'') >= 20 then'),
      ('start_creator_address_sign',
       'r.creator_id = v_creator_id and r.requested_at >= v_day_start) >= 10 then',
       'r.creator_id = v_creator_id and r.requested_at >= v_day_start) >= 20 then')
    ) as e(fn, old_text, new_text)
  loop
    -- 이름이 같은 함수가 하나뿐이어야 한다(옛 인자 판이 남아 있으면 어느 쪽을 고칠지 모른다)
    select count(*) into v_count from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = v_edit.fn;
    if v_count <> 1 then
      raise exception '함수 public.% 가 % 개다 — 하나여야 한다', v_edit.fn, v_count;
    end if;
    select p.oid into v_oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = v_edit.fn;
    v_def := replace(pg_get_functiondef(v_oid), chr(13), '');

    v_count := (length(v_def) - length(replace(v_def, v_edit.old_text, ''))) / length(v_edit.old_text);
    if v_count = 0 and position(v_edit.new_text in v_def) > 0 then
      raise notice '%: 이미 20 — 건너뜀', v_edit.fn;
      continue;
    end if;
    if v_count <> 1 then
      raise exception '%: 바꿀 한도 줄이 % 번 있다 — 한 번이어야 한다: %', v_edit.fn, v_count, v_edit.old_text;
    end if;
    execute replace(v_def, v_edit.old_text, v_edit.new_text);
  end loop;
end $$;

-- 끝 검사: 세 함수 모두 한도 10 이 남지 않았다(0042 전에는 세 함수에 「) >= 10」이 없었다 — 0042 가 넣은 여섯 자리(세 함수 × 1시간·하루)뿐이다).
-- 「) >= 20」 개수로 세지 않는다 — 가입·설정 연결 함수에는 접속 주소 하루 20번 줄이 이미 있다
do $$
declare
  v_fn text;
  v_def text;
begin
  foreach v_fn in array array['start_signup_sign', 'start_signature_link', 'start_creator_address_sign'] loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = v_fn;
    if position(') >= 10' in v_def) > 0 then
      raise exception '%: 한도 10 이 남았다', v_fn;
    end if;
  end loop;
end $$;

commit;
