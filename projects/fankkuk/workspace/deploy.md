---
project: fankkuk
status: deployed
basis: 68583c2a5ef2
---

# 배포 기록 — fankkuk

## 2026-12-12 — 쌓인 로컬 커밋 전체(사이드바 팔로우 구역·「나를 팔로우한 팬」·fan_profile 본인만·팬 사진 무작위 이름·사진 복사 고침·다른 세션 커밋)

- 순서: 사용자가 운영 DB 에 20261212000200 → 000300 → 000400 → 000500 적용, 확인 SQL 여섯 줄 true → review 107절(basis ee8cb554c264) → 사용자 「다 true 다 푸쉬해」 → `git push origin main`(937807ff..08c8659e, 사인오프 검사 통과) → Vercel `-xqne` success.
- 남은 일: 사용자가 운영에서 팬 사진 이름 옮기는 스크립트(docs/ops/fan-photo-rename.md) 실행 · 운영 사이드바 화면 확인(사용자).

## 2026-12-12 — 개인정보처리방침 12-12 판 바로 시행 · 세 곳 더함 · 보안 안내 문장 · 시행되지 않은 판 표시

- 순서: code-reviewer(높음 1·중간 1 고침) → review 106절(basis ae5bdd206ccb) → 사용자 「응 추천대로」 → 작업 폴더에서 origin/main 위에 `src/widgets/legal` 여섯 파일만 얹어 `git push origin HEAD:main`(ba96c33b..937807ff, push 전 사인오프 검사 통과) → Vercel `-xqne` success(빌드 대기 포함 약 25분).
- 운영 DB 변경 없음. 방침 개정 공지는 사용자가 관리자 화면에 올린다. 운영 화면은 직접 열어 보지 않았다.

## 2026-12-12 — 상단 바 폭 화면 전체 · 양옆 여백 · 홈에서 로고 누르면 맨 위로

- 순서: review 97절(basis 54a2aeda1848, ui-reviewer) → 사용자 「푸쉬해줘」 → `git push origin main`(9811438a..53660e48, push 전 사인오프 검사 통과) → Vercel `-xqne` success.
- 확인: fankkuk.com `/`·`/terms`·`/creators` 200. 운영 화면을 직접 열어 폭·여백을 보지는 않았다(사용자 확인 대기). DB 변경 없음.

## 2026-12-12 — 응답 시간 4단계: 화면의 로그인 확인을 서명 확인으로 (+ 1~3단계는 앞 배포에 함께 나감)

- 순서: review 96절(basis a99e49d8eb36, code-reviewer·security-reviewer) → 사용자 「푸쉬해」 → `git push origin main`(8b69d64c..9811438a, push 전 사인오프 검사 통과) → Vercel 운영(-xqne) success. DB 변경 없음.
- 1~3단계(배너 WebP·홈 읽기 같이 묻기·홈 로딩 화면 f5b5c293)는 위 8b69d64c 까지의 push 에 다른 세션 커밋과 함께 먼저 나갔다.
- 운영 확인(로그인 없이): fankkuk.com / 200, 배너가 introduction-no-button.webp · 로그인 안 한 /me 와 가짜 로그인 쿠키를 붙인 /me 둘 다 /login 으로 넘김(NEXT_REDIRECT). 운영 계정으로 로그인해 보는 것은 사용자 몫(에이전트는 운영 로그인 안 함).
- 되돌릴 때: 802804f2 되돌리기(스펙 INV-L2 문장도 함께 돌아간다).

## 2026-12-12 — 기본 커버 고양이 그림 · 초기 크리에이터 카드 반투명 배지·하트 팔로우 (+ 다른 세션 커밋 함께)

- 순서: review 94절(basis 68583c2a5ef2, ui-reviewer) → 사용자가 직접 push 40594ef5..8b69d64c(에이전트 push 는 권한 검사가 막음, 다른 세션 커밋 포함 19개) → Vercel 운영(-xqne np4vtyhzp) Ready.
- 함께 나간 다른 세션 커밋: 상단 바 유리·숨김(53f68452~e5eeff5c), 소식·공지 새 배치(389e2286), 채널 인증 예시 보기(4f6fcbc9), 홈 응답 시간(8ca9574a·f5b5c293).
- DB 변경 없음.
- 확인: https://fankkuk.com/ · /creators 200, 고양이 그림 200. 운영 메인 1440 캡처에서 사진 없는 초기 카드에 회색 고양이 배경, 사진 카드에 짙은 반투명 칩, 하트 원 팔로우가 보였다.
- 남은 것: 납작한 배너(크리에이터 찾기 카드)·공개 페이지 휴대폰에서 고양이가 귀만 보임 — 그림 기준을 오른쪽 아래로 바꿀지 사용자 판단.

## 2026-12-09 — 운영의 가짜 확인 창구 점검 (사용자 질문 「시험용이 악용될 여지는 없나」)

- 운영 DB 읽기 전용 조회(사용자 실행): `public.local_dev_flags` 0건 — 가짜 서명 허용 줄 없음, DB 가 fake 서명(주문 승인·서명 연결·주소 서명)을 거부한다 · `approval_signatures` kakao 1 · `pii.signature_links` kakao 1(12-01 의 잼댕 fake 연결은 더는 없음).
- 앱: 사용자가 Vercel 운영 설정에서 `FANKKUK_TEST_SITE` 를 지움. 다시 배포해야 반영된다 — 반영 전까지 휴대폰 확인·채널 플랫폼 로그인 확인은 가짜 창구가 열려 있다(이 둘은 DB 잠금이 없다).
- 남은 확인: 다시 배포 · 운영 솔라피 다섯 값(없으면 가입이 막힘) · 서명 게이트웨이 서버의 `FANKKUK_TEST_SITE` · 가짜로 확인됐을 수 있는 채널(`creator_channel_claims` 에 확인 방식 칸이 없어 쿼리로 못 가린다).

## 2026-12-09 — 크리에이터 카드 · 메인 재구성 2·3단계 · 선물함 마감 두 단계·이전 단계·주소 지우는 때 · 배너 관리자 이관 · 운영자 승인 칸

- 순서: 운영 DB 먼저(사용자) → review 74절 사인오프(basis 5db228d943fd, 사용자 「추천대로」) → push 5df65b3b..8a787a55(84커밋) → Vercel 운영(-xqne).
- 운영 DB: `migration list` 에 빈 줄 8개 — 20261206000010(배경 두 장)은 이미 적용돼 있어(제약 bgm-·set_creator_image p_pair 확인) `migration repair --status applied` 로 기록만, 나머지 7개(20261205000030 예약어 fan-send · 20261208000100 배너 자리 · 000200 이전 단계 · 000400 초기 판 · 000500 마감 7일 · 20261209000100 승인 칸 · 000300 주소 지우는 때)는 `db push --linked --include-all`. 적용 뒤 읽기 전용 확인: 빈 줄 0 · fan-send 1줄 · 새 함수 5개 있음. manual SQL 없음.
- 적용과 push 사이 몇 분은 옛 코드 + 새 DB — 관리자 배너 저장(admin_save_banner 없음)과 공개 배너 칸(list_banners 자리 인자)이 어긋났다. 옛 카드식 배너는 마이그레이션이 끝남 처리 — 운영자가 새 배너를 올려야 칸이 찬다.
- 선물함 주소 규칙은 방침 12-09 판 시행일(2027-01-08) 전부터 운영 — 사용자 결정(DECISIONS 2026-12-09). 적용 시점 운영 선물함 모두 open, 닿은 주소 0건.
- 확인: https://fankkuk.com/ · /creators 200, 메인에 「초기 크리에이터」 판(새 코드) 보임. Vercel 상태 줄은 CLI 출력이 깨져 직접 읽지 못했다.
- 전체 `npm test` 는 다른 세션의 커밋 안 된 알림톡 문서 때문에 10개 실패 — push 된 커밋과 무관.

## 2026-12-07 (2) — 프로필 탭 배치 재작업 · 생일 월·일 첫 줄 「월」·「일」 · 메인 히어로 배경 선물 아이콘

