-- 크리에이터가 가입 단계를 어디까지 했는지 (읽기만 — 아무것도 바꾸지 않는다). Supabase SQL 편집기에서 사람이 실행한다.
-- 주소·번호·서명 내용은 꺼내지 않는다 — 했는지(시각)만.
--
-- 크리에이터 가입 순서(signup 스펙 흐름)와 이 쿼리의 칸:
--   1~3. 역할 고르기 · 정보 입력 · 휴대폰 확인(크리에이터는 카카오 서명)  → 끝나면 계정이 생긴다: joined_at
--        카카오 서명으로 승인 서명이 연결됐는지                          → sign_linked_at (비면 서명 연결 안 됨)
--   4.   배송지 등록                                                    → address_saved_at (비면 안 함)
--   5.   채널 만들기(활동명·팬덤 이름·태그)                              → channel_name (비면 채널을 안 만듦)
--        팬꾹 링크 만들기(확인 요청 칸의 첫 단계 — 없으면 요청이 「팬꾹 링크를 먼저 만들어 주세요」로 거절된다) → link_handle
--        채널 확인 요청                                                  → verify_* (요청이 없으면 verify_requests = 0)
--   확인됨(크리에이터 찾기에 나옴)                                       → identity_verified
-- 「채널 인증 요청이 안 왔다」면 verify_requests = 0 이고, 그 앞 칸 중 처음 빈 곳이 멈춘 단계다.
-- last_stop: 2026-12-03 부터 남는 멈춤 기록의 마지막 줄(creator-verification INV-V23)
--   later_channel_new = 채널 만들기 전 「나중에 하기」 · later_channel_made = 채널 확인 칸에서 「나중에 하기」
--   verify_refused:<코드> = 확인 요청 거절 — url_shape 주소 꼴 틀림 · url_unsupported 받지 않는 플랫폼 · fkv05 이미 등록된 채널 · fkv06 이미 확인 중인 채널 · fkv04 요청 횟수 다 씀 · fkv17 팬꾹 링크 없음
--   (이 칸은 마이그레이션 20261203000010 을 운영에 적용한 뒤에만 쓸 수 있다)

select p.login_id,
       to_char(p.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')        as joined_at,
       to_char(u.last_sign_in_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')    as last_login,
       to_char(sl.linked_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')         as sign_linked_at,
       to_char(ca.updated_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')        as address_saved_at,
       nullif(cr.name, '')                                                           as channel_name,
       (select h.handle from public.creator_handles h where h.creator_id = cr.id and h.retired_until is null) as link_handle,
       (select count(*) from public.creator_verification_applications a where a.account_id = p.id) as verify_requests,
       la.platform                                                                   as verify_platform,
       la.status                                                                     as verify_status,   -- 확인 대기는 posted
       to_char(la.issued_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')         as verify_requested_at,
       la.reason_code                                                                as verify_reason,
       cr.identity_verified,
       (select s.event || coalesce(':' || s.code, '') || ' · ' || to_char(s.at at time zone 'Asia/Seoul', 'MM-DD HH24:MI')
          from public.creator_signup_stops s where s.account_id = p.id order by s.at desc limit 1) as last_stop
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join public.creators cr on cr.profile_id = p.id
  left join pii.signature_links sl on sl.creator_id = cr.id
  left join pii.creator_addresses ca on ca.creator_id = cr.id
  left join lateral (
    select a.platform, a.status, a.issued_at, a.reason_code
      from public.creator_verification_applications a
     where a.account_id = p.id
     order by a.issued_at desc nulls last
     limit 1
  ) la on true
 where p.role = 'creator'
   and p.login_id not like 'withdrawn\_%'
 order by p.created_at;
