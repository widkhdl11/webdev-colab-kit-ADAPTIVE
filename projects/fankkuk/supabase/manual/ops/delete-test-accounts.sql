-- 시험으로 가입한 계정을 골라 지운다 — 적은 계정과 그 계정에 이어진 데이터만. 다른 회원은 남는다.
-- 사람이 Supabase SQL 편집기에서 직접 실행한다(에이전트는 로컬에도 실행하지 않는다). 되돌릴 수 없다.
-- 엔진(부모 없는 행을 끝까지 지우고 마지막에 다시 검사)은 purge-keep-review-account.sql 과 같다. 고르는 쪽만 거꾸로다.
--
-- 쓰는 법
--   1. 아래 「여기만 고친다」에 지울 계정을 적는다. 둘 중 하나만 써도 되고 둘 다 써도 된다.
--        del_login_ids — 로그인 아이디(member-lookup-1-accounts.sql 의 login_id)
--        del_phones    — 가입할 때 쓴 휴대폰 번호(하이픈 있어도 됨)
--   2. apply 를 false 로 둔 채 파일 전체를 붙여 넣고 Run.
--      → 끝에서 일부러 오류를 내며 전부 되돌린다. 오류 문구에 「누가 지워지고, 무엇이 몇 줄 지워질지」가 나온다.
--   3. 명단과 숫자가 맞으면 apply 를 true 로 바꿔 다시 Run. 이때만 실제로 지워진다.
--
-- 전화번호로 찾을 때 주의: DB 에는 번호가 암호문으로만 있고, 사람이 읽을 수 있는 것은 앞 3자리·뒤 4자리뿐이다.
-- 그래서 앞 3자리·뒤 4자리가 같은 다른 회원도 함께 잡힐 수 있다. 미리보기 명단에 모르는 아이디가 있으면 apply 하지 말고 아이디로 지운다.
--
-- 무엇이 지워지나
--   · 적은 계정(auth.users·profiles)과, 그 계정을 가리키던 행 전부, 그 행을 가리키던 행 전부
--     (크리에이터 페이지·선물·상자·결제·환불·역조공·사무실 처리 기록·알림·문의·주소·연락처·서명 기록 …).
--     예를 들어 다른 회원이 시험 크리에이터에게 보낸 선물도 그 크리에이터에 이어져 있으므로 같이 지워진다 — 미리보기 숫자로 확인한다.
--   · 그 계정의 접속 기록: 휴대폰 확인 코드(그 계정 번호의 것), 번호 변경 기록, 비밀번호 시도.
-- 무엇이 남나
--   · 다른 회원 전부, 운영자 계정(운영자는 적어도 지우지 않고 멈춘다), 사이트 설정.
--   · IP 로만 남는 가입 확인 횟수·로그인 링크 실패 기록(계정을 가리키지 않는다. 시간이 지나면 의미가 없어진다).
--   · 저장소(Storage)의 사진 파일, 토스 쪽 결제 기록 — SQL 로는 지워지지 않는다.
--   · 이미 탈퇴한 계정 — 탈퇴하면 아이디가 withdrawn_… 로 바뀌어 원래 아이디로는 찾을 수 없다.

begin;

set local session_replication_role = replica;

create temp table _purge_report (tbl text, rows_deleted bigint) on commit drop;

do $purge$
declare
  -- ▼ 여기만 고친다 (안 쓰는 칸은 array[]::text[] 그대로)
  del_login_ids text[] := array[]::text[];   -- 예: array['test_fan01', 'test_creator01']
  del_phones    text[] := array[]::text[];   -- 예: array['010-1234-5678']
  apply boolean := false;
  -- ▲

  phone_digits text[];
  target_ids uuid[];
  target_logins text[];
  target_hashes text[];
  who text;
  d text;
  members_before bigint;
  r record;
  cond text;
  pass int := 0;
  changed bigint;
  n bigint;
  report text;