- 순서: review 66절(프로필 탭, 6f0a3c7b6f2a) · 67절(생일 월 문구, 캡처 확인) · 68절(히어로 배경, 다른 세션 — 캡처 확인 + security-reviewer, basis 4d5de98ec101) → push 54f70a5b..16d47a3d(사용자 「확인 푸쉬해라」 · 히어로 세션과 같은 때 올라감) → Vercel 운영(-xqne) 성공 15:32 → https://fankkuk.com/ 200 · /creator/profile?tab=profile 200
- 코드 커밋 3: 7d770059(프로필 탭) · 959dd319(생일 월 문구) · c641a155(히어로 배경) — 나머지는 문서
- DB 변경 없음 — 54f70a5b..16d47a3d 의 파일 목록에 supabase/ 0개
- push 전 검사: 이 세션의 처음 두 번 push(caba3607 까지만)는 GitHub 쪽 저장 오류(remote unpack failed)로 거부됐고, 그 사이 히어로 세션이 전체를 올렸다
- 운영 화면은 응답 코드만 확인했다(로그인이 필요한 내 팬꾹 설정, 운영에서 시험 로그인 안 함) — 같은 코드를 로컬에서 1440·390·320 으로 확인(review 66·67절)

## 2026-12-07 — 공개 페이지 재배치 · 선물함 만들기 한 화면 · 신청 마감 칸 · 상세 카드 최소 높이 · 팬 계정 설정 재배치

- 순서: push b24d6aee..1e78454d 12-06 23:00(사용자 「푸쉬」, review 사인오프 전) → Vercel 운영 성공 23:07 → review 63절 사인오프(basis 8bd1969aa287, a8f76db8 — security·ux·code·ui) → push 1e78454d..e9898752 00:21(다른 세션, 사용자 「푸쉬」) → Vercel 운영(-xqne) 배포 8328182668 성공 00:28 → https://fankkuk.com/ 200 · https://fankkuk.com/me 200
- 코드 커밋 9: 42ce6a54(신청 마감 칸) · 13d24652 · e6d1c668 · 4a5e19d1 · 1e78454d(공개 페이지) · 88fd09e2(상세 카드) · 2a382273(팬 계정 설정) · 1590a21c(넘김 초점) · 02a3101f(문서) — 나머지 14개는 문서
- DB 변경 없음 — b24d6aee..e9898752 의 파일 목록에 supabase/ 0개
- 운영 화면은 응답 코드만 확인했다(운영에서 시험 로그인 안 함) — 같은 코드를 로컬에서 1440·390 으로 확인(review 63절)

## 2026-12-06 (3) — 내 팬꾹 설정 회색 바탕 + 흰 카드 · 배경 카드 흰 면 · 팬마크 안내 네 줄 · 계정 설정 한 칸만 열림 · 이름 「내 팬꾹 설정」 · 사이드바 아이콘

- 순서: review 61절 사인오프(basis 8e56dc162e34) → push 547eedaf..f3a407ac(코드 커밋 9 + 문서) 16:30 → Vercel 운영(-xqne) 성공 16:37 → https://fankkuk.com/ 200
- DB 변경 없음 — 올린 커밋의 파일 목록에 supabase/ 0개
- 운영 화면은 직접 열어 보지 않았다(로그인이 필요한 내 팬꾹 설정 화면) — 같은 코드를 로컬에서 1440·390 으로 확인(review 61절)
- 같이 올라간 다른 세션 커밋: 61ccb970(계정 설정 한 칸) · e7d4726e(이름) · 27fbccb8(아이콘) · f3a407ac(금지어 검사 문서) — 모두 61절 범위

## 2026-12-06 (2) — 「채널 설정」 이름 · 채널 탭 인증 전 판 · 배경 사진 칸 두 장

- 순서: push 80ddff13..bfdc13f3(14커밋, 코드 51edfaf3·17a20b6f·22bf073d·2323a163 + 문서) 14:54 → Vercel 운영(-xqne) 성공 15:01 → https://fankkuk.com/ 200
- DB 변경 없음 — 마이그레이션·수동 SQL 이 든 커밋이 없다(올린 커밋의 파일 목록에 supabase/ 0개)
- 운영 화면은 직접 열어 보지 않았다(로그인이 필요한 채널 설정 화면) — 같은 코드를 로컬에서 1440·768·767·390·320 으로 확인(review 60절)
- 같이 올라간 bfdc13f3 은 배경 카드 배치 비교 시안(문서)이다 — 그 배치를 바꾸는 작업은 다른 세션에서 진행 중

## 2026-12-06 — 프로필 수정 v3·v4 · 사진 자르기 창 · 배경 사진 PC·모바일 두 구역 · /pricing·공개 소개 리뷰 반영

- 순서: 사용자가 운영 DB 에 20261206000010(배경 짝 파일 — 제약 bg-/bgm-, set_creator_image p_pair) 적용(「했다」) → push 02d7dddb..f5fba872(24커밋) → Vercel 운영(-xqne) 성공 13:42 → v4 리뷰 반영·59절 사인오프 뒤 push f5fba872..d2d3195c(5커밋, DB 변경 없음) → 성공 14:17
- **DB 가 앱보다 먼저(의도)** — 새 앱은 배경을 두 장(bgm-)으로 저장하고 DB 에 짝 표시를 보낸다. 옛 DB 면 제약이 bgm- 경로를 거부해 배경 저장이 실패한다(ffb6f642 커밋 메시지 「새 코드보다 먼저」).
- 운영 확인: fankkuk.com 200. 운영 DB 를 직접 읽어 확인하지는 않았고(사용자 적용 말로 받음), 자르기 창·배경 저장 흐름은 운영에서 돌리지 않았다 — 로컬 next dev 에서 확인(review 59절 화면 근거).
- 배포 빌드의 단위 시험 통과(빌드가 시험을 먼저 돌림). 로컬 같은 커밋: 467파일 4,252 통과.

## 2026-12-05 오후 — 채널 인증 취소 뒤 결제 전 주문 결제 막기 · 「6자리 없는 상자」 메일 「배송 지연 안내」

- 순서: 사용자 「푸쉬해」 → push 5692f1b8..0f345f2c(14커밋 — 이 작업 672c05be·0f345f2c, 나머지 12개는 다른 세션의 /fan-send·/pricing) → Vercel 운영(-xqne) Ready → 사용자가 운영 DB 에 20261205000040 적용(「했다」).
- **앱이 DB 보다 먼저(의도)** — DB 가 먼저면 옛 앱이 새 거부 코드(FKV22)를 몰라 해당 주문의 결제 성공 주소가 오류 화면이 된다.
- 운영 DB 읽기 전용 확인(`supabase db query --remote --read-only`): claim_payment plpgsql·FKV22·for share·identity_verified 있음 · resume_gift_payment FKV22 있음 · gift_payment_resumable 은 옛 정의 그대로(인증 조건 없음 — 의도). 기록표(migration list)에는 처음에 20261205000040 이 빠져 있었다(함수는 적용됨) → 사용자가 `migration repair --status applied 20261205000040` → 기록표에 있음 확인. 다른 세션의 20261205000030 도 운영에 없다(그 세션 몫).
- 운영 확인: fankkuk.com/gifts/new?payment=unverified 200 · 「크리에이터의 채널 인증이 취소되어 결제되지 않았습니다」 1곳 · ?payment=constructor 200(안내 없음). 결제창을 거치는 흐름은 운영에서 돌리지 않았다.

## 2026-12-05 — 이용약관·개인정보처리방침 2026-12-05 판(시행 2026-12-12) 합침

- 순서: 공지 게시(12-05 01:09, n-4257e050146a) → 사용자 「지금 합쳐」 → 약관 브랜치 합치기 35510929 → `FANKKUK_TERMS_MERGE=1 git push`(3a01c3bd..de5f978a) → Vercel 운영 Ready. DB 변경 없음.
- 운영 확인: /terms — 「제6조 본인 채널 인증」·「100회가 되면」·「이미지만 등록할 수 있습니다」·버전 2026-12-05·시행일 2026-12-12 보임. /terms?v=2026-10-01 — 지난 판 「제6조 크리에이터 채널 소유자 확인」 보임. /privacy — 「그 확인 시각 포함」 보임.

