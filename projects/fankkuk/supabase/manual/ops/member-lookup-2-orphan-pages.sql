-- 회원 한눈에 보기 (읽기만 — 아무것도 바꾸지 않는다). Supabase SQL 편집기에서 사람이 실행한다.
-- 운영자 「회원 목록」 화면(2026-12-03 커밋)이 배포되기 전까지 쓰는 임시 조회다.
-- 이메일 주소·휴대폰 번호는 꺼내지 않는다 — 이메일은 상태(확인됨 / 확인 대기 / 없음)만.
-- 시각은 서울 시간이다.

-- Supabase SQL 편집기는 여러 쿼리를 한 번에 돌리면 마지막 결과만 보여 준다 — 그래서 쿼리 하나에 파일 하나로 나눈다.

-- ② 계정이 연결되지 않은 크리에이터 페이지 — 탈퇴 등으로 계정이 끊긴 페이지다(계정이 지워지면 연결만 비워진다).
select cr.slug                                                                 as creator_page,
       cr.name                                                                 as creator_name,
       to_char(cr.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')  as created_at
  from public.creators cr
 where cr.profile_id is null
 order by cr.created_at;
