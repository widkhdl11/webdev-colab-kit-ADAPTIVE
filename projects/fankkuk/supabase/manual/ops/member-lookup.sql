-- 회원 한눈에 보기 (읽기만 — 아무것도 바꾸지 않는다). Supabase SQL 편집기에서 사람이 실행한다.
-- 운영자 「회원 목록」 화면(2026-12-03 커밋)이 배포되기 전까지 쓰는 임시 조회다.
-- 이메일 주소·휴대폰 번호는 꺼내지 않는다 — 이메일은 상태(확인됨 / 확인 대기 / 없음)만.
-- 시각은 서울 시간이다.

-- ① 가입한 계정 전부 (가입 순서). 탈퇴 처리된 가명 계정은 뺀다.
select p.login_id                                                              as login_id,       -- 로그인 아이디
       p.role                                                                  as role,           -- fan / creator / operator(운영자)
       p.nickname                                                              as nickname,
       cr.name                                                                 as creator_name,   -- 크리에이터 페이지에 보이는 이름(크리에이터만)
       cr.slug                                                                 as creator_page,   -- 크리에이터 페이지 주소의 끝부분
       to_char(p.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')   as joined_at,      -- 가입일
       to_char(u.last_sign_in_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') as last_login,
       case when c.email is not null then 'confirmed'                         -- 확인됨 — 알림 메일이 간다
            when c.pending_email is not null then 'waiting'                   -- 확인 대기 — 알림 메일이 안 간다
            else 'none' end                                                    as email_state,
       p.id                                                                    as account_id
  from public.profiles p
  left join public.creators cr on cr.profile_id = p.id
  left join pii.account_contacts c on c.account_id = p.id
  left join auth.users u on u.id = p.id
 where p.login_id not like 'withdrawn\_%'
 order by p.created_at;

-- ② 계정이 연결되지 않은 크리에이터 페이지 — 탈퇴 등으로 계정이 끊긴 페이지다(계정이 지워지면 연결만 비워진다).
select cr.slug                                                                 as creator_page,
       cr.name                                                                 as creator_name,
       to_char(cr.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')  as created_at
  from public.creators cr
 where cr.profile_id is null
 order by cr.created_at;