## 2026-12-05 아침 — 1:1 문의 접수 운영자 메일 · 인증 요청 메일 플랫폼 줄 뺌 · 팬마크 권리 확인 체크 칸 제거(다른 세션)

- 순서: 사용자가 운영 DB 에 20261205000010(팬마크 권리 확인 체크 제거) 적용 → 읽기 전용 확인(기록표에 20261205000010, set_creator_image 에 P0095 없음) → 사용자 「푸쉬해」 → push d217909c..3a01c3bd(15커밋: 메일 8167bcb6·팬마크 83bf9b44·aeb49963·c853ccf8 등) → Vercel 운영 Ready.
- DB 가 코드보다 먼저 — 팬마크 코드는 체크 없이 업로드하므로 옛 DB(P0095 거부)였다면 업로드가 실패했다. 메일 둘은 DB 변경 없음.
- 운영 확인: fankkuk.com 200. 문의 접수 메일 실제 수신은 사용자가 운영에서 문의를 하나 남겨 support 메일함에서 확인(에이전트는 운영 시험 로그인을 하지 않는다). → 12-05 사용자 「확인했다」.
- 12-05 사용자 「확인했다」: support 메일함 문의 접수 메일 수신 · 운영에서 체크 칸 없이 팬마크 등록 — 둘 다 사람이 확인. 약관 제16조·방침 「권리 확인 시각」 항목은 이 배포에 없고 브랜치 fankkuk-terms-art6-20261212(fa8081f2)로 12-12 에 합친다.

## 2026-12-05 새벽 — 채널 인증 전 크리에이터에게 선물 등록 거부 · 「지금 할 일」 채널 인증 줄 문구

- 순서: 사용자 「선물 등록 거부를 먼저 내보낸다 · 6번 문구는 그 뒤에 따로」 → ① push 0128484e..b6ecc8ca(24커밋, 선물 등록 거부 e48d6f83 포함) → Vercel 운영 Ready(6분) → ② push b6ecc8ca..d217909c(문구 8957f831·줄바꿈 묶음 2864e95d) → 운영 Ready.
- **코드가 DB 보다 먼저 나갔다(의도).** 새 코드는 DB 전에 서버가 409 로 막고, register_order 는 service_role 만 실행할 수 있어 밖에서 부를 수 없다. 빠진 것은 DB 쪽 인증 조건·취소와 등록 동시 잠금(INV-V24)뿐.
- 운영 DB: 마이그레이션 20261204000040 사용자 적용 → 읽기 전용 확인(register_order 에 FKV22·for share 있음, 기록표에 20261204000040 — 처음엔 기록이 빠져 migration repair 로 맞춤). 다른 세션의 커밋 전 마이그레이션 20261205000010 이 로컬에 있어 `db push` 대신 SQL 편집기 + `migration repair --status applied 20261204000040 --remote` 로 안내.
- 운영 확인(①뒤): fankkuk.com/creators/<id> — 인증 전 셋(나히11·짹슨색슨·APLA) `data-send-chip` 1, 인증 완료(김제로) 0. 로그인한 화면은 운영에서 시험 로그인을 하지 않아 로컬 캡처(docs/design/mockups/channel-verify-captures-20261205)로 대신.

## 2026-12-03 — 이용 정지·해제 · 크리에이터 멈춤 기록 · 프로필 수정 세 탭·사이드바 「내 팬꾹」 단독 칸

- 순서: 사용자 「푸쉬해」 → push(99d3489a..d01143b4, 23커밋) → Vercel 반영. **운영 DB 적용 전에 코드가 먼저 올라갔다** — 20261203000002·0003(이용 정지)·0010(멈춤 기록)은 사용자 적용 대기. push 전 확인: 비밀번호 로그인은 막힌 계정일 때만 정지 함수를 부르고, 링크 로그인은 함수가 없으면(PGRST202) 정지 아님, 멈춤 기록은 실패해도 로그만 — 로그인·가입은 막히지 않는다. 적용 전까지 운영자 정지·해제와 멈춤 기록은 동작하지 않는다.
- 운영 DB: 사용자가 `db push --remote` 로 적용(「했다」) → `migration list --linked` 로 20261203000002·0003·0010 모두 운영(production)에 있음, 로컬과 운영 목록 차이 0.
- 운영 확인: 22:10 `/creator/customize` → `/creator/profile?tab=look#preview-image`(새 넘김) · `/creator/profile?tab=look` 200. 로그인한 화면(세 탭·사이드바)은 운영에서 시험 로그인을 하지 않아 사용자 확인 대기.

## 2026-12-03 — 「역조공」 → 「팬에게 보내기」 약관·FAQ·크리에이터 이용 안내 · 공개 요금 읽기

- 순서: 사용자가 운영 DB 에 20261202000001_public_fan_send_prices 반영 → 운영 마이그레이션 목록에 있음·함수 권한 anon·authenticated 실행 확인 → push(400b93f9, 구현 04dc2f28·리뷰 dacc3a58) → Vercel 반영.
- 운영 확인: /terms·/faq·/guide/creator·/privacy·/security·/inspection 모두 200, 「역조공」 0건 · /terms 시행일 2026-12-03 · FAQ·안내서 금액이 설정값(극소형 3,000 · 소형 3,500 · 중형 4,400 · 대형 5,500 · 서비스료 700 · 초기 300 · 50명 · 30건).
- 남음: 처리방침 시행일은 2026-11-11 그대로(사용자 답 대기) · 오픈 공지 본문은 사용자가 고친다.

## 2026-12-02 (2) — 하늘 알약 버튼 · 하늘 면 밝기 디테일 · 크리에이터 상세 다듬기

- 순서: DB 변경 없음 → review 47절 사인오프 → main push 811dce15(구현 커밋 d8c212c1), Vercel 운영 배포 success.
- 배포 뒤 확인(운영, curl): https://fankkuk.com CSS 묶음에 `--fill-on-fx` 와 `--r-button: var(--r-pill)` 이 실려 있음.

## 2026-12-02 — 크리에이터 상세 휴대폰 간격 · 전달 과정 가로 줄

- 순서: DB 변경 없음 → review 46절 사인오프 → main push a2778a75(구현 커밋 a6d35234), Vercel 운영 배포 success.
- 배포 뒤 확인(운영, curl): https://fankkuk.com 의 CSS 묶음에 새 휴대폰 규칙(`1fr auto auto 1fr`)이 실려 있음.

## 2026-12-01 (8) — 없는 공지 쪽 번호를 404 로

- 순서: DB 변경 없음 → review 45절 사인오프 → main push 97eb0f4e.
- 배포 뒤 확인(운영, curl): /notices 200 canonical https://fankkuk.com/notices · /notices?page=2 404(robots noindex, 운영 공지 0건이라 2쪽 없음) · /notices?page=abc 200 canonical https://fankkuk.com/notices.

## 2026-12-01 (7) — 공지 쪽별 대표 주소 · 크리에이터 링크 주소를 사이트 주소 설정으로

- 순서: DB 변경 없음 → review 44절 사인오프 → main push b9a2c989(빌드 식별값이 바뀐 것으로 반영 확인).
- 배포 뒤 확인(운영 HTML, curl): /notices·/notices?page=1 → https://fankkuk.com/notices · /notices?page=2&ref=x → https://fankkuk.com/notices(운영 공지 0건이라 2쪽이 없어 1쪽을 보여 준다 — ?page=2 가 남는 경우는 로컬에서 공지 9건 이상으로 확인) · /jaemdeng·/jaemdeng?ref=x → canonical·og:url https://fankkuk.com/jaemdeng, og:image https://fankkuk.com/api/og/….

## 2026-12-01 (6) — 공개 페이지를 로딩 화면 밖으로 · 설명 16줄 · noindex 둘 · 대표 주소