begin
  if coalesce(array_length(del_login_ids, 1), 0) + coalesce(array_length(del_phones, 1), 0) = 0 then
    raise exception '지울 아이디나 전화번호를 del_login_ids · del_phones 에 적어 주세요';
  end if;

  -- 아이디: 적은 것이 모두 있어야 한다(오타로 하나가 빠진 채 진행하지 않는다)
  select count(*) into n from public.profiles p where p.login_id = any (del_login_ids);
  if n <> coalesce(array_length(del_login_ids, 1), 0) then
    raise exception '아이디 % 중 찾은 계정이 %개뿐입니다 — 아이디를 확인해 주세요', del_login_ids, n;
  end if;

  -- 전화번호: 숫자만 남기고 꼴을 본 뒤, 번호마다 하나 이상 찾아져야 한다
  select coalesce(array_agg(regexp_replace(x, '[^0-9]', '', 'g')), array[]::text[]) into phone_digits from unnest(del_phones) x;
  foreach d in array phone_digits loop
    if d !~ '^01[016789][0-9]{7,8}$' then
      raise exception '휴대폰 번호 꼴이 아닙니다: %', d;
    end if;
    select count(*) into n from pii.account_contacts c where c.phone_prefix = left(d, 3) and c.phone_last4 = right(d, 4);
    if n = 0 then
      raise exception '번호 %-****-% 로 찾은 계정이 없습니다', left(d, 3), right(d, 4);
    end if;
  end loop;

  select array_agg(distinct s.id) into target_ids
  from (
    select p.id from public.profiles p where p.login_id = any (del_login_ids)
    union
    select c.account_id from pii.account_contacts c
     where exists (select 1 from unnest(phone_digits) x where c.phone_prefix = left(x, 3) and c.phone_last4 = right(x, 4))
  ) s;

  if exists (select 1 from public.profiles p where p.id = any (target_ids) and p.role = 'operator') then
    raise exception '운영자 계정은 지우지 않습니다 — 명단에서 빼 주세요: %',
      (select string_agg(p.login_id, ', ') from public.profiles p where p.id = any (target_ids) and p.role = 'operator');
  end if;

  select string_agg(format('%s (%s, %s, 가입 %s)', p.login_id, p.role, p.nickname,
                           to_char(p.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD')), E'\n  ' order by p.created_at),
         array_agg(lower(p.login_id))
    into who, target_logins
    from public.profiles p where p.id = any (target_ids);
  select coalesce(array_agg(c.phone_hash), array[]::text[]) into target_hashes
    from pii.account_contacts c where c.account_id = any (target_ids) and c.phone_hash is not null;
  select count(*) into members_before from public.profiles;

  -- 1) 회원
  delete from auth.users where id = any (target_ids);
  get diagnostics n = row_count; insert into _purge_report values ('auth.users', n);
  delete from public.profiles where id = any (target_ids);
  get diagnostics n = row_count; insert into _purge_report values ('public.profiles', n);

  -- 2) 그 계정의 접속 기록 중 FK 로 이어지지 않은 것 — 번호 해시·계정 ID·아이디로 골라 지운다
  delete from pii.phone_verifications where phone_hash = any (target_hashes);
  get diagnostics n = row_count; insert into _purge_report values ('pii.phone_verifications', n);
  delete from public.phone_change_events where account_id = any (target_ids);
  get diagnostics n = row_count; insert into _purge_report values ('public.phone_change_events', n);
  delete from public.password_attempts where login_key = any (target_logins);
  get diagnostics n = row_count; insert into _purge_report values ('public.password_attempts', n);

  -- 3) 부모가 없어진 행을 더 없을 때까지 지운다(트리거가 꺼져 FK 의 연쇄 삭제도 꺼졌으므로 직접)
  loop
    pass := pass + 1;
    changed := 0;
    for r in
      select c.conrelid::regclass as child, c.confrelid::regclass as parent, c.conkey, c.confkey
      from pg_constraint c
      where c.contype = 'f'
        and c.conrelid::regclass::text !~ '^pg_'
        and (select nspname from pg_namespace where oid = (select relnamespace from pg_class where oid = c.conrelid))
            in ('public', 'pii', 'auth')
    loop
      select
        string_agg(format('t.%I is not null', ca.attname), ' and ') || ' and not exists (select 1 from '
          || r.parent::text || ' p where '
          || string_agg(format('p.%I = t.%I', pa.attname, ca.attname), ' and ') || ')'
      into cond
      from unnest(r.conkey, r.confkey) as k(ck, pk)
      join pg_attribute ca on ca.attrelid = r.child and ca.attnum = k.ck
      join pg_attribute pa on pa.attrelid = r.parent and pa.attnum = k.pk;

      execute format('delete from %s t where %s', r.child, cond);
      get diagnostics n = row_count;
      if n > 0 then
        changed := changed + n;
        insert into _purge_report values (r.child::text, n);
      end if;
    end loop;
    exit when changed = 0;
    if pass > 50 then
      raise exception '부모 없는 행 지우기가 50번 넘게 돌았습니다 — 멈추고 되돌립니다';
    end if;
  end loop;

  -- 4) 마지막 확인: 부모 없는 행이 하나도 없어야 하고, 회원은 지운 수만큼만 줄어야 한다
  for r in
    select c.conrelid::regclass as child, c.confrelid::regclass as parent, c.conkey, c.confkey
    from pg_constraint c
    where c.contype = 'f'
      and (select nspname from pg_namespace where oid = (select relnamespace from pg_class where oid = c.conrelid))
          in ('public', 'pii', 'auth')
  loop
    select
      string_agg(format('t.%I is not null', ca.attname), ' and ') || ' and not exists (select 1 from '
        || r.parent::text || ' p where '
        || string_agg(format('p.%I = t.%I', pa.attname, ca.attname), ' and ') || ')'
    into cond
    from unnest(r.conkey, r.confkey) as k(ck, pk)
    join pg_attribute ca on ca.attrelid = r.child and ca.attnum = k.ck
    join pg_attribute pa on pa.attrelid = r.parent and pa.attnum = k.pk;
    execute format('select count(*) from %s t where %s', r.child, cond) into n;
    if n > 0 then
      raise exception '% 에 부모(%) 없는 행이 %줄 남았습니다 — 전부 되돌립니다', r.child, r.parent, n;
    end if;
  end loop;

  if (select count(*) from public.profiles) <> members_before - array_length(target_ids, 1) then
    raise exception '지운 회원 수가 맞지 않습니다 — 전부 되돌립니다';
  end if;

  select string_agg(tbl || ' ' || total, E'\n' order by total desc)
  into report
  from (select tbl, sum(rows_deleted) as total from _purge_report group by tbl) s;

  if not apply then
    raise exception E'[미리보기 — 아무것도 바뀌지 않았습니다]\n지울 회원 %명:\n  %\n지워질 줄:\n%',
      array_length(target_ids, 1), who, coalesce(report, '(없음)');
  end if;

  raise notice E'지웠습니다. 지운 회원 %명:\n  %\n%', array_length(target_ids, 1), who, report;
end
$purge$;

commit;