- 순서: DB 변경 없음 → review 43절 사인오프 → main push 6d5c13cb.
- 배포 뒤 확인(운영, 자바스크립트 없는 요청): 첫 화면 「신규 크리에이터」·/faq 「요금은 얼마인가요?」·/jaemdeng 본문(<main>) 모두 숨김 칸 밖, 스트리밍 숨김 칸(S:) 0개 — 남은 숨김 칸 하나는 Next 의 빈 메타 칸.
- canonical(<head> 안): / → https://fankkuk.com · /faq → https://fankkuk.com/faq · /jaemdeng → https://fankkuk.com/jaemdeng · /faq?ref=abc·/?ref=abc 는 쿼리 없이.
- 없는 크리에이터 주소 /nope-zz9x-404 404 · /creators/<없는 id> 404. noindex: /login 있음 · /signup/creator 있음(손님은 307 → /login?next=/signup/creator) · /signup 없음. 설명 /guide/fan·/notices·/support 사용자 문구와 글자 그대로 같음.

## 2026-12-01 (5) — 첫 화면 JSON-LD 를 innerHTML 없이

- 순서: DB 변경 없음 → review 42절 사인오프 → main push 5a6c001b.
- 배포 뒤 확인(운영 HTML, curl): 첫 화면 `<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"팬꾹","url":"https://fankkuk.com"}</script>` 그대로 · `dangerouslySetInnerHTML` 흔적 0.

## 2026-12-01 (4) — 옛 주소 넷 next.config 308 넘김

- 순서: DB 변경 없음 → review 41절 사인오프 → main push 358b32e9.
- 배포 뒤 확인(운영, 넘김을 따라가지 않는 curl): /notice → `HTTP/1.1 308 Permanent Redirect`·`Location: /notices` · /notice?page=2 → 308 /notices?page=2 · /creator/customize → 308 /creator/profile?tab=channel#preview-image · /creator/revgifts/new → 308 /creator/revgift-boxes/new · /me/revgifts/RG-4F8K2A → 308 /gifts/RG-4F8K2A · /me/revgifts/a/b → 404 · /notices → 200.

## 2026-12-01 (3) — 공개 페이지 제목 7개

- 순서: DB 변경 없음 → review 40절 사인오프 → main push bebd4510.
- 배포 뒤 확인(운영 HTML, curl): /about 「소개 | 팬꾹」 · /creators 「크리에이터 찾기 | 팬꾹」 · /notices 「공지사항 | 팬꾹」 · /support 「고객센터 | 팬꾹」 · /login 「로그인 | 팬꾹」 · /signup 「회원가입 | 팬꾹」(og:title 모두 같음). /signup/creator 는 로그인한 크리에이터만 보는 화면이라 손님 요청으로는 확인 못 함(로컬 확인).

## 2026-12-01 (2) — 검색 제목·설명 문구 교체

- 순서: DB 변경 없음 → review 39절 사인오프 → main push 6f1d4ec2.
- 배포 뒤 확인(운영 HTML, curl): / → title·og:title 「팬꾹 - 주소 공개 없이 주고받는 팬 선물」, description·og:description 새 설명 · /faq → 「자주 묻는 질문 | 팬꾹」, 설명은 사이트 설명을 물려받아 새 값 · /jaemdeng → 자기 설명 그대로.

## 2026-12-01 — 검색 결과 제목·og:site_name·WebSite JSON-LD

- 순서: DB 변경 없음 → review 38절 사인오프 → main push f0107aca(Vercel 운영 자동 배포).
- 배포 뒤 확인(운영 HTML, curl): / → title·og:title 「팬꾹 - 주소 노출 없이 전하는 팬 선물 배송 대행」·og:site_name 팬꾹·JSON-LD WebSite(name 팬꾹, url https://fankkuk.com) · /faq 「자주 묻는 질문 | 팬꾹」 · /terms 「이용약관 | 팬꾹」 · 없는 주소 「페이지를 찾을 수 없습니다 | 팬꾹」 · /jaemdeng 「잼댕님에게 선물 보내기 · 팬꾹」 그대로(색인 막는 robots 태그 없음).
- 남은 것: 제목 없는 공개 페이지 8개(/about·/creators·/notices·/notice·/support·/login·/signup·/signup/creator)가 첫 화면 제목으로 나온다 — 사용자에게 목록 보고.

## 2026-11-30 — 승인 서명 연결 도장 · 드림 결과 코드 · 서명 요청 한도 20 · 가입 문구

- 순서: 사용자 운영 DB manual/0041(연결 도장) 적용 → 읽기 전용 확인(6인자 settle·판정 함수·제약 셋) → main push 050a5e12(Vercel 운영 Ready, fankkuk.com) → 사용자 서명 게이트웨이 재설치(GATEWAY_ATTEST_KEY 확인) → 게이트웨이 고침 둘(서명 요청 2800 → 422 · 결과 조회 2800 = 기다림) 재설치 → 사용자 운영 manual/0042·0043(한도 10·20) 적용, 읽기 전용 확인.
- 배포 뒤 확인: 사용자 운영 크리에이터 가입 시험 완료 — 새 가입 1건이 도장 있는 연결(읽기 전용 조회). 도장 없는 옛 연결 1건(잼댕)은 미연결로 남음 → 재연결 안내 대기.
  - 12-01 사용자 운영 읽기 전용 조회: 잼댕 = fake 방식 · 11-29 16:51 연결 · 도장 없음 · 사이트 판정 미연결 · 설정 연결 요청 0건(다시 연결 시도 없음).
- 사인오프: review.md 36절(연결 도장)·37절(운영 시험 고침). 게이트웨이의 리뷰 뒤 주석 고침(dreamsecurity.cjs 주석 한 줄)은 서버에 다시 올리지 않았다 — 동작 차이 없음.

## 2026-11-18 — 오른쪽 칸 폭 토큰 --col-aside · 밀린 보안 리뷰 사인오프 31절

- main ..3a5f3259 push. 코드 변경은 86c3a409(CSS 288 숫자 세 곳 → 토큰, 화면 값 그대로) 하나, 나머지는 문서. DB 변경 없음(7eed12b4 이후 supabase diff 빈 출력).
- 배포 전: 토큰 검사 시험 2파일 8 통과 · 쓰인 --col-* 가 모두 정의됐는지 대조 · 리뷰 사인오프 31절(security-reviewer 지적 0).
- 배포 후: fankkuk.com/login 이 싣는 CSS(/_next/static/immutable/chunks/000gisshffaql.css)에 col-aside 가 들어간 것 확인 — 새 코드가 올라감.

## 2026-11-14 — 11-13~14 묶음(테마 색 직접 고르기 · 설정 재분류·재디자인 · X 공유 설정·팬당 한도 없앰 · 꾸미기 없앰 등)

- 운영 DB 먼저: 사용자가 `npx supabase db push --remote --yes` 로 20261113000010(테마 색)·20261114000001(팬당 한도 끔) 적용 → `migration list --remote` 195/195 일치. 새 manual SQL 없음.
- 그다음 main ..109fc02c push → 반영. 배포 전 단위 3693 통과 · tsc 0 · copy:lint 0 · 리뷰 사인오프 11~13절. 배포 후 fankkuk.com/creator/customize 응답에 `NEXT_REDIRECT …/creator/profile?tab=channel#preview-image` — 새 코드가 올라간 것 확인. 로그인 뒤 화면은 운영에서 보지 않았다(사용자 확인 대기).

## 2026-10-26 — 운영 테스트 키 막음 삭제 · 문구 2 교체 (basis 는 그대로 — d136 커밋 셋이 push 전이라 다음 배포가 갱신)

- main ..e2635677 push → 시험 사이트 반영. 배포 전 단위 2675 통과 · copy:lint 0 · security-reviewer high·medium 0. 배포 후 fankkuk.com/api/checkout/success(테스트 paymentKey, 로그인 없이) 500 → 303 /gifts/new?payment=failed — 결제 모듈 생성 단계를 통과한다. DB·환경 변경 없음.
- main ..9cd916b0 push(다른 세션 커밋 a9f82bd7·8ccdee35·68505c59 함께) → 반영. /login 「아이디와 비밀번호로 로그인해 주세요.」 · /password/forgot 새 설명 확인. 로그인 뒤 화면은 시험으로만(2694/2696, 실패 2개는 그때 커밋 전이던 d136 파일). DB·환경 변경 없음.

## 2026-10-26 — 10-21~10-26 정돈 묶음 + 헤더 선물 목록 제거·Referrer-Policy

- main 333609ae..cda7c991 push(10-26 00:3x) → Vercel 셋 성공. 그 전에 시험 사이트 DB 에 20261025000001(pricing 예약어)이 들어간 것을 원격 목록으로 확인(사람 적용).
- main cda7c991..5d497dc6 push → Vercel 성공. 헤더가 쓰지 않던 선물 목록 제거(0db63a94), 모든 주소에 Referrer-Policy.
- 배포 전: tsc 0 · copy:lint 0(심은 금지어 잡힘) · 단위 2677 통과 · security-reviewer 지적 0.
- 배포 후: 시험 사이트 공개 화면 16개 200, 응답 헤더 Referrer-Policy: strict-origin-when-cross-origin 확인. CSP 기록 모드 위반은 Zod 떠보기 eval 하나(BACKLOG). 운영 계정 로그인 검사는 하지 않았다 — 05-6 결제 확인 캡처는 사람이.

## 2026-10-20 — 바로가기 보조 문구 간격

- main 06d55d62 push → 시험 사이트 Vercel 성공. DB·환경 변경 없음.
- 보조 문구의 -8px 위 여백을 없애 제목과 건수·설명 사이 간격을 0→8px로 맞췄다. 가로 중앙 정렬은 유지한다.
- 배포 전 실제 세 역할 × 1440·390px에서 각 네 카드 간격 8px·가로 넘침 0 확인. typecheck·필수 검사·UI/보안 리뷰 통과.
- 배포 후 시험 사이트 / 응답 200. 1440·390px에서 각 네 카드 위 여백 0px·제목과 간격 8px·중앙 정렬·가로 넘침0 확인. 운영 계정 로그인 검사는 하지 않았다.

## 2026-10-20 — 홈 바로가기 중앙 정렬

- 앞선 배포에 이어 main 880d16b4 push, 시험 사이트 Vercel 성공 확인. DB·환경 변경 없음.
- 세 역할이 공유하는 바로가기 카드의 그림·제목·설명을 가로 중앙 정렬했다.
- 배포 전 실제 세 역할 × PC 1440·모바일 390px, 각 네 카드 중앙 정렬·가로 넘침 0 확인. typecheck·필수 검사 통과, UI·보안 리뷰 통과.
- 배포 후 시험 사이트 / 응답 200. 1440·390px 각 네 카드 align-items·text-align center, 가로 넘침 0 확인. 운영 계정 로그인 검사는 하지 않았다.
- 직전 배포에서 통과한 개인정보 검사와 전체 DB 검사 결과는 유지하며 CSS 정렬만 바뀌어 다시 실행하지 않았다.

## 2026-10-20 — 세 역할 홈 공통 구성·배너·배송 요금

- 사용자 「그럼 배포해줘」. 운영 DB 변경 없음(직전 원격 main 대비 supabase 변경 0).
- main 5558ad51 push. 시험 사이트 Vercel 배포 성공 확인.
- 배포 전 `npm run build` 성공, 개인정보 검사 `npm run check:pii -- --app http://localhost:3000` 실명·주소·전화번호·이메일 꼴 0건 통과.
- 전체 DB 통합 2051개 중 2039개 통과·12개 실패. 기존 주소 응답 10건은 사용자에게 설명한 상태로 유지. 추가 2건은 시안 경로 이동·시각 시험 기준 일치로 정리하고 관련 두 통합 파일 57개 통과. 실제 DB 함수 변경 없음.
- 실제 시험 사이트 https://webdev-colab-kit-adaptive-xqne.vercel.app/: /·/creators·/login 200, 히어로·요금 제목·설명 표시. 비눗방울·박스·소개 배너 이미지 모두 200. 1440·390px 가로 넘침 없음, 깨진 이미지·런타임 오류 0. 모바일 히어로 544px.
- 로그인 후 팬·크리에이터 홈은 배포 전 로컬 실제 계정과 화면·라우트 시험으로 확인했다. 운영 계정으로 로그인 검사는 하지 않았다.

## 2026-10-16 밤 (시험 사이트)

- 운영 DB(enpghaykwlklnogcscpw): 적용 전 셈 — 찾지 못한 보류 상자 0 · 미확인 입고 0 · 계정 0. `supabase db push` 로 마이그레이션 21개(20261014000001 ~ 20261016000013, 개인정보 구역 접촉 0).
- 사람이 적용: manual 0017(크리에이터 주소 이름표)·0018(가입 닉네임) — 확인 쿼리로 `pii.creator_addresses.label` 있음, `create_account` 에 `p_nickname` 인자 있음. 0016 은 이전에 적용돼 있었다.
- Vercel 환경 변수 `FANKKUK_IP_HASH_SECRET` (사용자).
- 앱: main 7bd1d387 push → Vercel 세 프로젝트 빌드 success. 시험 주소 https://webdev-colab-kit-adaptive-xqne.vercel.app 에서 `/`·`/creators`·`/signup`·`/login` 모두 200, 「시험 사이트」 띠 보임, 크리에이터 찾기는 본인 확인된 크리에이터가 없어 「전체 0명」(새 읽기 함수 오류 없음).

## 2026-10-16 밤 (2) — 로고·마스코트 아이콘

- DB 변경 없음. 앱: main 764bb8d6 push → Vercel 세 프로젝트 빌드 success.
- 시험 주소 / 의 head: rel=icon 두 개(favicon.ico 48·icon.png 512), apple-touch-icon 180, og:image·twitter:image 가 https://webdev-colab-kit-adaptive-xqne.vercel.app 기준 전체 주소(APP_ORIGIN). 이미지 6개 모두 200, /creators 200.

## 2026-10-17 새벽 — 팔로우 카드·크리에이터 계정 설정

- 운영 DB: `supabase db push` 로 20261016000014(creator_looks, 개인정보 구역 접촉 0).
- 앱: main d0dad81e push → Vercel 세 프로젝트 빌드 success. 시험 주소에서 / · /creators · /login 200, 로그인 전 /creator/account·/creator/settings·/me/following 은 로그인으로 307(next 붙음).

## 2026-10-17 오후 — 규칙 바꾸기 넷·요금 내림·로고

- 운영 DB: 적용 전 셈 — 계정 0 · 상자 0 · 반송 대기 0. `supabase db push` 로 마이그레이션 8개(20261017000001~06·08·09).
- 요금표: 대표 계정이 없어 SQL 로 받는 금액만 바꿈(사용자 「추천대로」) — 소형 5,900 · 중형 7,900 · 대형 9,900(택배 원가·검수비 그대로). 변경 기록 표에는 줄이 없다(바꾼 계정이 없어서).
- 사람이 적용: manual 0019~0022 — 확인 쿼리로 pii.fan_addresses·pii.return_addresses 있음, confirm_return_address·return_claim_print(confirmed_at 포함) 있음, 복사본 삭제 트리거 1, close_revgift_share 가 disposed 를 받음.
- 앱: main d19a1e53 push → Vercel 세 프로젝트 빌드 success. 시험 주소에서 / · /creators · /login · /security · /images/logo-mark.png 200, 첫 화면에 logo-mark.png 와 5,900 · 7,900 · 9,900 이 보이고 6,900 은 없다.

## 2026-10-17 저녁 — 환불 규정 반송 택배비 표

- 운영 DB: `supabase db push` 로 20261017000011(공개 요금표에 return_shipping_krw, 개인정보 구역 접촉 0).
- 앱: main b89af2db push → Vercel 세 프로젝트 빌드 success. 시험 주소 /refund 200, 표에 4,000원 · 5,000원 · 6,500원, / 200.

## 2026-10-17 밤 — 디자인 토큰·크리에이터 카드 C안·토큰 감사 4절

- DB 변경 없음(b89af2db 뒤 supabase 폴더 변경 0).
- 앱: main f1e2ab5d push(커밋 23개 — 고객센터 연락처, 디자인 토큰 적용, 크리에이터 카드 v24 → C안, 토큰 감사 4절 나머지) → Vercel 세 프로젝트 빌드 success. 시험 주소에서 / · /creators · /login · /refund 200, 로그인 전 /me·/creator/settings 는 로그인으로 307.

## 2026-10-18 — 약관 세 글 v26 화면 · 함수 지역 서울

- DB 변경 없음.
- 앱: main 1660efde push → Vercel 빌드 success. 응답 머리 `x-vercel-id` 가 `icn1::iad1` → `icn1::icn1`(서버 함수가 서울에서 돈다). 첫 응답 시간(로그인 없이, 각 3회) — / 1.06 → 0.44초 · /creators 1.07 → 0.20~0.44초 · /terms 0.98 → 0.20~0.27초 · /privacy 0.17초 · /login 0.36 → 0.14~0.19초.
- /terms 에 「먼저 세 가지만 알아 두세요」·왼쪽 목차·요금 5,900 · 7,900 · 9,900원, /refund 200.

## 2026-10-18 새벽 — 약관 4조 칩·환불 꼬리표 · 페이지 이동 로딩 화면 · 폴더 (site) 정리

- DB 변경 없음. 앱: main eb7ca1ba push → Vercel 세 프로젝트 빌드 success.
- 시험 주소(curl, 로그인 전): / · /creators · /login · /terms · /faq · /password/reset · /guide/fan 200, 모두 icn1::icn1 · /admin/creators 404 · /me/following·/creator/actions·/gifts 는 200 + 본문의 로그인 이동(NEXT_REDIRECT /login, meta refresh) — 로딩 화면이 생겨 응답을 먼저 보내는 방식, 브라우저에서 /me/following → /login 확인 · /creator/account 는 /login?next=/creator/account.
- Playwright 링크 이동(로그인 전, 상단 바 링크): 뼈대 3~5ms, 내용 306~313ms(/terms 490ms) — 서버 응답은 125~195ms(/terms 472ms). 뼈대를 띄우면 React 가 내용으로 바꾸기까지 최소 약 300ms 를 채운다.

## 2026-10-18 새벽 (2) — 링크에 마우스 올리면 미리 받기

- DB 변경 없음. 앱: main 10729256 push → Vercel 세 프로젝트 빌드 success.
- Playwright(시험 주소, 로그인 전, 상단 바 링크): 마우스 안 올림 → 뼈대 뜸 · 내용 317ms. 올리고 250ms(한 번은 150ms) 뒤 누름 → 12번 중 11번 뼈대 없이 내용 3~22ms, 1번(/faq 첫 회)은 뼈대 · 307ms(미리 받기가 그 안에 안 끝난 것으로 보임). 일부는 30초 안에 같은 페이지를 다시 연 경우라 미리 받은 화면을 다시 썼다.

## 2026-10-18 오후 — 홈 칸 맞춤 v27 · 로그인 전 880 폭 · 광고 배너

- 운영 DB: 적용 전 `migration list` 로 빠진 것이 20261018000001·000002 둘뿐임을 확인. `supabase db push` 로 두 개 적용(개인정보 구역 접촉 0, 삭제 구문은 배너 지우기 함수 안뿐). 적용 뒤 `public.banners` 0줄 · RLS 켜짐 · 저장소 `banner-images` 공개.
- 앱: main 17c37a7d push(커밋 10개) → Vercel 세 프로젝트 빌드 success.
- 시험 주소(로그인 전): / · /creators · /login · /terms · /refund · /faq · /signup 200, 「Application error」 없음. Playwright 1440 폭에서 첫 화면 칸 여섯 개 모두 880px, 가로 스크롤 없음, 콘솔 오류 0. 390 폭 가로 스크롤 없음. /admin/banners 는 404. 배너가 0개라 배너 자리는 비어 있다(운영자 계정이 아직 없음).

## 2026-10-18 저녁 — 크리에이터 카드 v28 · 테마 색

- 운영 DB: 적용 전 `migration list` 로 빠진 것이 20261018000003 하나뿐임을 확인. 적용 전 셈 — 크리에이터 1 · 테마 색 저장 0 · 비워질 값(8색 밖) 0. `supabase db push` 로 적용(개인정보 구역 접촉 0). 적용 뒤 제약 `creators_personal_color_palette` 있음.
- 앱: main 57ce3c86 push(커밋 17개) → Vercel 세 프로젝트 빌드 success.
- 시험 주소(로그인 전, 1440): / · /creators · /login · /faq · /terms 200, 「Application error」 없음, 가로 스크롤 없음, 콘솔 오류 0. /creators 390 폭 가로 스크롤 없음, 카드 1장(「팬꾹 데모」·유튜브 칩·팔로우).

## 2026-11-19 — 승인 재알림 크리에이터마다 24시간에 한 통

- 운영 DB: 사용자가 `npx supabase db push --remote --yes` 로 20261119000001 적용(개인정보 구역 접촉 0). 적용 뒤 `migration list --remote` 198/198 일치.
- 앱: 코드 변경 없음(e58a6f9e 는 DB 함수·시험·문서만).

- 2026-11-27 Vercel 배포 대상 정리(사용자 「fankkuk 은 팬꾹 버셀에만」): 같은 레포에 연결된 세 프로젝트 중 fankkuk.com = `webdev-colab-kit-adaptive-xqne`(루트 projects/fankkuk, 그대로). `-jso4`(같은 projects/fankkuk 중복, 주소 없음)는 빌드 건너뛰기 `exit 0`. `webdev-colab-kit-adaptive`(simoori.com, projects/signal)는 projects/signal 이 바뀐 push 에서만 빌드(직전 배포 커밋과 비교). 휴대폰 키 두 개는 11-06 에 -jso4 에만 들어가 있었다 — fankkuk.com 가입 휴대폰 단계 500 의 원인.
- 2026-11-27 배포: 원격 DB 에 마이그레이션 20261127000001·000002(본인 탈퇴·일회용 허가·지울 사진 줄·매일 예약) 먼저 적용(db push --linked, 미리 보기로 둘뿐임 확인) → main 2ba43773..b4082d16 push(커밋 58개 — 11-19 뒤 쌓인 디자인 정돈·움직임·아이콘·아일랜드·크리에이터 홈·접기 목록·본인 탈퇴). Vercel: -xqne READY, -jso4·signal 은 설정대로 CANCELED. 배포 후 fankkuk.com / · /creators · /login · /signup · /faq · /support · /notices 200, /api/me/withdraw 로그인 없이 401, /api/cron/photo-deletions 비밀 없이 401, /faq 접기 목록에 name 붙음. 같은 날 환경 변수: PHONE 키 셋(사용자)·ADDRESS_SEALING_PUBLIC_KEY(레포 공개키) 를 -xqne 에 넣음. 로그인 뒤 화면은 운영에서 보지 않았다.
- 2026-11-27 오후: -xqne 에 SIGN_GATEWAY_URL(https://sign.fankkuk.com, 운영·미리보기) 넣음 — SIGN_GATEWAY_TOKEN 은 없어서 운영 전환 때 같이(deploy-runbook). 중복 프로젝트 -jso4 삭제(사용자 지시, vercel project rm). 남은 Vercel 프로젝트: -xqne(fankkuk.com) · webdev-colab-kit-adaptive(simoori.com, signal).
- 2026-11-27 오후 배포: main b4082d16..caf9a6b5 push(리뷰 지적 고침·휴대폰 메뉴 버튼, DB 변경 없음) → -xqne Ready. fankkuk.com 390 메뉴: 로그인 btn--text · 회원가입 btn--line. / · /creators · /login · /signup · /faq 200. 로그인 뒤 화면은 운영에서 보지 않았다.
- 2026-11-27 저녁 배포: f26a9954 push(휴대폰 상단 바 「로그인」·메뉴는 회원가입 하나) → fankkuk.com 390: 상단 바 로그인 41x44 보임 · 메뉴 안 로그인 없음 · 회원가입 1개.
- 2026-11-27 저녁 배포 2: ffaa9f1f(휴대폰 로그인 하늘 채움 버튼 — 상단 바·펼친 메뉴, 7069227c 테두리판을 바로 대체) → fankkuk.com 390: 상단 바 로그인 바탕 rgb(137,207,240) · 메뉴 로그인 .btn(채움) · 회원가입 테두리.
- 2026-12-04 배포: 운영 DB 에 사용자가 `db push --linked` 로 20261203000020(확인 전 크리에이터 공개·제재 취소 판정) 적용 → `migration list --linked` 로컬·운영 일치 확인 → main 9f67c34a..3f5659d8 push(a9f7f7e4 운영자 확인 대기 건수 · 3df038a4 가입 문구 · 54765931 확인 전 공개 · 3f5659d8 PROGRESS). 배포 뒤 fankkuk.com/creators 200·새 머리말 「이름 옆 체크는…」·체크 1개, / 200. 로그인 뒤 화면·확인 전 크리에이터 상세는 운영에서 보지 않았다.
- 2026-12-05 오후 배포(선물함 결제 기한 7일 하나, 카드 fankkuk-20261205-1-d1 「A로하자」): 운영 DB 에 사용자가 20261205000020 적용 → 함수 본문 pay_due_hours 168·결제 기한 지남 0건 확인 → main 694db8e3..cff53be3 push(FANKKUK_TERMS_MERGE=1, 설명 문구 3dc73970·b940f2c2 포함) → -xqne Ready. fankkuk.com/terms 제12조 「168시간(7일) 이내에 결제하여야 하며…」·/guide/creator 「7일 안에 결제」(「3일 안에 결제」 0건) 확인. 약관 공지 n-4257e050146a 에 「개정 조항」 제12조와 [4] 결제 기한 문단 더함(문단 25 → 29, 05:44 UTC). 리뷰: security-reviewer(중간 1·낮음 1)·code-reviewer(높음 1·낮음 3) 모두 cff53be3 에서 고침.
- 2026-12-05 저녁 배포(팬에게 보내기 설명 A 시안, 사용자 「좋아 A로 승인」·「push 해」): main 05d7a2bf..3a113160 push(fac6324a·52b00d5e, 다른 세션 글자 버튼 b0e9f234 포함, DB 변경 없음) → -xqne Ready. fankkuk.com/images/fan-send/step-1~6.webp 모두 200. 설명 구역 화면은 로그인 화면이라 운영에서는 열어 보지 않음(운영 시험 로그인 금지) — 로컬 1440·390 에서 단계 6개·그림 깨짐 0·가로 넘침 0·확대 창 열고 닫기 확인. 리뷰: ui-reviewer(중간 2·낮음 3 → 4건 52b00d5e 에서 고침, 1건 해당 없음).
- 2026-12-10 배포(알림 채널 정리, 카드 fankkuk-20261209-1-d3 「승인」 · push 시점은 사용자 「1번」 — 알림 정리 운영 DB 적용 뒤 한 번에): 사용자가 운영 DB 에 `db push --linked` 로 20261210000100(알림 정리 1차)·000200(초기 크리에이터 혜택, 다른 세션)·000400(출고 발송 묶음)·000500(전체 상자 수 나갈 상자만)·000600(채널 인증 안내 지금 상태) 적용 → `migration list --linked` 로컬·운영 일치 확인. manual 0045(템플릿 없는 꼭 감 알림은 메일 꺼도 메일)·0046(승인함 알림) 사용자가 SQL 편집기로 적용(운영에서 함수 본문은 따로 확인 안 함). 사인오프 84·85절 basis c989d12a4542 로 맞춰 push 전 검사 통과 → main dd7c66c2..55d104cf push(커밋 46개 — 알림 정리·로그인 뒤 화면·초기 크리에이터 혜택 줄). -xqne success. fankkuk.com / · /creators · /support · /login · /notices 200. 로그인 뒤 화면과 알림 실제 발송은 운영에서 보지 않았다.
- 2026-12-10 오후 배포(출고 알림톡 — 팬은 사용자가 등록한 「배송 시작」 템플릿 KA01TP2612090508082582lc2ta1yfpO, 크리에이터가 보낸 선물은 별도 칸 revgift_template_code · 사용자 「출고 알림이니까 상관없다고 본다」): 사용자가 운영 DB 에 `db push --linked` 로 20261210000700 적용 → `migration list --linked` 로 000700 확인 → 사용자가 SQL 편집기로 shipped 템플릿 등록(운영 표 내용은 따로 안 읽음) → 사인오프 86절 basis 160478638cb4 → main 55d104cf..e2909d8d push(src 변경은 15e582ea 하나). -xqne success. fankkuk.com / · /creators · /login 200. 실제 출고 알림톡 발송은 운영에서 아직 보지 않았다.
- 2026-12-10 저녁 배포(택배사 연결 전 출고 순간부터 배송 중 — 사용자 「택배사 연결이 안돼 있을 땐 출고하면 배송중까지 자동으로」·「푸쉬하고」): DB 변경 없음. 사인오프 87절 basis 5f1c23bd45c4 → main 0c5149cc..3db2ab04 push(src 4908cee2·f4ff990b). -xqne success. fankkuk.com / · /creators · /login 200. 팬 화면 단계는 운영에서 보지 않았다.
- 2026-12-10 오후 운영 DB 손 고침(사용자 실행): 우체국 직접 발송 주문 FC-APYNQ 의 출고 알림이 안 감 — 주소 열기 01:58 이 출고 알림 묶음 마이그레이션(20261210000400, 10:31 무렵 적용)보다 앞이라 묶음·알림 줄이 없었다(운영 묶음 전체 0). 닫힌 묶음 1개 + shipped 줄(카카오·메일)을 넣는 일회성 SQL(두 번 돌려도 한 번, 로컬에서 묶음 없는 상황을 만들어 시험 후 롤백) 사용자 적용. 발송 결과는 사용자가 5분 뒤 확인. 10:31 전에 주소를 열고 아직 출고 안 한 상자가 있으면 같은 문제 — 확인 안 함.
- 2026-12-10 저녁 운영 설정(자동 알림 발송 켜기 — 출고 알림 미발송 조사에서 발견): 운영은 배포 이래 자동 알림 발송이 한 번도 돌지 않았다(발송 완료 0건, 예약 작업은 돌지만 DB 비밀 보관소 값이 없어 발송 창구를 부르지 않음 — BACKLOG 「배포 때 할 일 — 예약 실행 켜기」를 배포 때 놓침). 사용자가 Vercel -xqne Production 에 FANKKUK_SCHEDULE_SECRET(무작위 64자) + Redeploy, SQL 편집기로 vault fankkuk_schedule_secret·fankkuk_app_origin(https://fankkuk.com) 넣음. 중간에 APP_ORIGIN 을 실수로 고쳤다가 https://fankkuk.com 으로 되돌리고 다시 배포. 확인: net._http_response 200(19:35, 그 전 19:30 은 401 — 재배포 전), FC-APYNQ 출고 kakao·email sent, 오늘 줄 sent 5. 같은 키를 쓰는 배송 조회·결제 예약 창구도 이제 불린다. 값 파일은 작업 폴더에서 지움.
- 2026-12-11 저녁 배포(작업대 단계별 목록·대표의 스캔 없이 넘기기, 요청 req-fankkuk-20261210-1 · 사용자 「해줘」): 로컬에 다른 세션 마이그레이션 20261211000100(커밋, push 전)·000200(커밋 전)이 있어 `db push` 대신 사용자가 SQL 편집기로 20261210000800 만 적용 + `migration repair --status applied 20261210000800 --linked`(「했다」). 운영 DB 읽기는 권한에서 막혀 적용 결과를 따로 확인하지 않았다. → `git push origin 07d7a4ac:main`(db1b918e..07d7a4ac — 2f9e46ea PROGRESS·37ddd79d DB·1b295741 화면·07d7a4ac PROGRESS 만. 뒤의 다른 세션 커밋 25개는 올리지 않음), push 전 사인오프 검사 통과(basis 9376a2bc4362). Vercel -xqne success. fankkuk.com / · /creators · /login · /admin/login 200, /admin/work/inbound 로그인 없이 로그인으로 307. 로그인 뒤 작업대 화면은 운영에서 보지 않았다.
- 2026-12-11 밤 배포(알림 범위 정리·수신 설정·설정 화면 C3, 요청 req-fankkuk-20261211-1 · 사용자 「다 했다」→「응해」): 사용자가 SQL 편집기로 마이그레이션 20261211000100 → 000200 → 000400 → 수동 SQL 0047 적용 + migration repair(「다 했다」, 운영 DB 읽기는 하지 않아 결과는 따로 확인하지 않음). 000300(다른 세션, 택배사 연결 전 배송 완료)은 적용하지 않아 1a507970 앞에서 끊음 → 56464770 위에 사인오프 basis 커밋 d25abbeb(basis 73b2cbc1653b)를 만들어 `git push origin HEAD:main`(07d7a4ac..d25abbeb), 로컬 main 은 -s ours 병합 6331d991. 함께 나간 다른 세션 커밋: 메인 세 구역 재디자인(88bd9648~46146b1b)·페이지 바탕색(30d13d42·5524f9aa)·초기 크리에이터 판(af186a2e·b8473817)·채널 인증 사칭 방지 문구(5833af82·38d3a8dc·89d25cc2)·킷 규칙(aa5f5bb6) — 사용자에게 미리 알림. Vercel -xqne success(22:01). fankkuk.com / · /creators · /login · /me · /creator/account · /terms 200, /terms 에 새 알림 문장, POST /api/me/notifications 출처 없이 403. 로그인 뒤 알림 설정 화면은 운영에서 보지 않았다.
- 2026-12-11 밤 배포(택배사 연결 전 출고 순간 배송 중 · 대표의 배송 완료·되돌리기, 카드 fankkuk-20261211-5-d1 · 사용자 「응」→「했다」): 사용자가 SQL 편집기로 마이그레이션 20261211000300 적용 + `migration repair --status applied 20261211000300 --linked` → push 전 사인오프 일치(447bda9b9378) 확인 → main d25abbeb..acbbe143 push(1a507970 배송 · 409c4472 사인오프 92절, 앞 알림 배포에 다른 세션 커밋이 이미 나가 이번 묶음은 이것뿐) → -xqne cscde91qf Ready. fankkuk.com / · /login · /admin/login 응답 확인. 운영 대표 화면(주문 상세 「배송 상태」 구역)은 사용자 확인.
- 2026-12-11 밤 배포 2(초기 크리에이터 카드 배경 사진, 사용자 「응」): DB 변경 없음. 사인오프 93절 basis 3c3f1a218a61 일치 → main acbbe143..825bb2e7 push(8262d9db 카드 · 기록 커밋, 다른 세션 킷 커밋 55e8b666·825bb2e7 포함) → -xqne n5j44n1gr Ready. fankkuk.com 메인 1440·390: 초기 판 카드 3장 중 배경 사진 올린 1장(김제로)이 사진 면·흰 이름, 나머지 파스텔.
- 2026-12-12 새벽 배포(팬꾹 소식 구역 새 모양 · 상단 바 유리 효과(768 이상)·스크롤 그림자·숨었다 돌아오기 — 사용자 「푸쉬」): DB 변경 없음. 로컬 main 에 다른 세션의 push 전 커밋(8ca9574a 메인 응답 시간 · 4f6fcbc9 예시 보기 · e72af6ab 기본 커버)이 섞여 있어, 이 세션 커밋 일곱(389e2286·53f68452·c15fc3db·0f23edd8·fff3ef87·f7b87b80·e5eeff5c)만 원격 위에 얹고 사인오프 95절 basis d6f3ef01ef06 커밋을 더해 `git push origin HEAD:main`(825bb2e7..40594ef5), 로컬 main 은 -s ours 병합 12b30ae8. push 전 사인오프 검사 통과. Vercel -xqne success. fankkuk.com / · /terms · /about · /creators · /login 200, 메인이 불러오는 CSS 에 새 상단 바 규칙이 들어 있음. 운영 화면에서 스크롤해 효과를 눈으로 보지는 않았다. 로그인 뒤 화면의 숨김도 보지 않았다.
- 2026-12-12 배포(알림톡이 솔라피 접수 전에 멈추면 같은 사건을 이메일로, req-fankkuk-20261212-1 · 카드 fankkuk-20261212-2-d1 「승인」 · 사용자 「응 푸쉬해」): 앱만 먼저 올림 — 운영 DB 의 마이그레이션 20261212000100 은 아직(사용자가 적용). 새 앱은 옛 DB 에서 지금과 같이 동작한다(옛 판정은 wait·fallback 을 돌려주지 않음). c928cda2 위에 사인오프 98절 커밋 bfa4814c(basis fed29daf16cc, push 검사 일치)를 만들어 `git push origin bfa4814c:main`(53660e48..bfa4814c) — 다른 세션의 화면 커밋 b6eb492a·f31ce1ee 는 뒤에 있어 올리지 않음, 함께 나간 다른 세션 커밋은 하네스 기록·시안·문서뿐(b3bc2bf5·77022d8a·97c1af65·53b246fa·51870d6c·b9b2e615). 시험만 고친 0072403f 도 뒤라 안 올림. 로컬 main 은 bfa4814c 를 병합(29a3f82b). -xqne success. fankkuk.com / · /login · /creators 200. 실제 알림 발송은 운영에서 보지 않았다. **다음: 운영 DB 에 20261212000100 적용 + migration repair → 그 뒤에 2차 템플릿 ID.**
- 2026-12-12 운영 DB 적용(위 배포의 짝): 사용자가 마이그레이션 20261212000100(kakao_stop_email_fallback)을 운영 DB 에 적용하고 이력표에 올림. `supabase migration list --linked` 로 확인 — 20261212000100 local·remote 모두 있음. 이로써 알림톡이 솔라피 접수 전에 멈추면 같은 사건이 메일로 간다(INV-NP5). 실제 발송은 운영에서 보지 않았다. 20261212000200(사이드바 팔로우 자동완성, 다른 세션)은 운영에 없음 — 이 기록과 무관. **다음: 2차 알림톡 템플릿 ID 는 솔라피 검수 통과 뒤 넣어도 된다(이제 먼저 넣어도 여섯 종류가 메일로 간다).**
- 2026-12-12 배포(상단 바 계정 칸 — 닉네임 첫 글자 대신 프로필 사진, 없으면 기본 얼굴 · 사용자 「운영서버에 적용이 안됐다」): DB 변경 없음. b6eb492a 가 로컬 main 에만 있고 운영 줄에 얹힌 적이 없었다. 운영 줄 6c6ca29c 위 작업 폴더에서 cherry-pick(d2f61907) + 사인오프 104절(e0c37a10, basis 0b32ddb78c7c, push 검사 일치) → `git push origin HEAD:main`(6c6ca29c..e0c37a10). 로컬 main 은 같은 코드가 이미 있어 `-s ours` 로 병합(c257c415) — 다른 세션이 상단 바 파일을 커밋 없이 고치는 중이라 작업 폴더를 건드리지 않음.
- 2026-12-12 정정(위 상단 바 사진 배포): e0c37a10 운영 빌드 **실패** — 빌드가 돌리는 전체 시험 중 tests/action-center-ui.test.tsx 가 상단 바 읽기의 server-only 모듈(detached.ts)을 dom 환경에서 불러오지 못함. 로컬에는 이 시험을 맞춘 4d9212d0 이 따로 있었는데 같이 얹지 않았고, 얹기 전 시험을 상단 바·크리에이터 폴더만 돌려 못 봤다. 4d9212d0 을 운영 줄(4ce79b41 위)에 얹어 전체 시험 497파일 4655 통과 확인 후 push 4ce79b41..ba96c33b(시험만 바뀌어 사인오프 basis 그대로). 로컬은 `-s ours` 병합. 교훈: 고른 커밋만 운영 줄에 얹을 때는 그 커밋을 언급한 뒤 커밋(시험 고침)을 `git log --grep=<해시>` 로 찾고, 전체 시험을 돌린다.
