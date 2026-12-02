# 용어 조사 — 2026-12-03

조사만 했다. 화면·용어집은 고치지 않았다. 사용자가 개념마다 이름을 정하면 용어집(`glossary.md`)부터 고친다.

- 범위: `src/**/*.ts(x)`(시험 파일 제외), 약관·처리방침·안내·FAQ 본문(`src/widgets/legal/model/*-doc.ts`), 알림 문구(`src/features/notification-dispatch`, `docs/copy/alimtalk-templates*.md`).
- 주석과 개발자용 오류 메시지(`throw new Error`, `console.*`)는 세지 않았다. 변수명·DB 칸 이름은 대상이 아니다.
- 「건」은 줄 수다. 「누가 보나」: 공용 = 팬·크리에이터 모두, 크리에이터 = 크리에이터 화면만, 운영자 = `admin`·`office` 화면.

## 먼저 정해야 할 것

1. **「내 팬꾹」이 이미 다른 것을 가리킨다.** 용어집 161행은 「내 팬꾹」을 크리에이터 설정 화면 이름으로 정했고, 159행은 크리에이터 페이지를 「내 팬꾹」으로 부르지 말라고 적었다. 사이드바에서도 「내 팬꾹」은 「내 페이지 · 프로필 수정 · 계정 설정」을 담은 메뉴 묶음 이름이다. 공개 페이지를 「내 팬꾹」으로 바꾸면 이 묶음 이름부터 바꿔야 한다.
2. **「채널」이 팬꾹 안의 것과 밖의 것을 둘 다 가리킨다.** 가입 마지막 단계 「채널 만들기」는 바깥 방송 채널이 아니라 팬꾹 안에 크리에이터 페이지를 만드는 일이다.
3. **「지금 할 일」이 사무실 화면에서 다른 뜻으로도 쓰인다.**

## 1. 한 말이 여러 뜻으로 쓰이는 것

| 말 | 가리키는 것 | 건수 | 위치 | 누가 보나 | 약관·처리방침 |
|---|---|---|---|---|---|
| 채널 | ① 밖의 방송 채널(유튜브·치지직 등) — 용어집 157행의 뜻 | 약 116 | `features/creator-verify/ui/verification-panel.tsx`, `widgets/admin-creators/ui/creators-panel.tsx`(표 머리 5곳), 「채널 소유자 확인」 전반 | 공용·크리에이터·운영자 | 있음 — 약관 9건(제6조 「크리에이터 채널 소유자 확인」 등), 처리방침 3건 |
| 채널 | ② 팬꾹 안의 크리에이터 등록(=크리에이터 페이지) — 「채널 만들기」「채널 없음」「채널이 필요합니다」 | 20 | `widgets/signup/ui/channel-create-form.tsx:104·207·223`, `widgets/home/ui/creator-home-page.tsx:84`, `widgets/creator-action-center/ui/creator-action-center-page.tsx:124·125`, `widgets/creator-account/ui/creator-account-page.tsx:168·171`, `widgets/revgift-box/ui/box-list-page.tsx:167`, 운영자 「채널 없음」 `entities/creator/model/admin-creator.ts:8` | 크리에이터(운영자 2) | 없음 |
| 채널 | ③ 프로필 수정의 「채널」 탭 — 배경 사진·태그·찾기 노출(①과 무관)과 채널 주소·소유자 확인(①)이 한 탭에 섞여 있다 | 7 | `widgets/creator-profile-edit/ui/creator-profile-edit-page.tsx:67`, 안내서 `widgets/legal/model/guide-creator-doc.ts:57·85·86·106`, `widgets/signup/ui/channel-create-form.tsx:148` | 크리에이터 | 없음(안내서) |
| 채널 | ④ 팬꾹 카카오톡 채널 | 0 | 화면에는 없다. 코드 설명에만 있다(`shared/api/solapi/solapi.ts:18`) | — | — |
| 내 채널 | 밖의 방송 채널(①) | 6 | `verification-panel.tsx:293·396`, `widgets/about/ui/about-page.tsx:305`, `widgets/creator-customize/ui/customize-sections.tsx:130`, `guide-creator-doc.ts:60·113` | 크리에이터 | 없음 |
| 내 팬꾹 | ① 사이드바 메뉴 묶음(프로필 수정·계정 설정) | 1 | `widgets/site-header/model/app-menu.ts:127` | 크리에이터 | 없음 |
| 내 팬꾹 | ② `/me` 화면 — 「내 팬꾹으로 가기」 | 1 | `features/email-confirm/ui/confirm-email-panel.tsx:60` | 공용 | 없음 |
| 내 팬꾹 | ③ 계정 설정 — 이메일 변경 확인 메일 「내 팬꾹에서 이 주소로…」 | 1 | `features/account-edit/lib/verification-mail.ts:17` | 공용 | 없음 |
| 내 팬꾹 | ④ 안내서의 사이드바 묶음 지칭 | 3 | `guide-creator-doc.ts:85·86·106` | 크리에이터 | 없음(안내서) |
| 내 팬꾹 링크 | 크리에이터 페이지의 주소 | 2 | `guide-creator-doc.ts:59·67` | 크리에이터 | 없음 |
| 지금 할 일 | ① 회원의 처리할 항목 목록(용어집 61행) | 17 | `widgets/site-header/model/app-menu.ts`, `widgets/home/ui/creator-home-page.tsx`, `widgets/action-center/ui/action-center-page.tsx:94`, 선물 상세 `entities/action-item/ui/todo-box.tsx:16` | 공용 | 없음(안내·요금 안내 5건) |
| 지금 할 일 | ② 사무실 입고 화면에서 상자 하나의 다음 단계 | 1 | `features/office-inbound/ui/inbound-workbench.tsx:427` | 운영자 | 없음 |
| 분쟁 | ① 불만 처리 절차 ② 운영자 화면 「같은 6자리 분쟁」 | 22 | `app/(site)/dispute/page.tsx:12`, `entities/parcel/model/office-labels.ts:67` | 공용·운영자 | 있음 7건 |

## 2. 한 가지를 여러 이름으로 부르는 것

### 크리에이터 공개 페이지(팬이 선물을 보내러 오는 페이지)

| 이름 | 건수 | 위치 | 누가 보나 | 약관·처리방침 |
|---|---|---|---|---|
| 크리에이터 페이지 (용어집 대표 표기) | 18 | 팬 화면 전반, 처리방침 `privacy-doc.ts:76` | 공용 | 있음 |
| 내 페이지 (크리에이터 자신에게) | 4 | 카드 꼬리표 `entities/creator/ui/creator-card-head.tsx:127`, 페이지 꼬리표 `widgets/creator-profile/ui/creator-profile-page.tsx:140`, `widgets/creator-settings/ui/link-section.tsx:120`, 사이드바 `app-menu.ts:143` | 크리에이터 | 없음 |
| 채널 (「채널 만들기」 등) | 20 | 위 1번 표 「채널 ②」 | 크리에이터 | 없음 |
| 선물 링크 페이지 | 1 | `creator-profile-page.tsx:359`(화면 읽기 프로그램용 이름) | 공용 | 없음 |

같은 페이지의 **주소**도 이름이 셋이다: 팬꾹 링크 23 · 선물 링크 7(`link-section.tsx:72·105`, `customize-sections.tsx:76·130`, `notice-sizes.tsx:38`) · 내 팬꾹 링크 2. 용어집 대표는 「팬꾹 링크」이고 「선물 링크」는 금지어다.

### 「할 일」 계열

| 이름 | 건수 | 가리키는 것 | 위치 | 누가 보나 |
|---|---|---|---|---|
| 지금 할 일 | 17 | 회원의 처리할 항목 목록 | 위 1번 표 | 공용 |
| 처리할 일 | 2 | **같은 것** — 목록이 비었을 때의 문구 | `creator-home-page.tsx:123` 「지금은 처리할 일이 없어요」, `creator-action-center-page.tsx:321` 「현재 처리할 일이 없습니다」 | 크리에이터 |
| 오늘 할 일 | 1 | **다른 것** — 운영자 첫 화면 제목 | `widgets/admin-dashboard/ui/dashboard-panel.tsx:34` | 운영자 |
| 처리할 일 (운영자) | 1 | 운영자 첫 화면의 건수 묶음(화면 읽기 프로그램용 제목). 용어집 61행의 운영자 표기와 같다 | `dashboard-panel.tsx:40` | 운영자 |
| 해야 할 일 | 0 | — | — | — |

## 3. 용어집과 화면 표기가 다른 것

| 대표 표기 | 화면에 쓰인 다른 표기 | 건수(운영자 / 약관·방침 / 알림 문서 / 팬·크리에이터) | 대표 위치 | 누가 보나 | 약관·방침 |
|---|---|---|---|---|---|
| 팬에게 보내기 | 역조공 | 32 (19 / 0 / 4 / 9) | `widgets/revgift-sent/ui/revgift-sent-page.tsx:246·272`, `widgets/revgift-send/ui/revgift-send-page.tsx:30`(결제창 주문명) | 크리에이터 6, 나머지 운영자 | 없음 |
| 팬꾹 링크 | 선물 링크 | 7 (0 / 0 / 0 / 7) | 위 2번 | 크리에이터 | 없음 |
| 선물 | 주문(「주문번호」 제외) | 44 (27 / 7 / 1 / 9) | `features/account-withdraw-self/model/withdraw-self.ts:20`, `widgets/home/ui/front-slots.tsx:374`(예시 번호도 FC- 가 아님) | 운영자 다수, 공용 일부 | 있음 — 약관 제13조 「주문을 확인할 수 없는 상자」 |
| 보낼 수 없는 물품 | 금지 물품 | 6 (2 / 1 / 0 / 3) | `features/gift-register/ui/register-form.tsx:1038`, `widgets/gift-status/ui/gift-status-page.tsx:303` | 팬 | 있음 1 |
| 받는 사람 | 받는 분 | 6 (0 / 1 / 0 / 5) | `features/revgift-box-apply/ui/box-apply-panel.tsx:83·216` | 팬 | 있음 1 |
| 배송지 | 받을 주소 17 · 돌려받을 주소 4 | 받을 주소 17 (1 / 5 / 0 / 11) | `box-apply-panel.tsx:83`, 알림 `notification-body.ts:350·366` | 팬 | 있음 |
| 사무실에 도착 · 도착 완료 | 입고 | 121 (52 / 12 / 0 / 57 — 57건 중 환불 안내 25) | `gift-status-page.tsx:220` 「입고됨」, 알림 제목 「선물 입고 완료」 `notification-body.ts:112·200` | 공용 | 약관 표기 「입고」라 약관 안은 맞음 |
| 상자 크기 | 구간 | 58 (19 / 11 / 0 / 28) | `register-form.tsx:908·914`, `guide-fan-doc.ts:95` | 팬 | 약관 표기 「구간」이라 맞음 |
| 검수 기준에 맞지 않는 상자 | 검수 불합격 | 18 (2 / 7 / 0 / 9) | `entities/order/ui/fan-stage-copy.ts:72`, `faq-doc.ts:91` | 팬 | 약관 표기와 같음 |
| 카카오톡 알림 | 알림톡 | 화면 2 · 처리방침 2 · 알림 문서 8 | `entities/session/model/session-end-notice.ts:21`, `creator-account-page.tsx:262` | 공용 | 처리방침 2 |
| 이메일 | 메일(단독) | 18 (0 / 2 / 0 / 16) | `widgets/my-info/ui/my-info-page.tsx:82·162` | 공용 | 있음 2 |
| 선물 종류 | 물품 18 · 품목 4 | 물품 18 (1 / 2 / 0 / 15) | `shared/config/item-category.ts:13` 「대형 물품」, `guide-creator-doc.ts:205·270` 「품목」 | 크리에이터 | 거의 없음 |
| 발송 완료 | 배송 완료 | 7 (0 / 0 / 4 / 3) | `entities/revgift-box/model/box-status.ts:43`, `guide-fan-doc.ts:144` | 공용 | 없음 |
| 원래 송장·출고 송장 | 운송장 | 17 (운영자만) | `features/office-outbound/ui/outbound-workbench.tsx:351` | 운영자 | 없음 |
| 카카오톡 인증 알림 연결 | 승인 서명 연결 | 19 (3 / 9 / 0 / 7) | `features/approval-request/model/approval-sign.ts:43` | 크리에이터 | 약관 이름이라 약관 안은 허용 |

**이미 정리돼 0건인 금지어:** 관리자·어드민·스태프·몫·패키지·발신자·데드라인·티어·오버사이즈·수수료·대행료·카톡·마이페이지·퍼스널 컬러·응답 대기·압수·격리·복호화·접근 기록.

### 용어집에 없는데 자주 나오는 말

| 말 | 건수 | 가리키는 것 | 대표 위치 |
|---|---|---|---|
| 신청(선물함 신청·신청 마감 등) | 40 | 팬이 크리에이터의 선물함에 받겠다고 하는 것 | `app/(site)/gift-boxes/[boxId]/page.tsx:13` |
| 실측 | 43 | 사무실에서 잰 상자 크기·무게 | `box-status.ts:14` 「도착 · 실측 중」 |
| 착불 반송 | 35 | 보낸 사람이 택배비를 내는 반송 | `box-status.ts:19`, `faq-doc.ts:109` |
| 고객센터 | 30 | 문의·안내를 모은 화면 | `app/(site)/support/page.tsx:12` |
| 선물 상세 | 30 | 선물 한 건의 상태 화면 | `notification-body.ts:103` |
| 크리에이터 찾기 | 25 | 크리에이터 목록 화면·메뉴 | `app/(site)/creators/page.tsx:24` |
| 프로필 수정 19 · 프로필 사진/배경 사진 34 | — | 크리에이터 페이지를 꾸미는 화면과 그 사진 | `creator-profile-edit-page.tsx:188` |

「선물함 번호 6자리」(2건)와 용어집의 「팬꾹 주소 6자리」가 같은 것인지 확인이 필요하다.

## 4. 추천 이름

| 개념 | 추천 | 이유 |
|---|---|---|
| 크리에이터 공개 페이지(크리에이터 자신에게) | **내 팬꾹** | 아래 비교. 남에게는 지금처럼 「크리에이터 페이지」·「OO님 페이지」 |
| 사이드바의 설정 묶음(지금 「내 팬꾹」) | **설정** | 「내 팬꾹」을 공개 페이지에 넘기면 이름이 빈다. 안에 든 것이 프로필 수정·계정 설정이다 |
| 바깥 방송 채널 | **채널**(풀어 쓸 때 **활동 채널**) — 지금 용어집 그대로 | 약관 제6조가 이 뜻으로 쓴다. 바꾸면 약관 개정 공지가 필요하다 |
| 가입 마지막 단계 「채널 만들기」 | **내 팬꾹 만들기** | 만드는 것은 방송 채널이 아니라 팬꾹 페이지다. 20곳, 약관 없음 |
| 프로필 수정의 「채널」 탭 | **꾸미기**와 **채널** 두 탭으로 나누거나, 탭 이름을 **페이지·채널**로 | 지금 한 탭에 다른 뜻 두 가지가 섞여 있다. 나누는 것은 화면 구조 변경이라 따로 정해야 한다 |
| 처리할 항목 목록 | **지금 할 일** — 빈 목록 문구 2곳도 「지금 할 일이 없어요」로 | 이미 17곳이 이 이름이다 |
| 운영자 첫 화면 | **오늘 할 일** 그대로 | 회원 목록과 다른 화면이고 운영자만 본다 |
| 사무실 입고 화면의 「지금 할 일」 | **다음 작업** | 회원 메뉴 이름과 겹친다. 운영자만 보는 1곳 |
| 크리에이터 페이지 주소 | **팬꾹 링크**(자신에게 「내 팬꾹 링크」) — 용어집 그대로 | 「선물 링크」 7곳만 고치면 된다. 공개 페이지가 「내 팬꾹」이 되면 「내 팬꾹 링크」와 이름이 맞물린다 |

### 공개 페이지 이름 후보 비교

| | 내 팬꾹 | 내 채널 |
|---|---|---|
| 「내 페이지」를 바꿀 곳 | 4 | 4 |
| 같은 이름이 이미 다른 뜻으로 쓰이는 곳(옮겨야 함) | 6 — 사이드바 묶음 1, `/me` 가는 버튼 1, 이메일 변경 메일 1, 안내서 3 | 6 — 「내 채널」=방송 채널 6곳 |
| 뜻이 겹쳐 남는 곳 | 없다. 「내 팬꾹 링크」 2곳과 오히려 맞물린다 | 「채널」=방송 채널 약 116곳(약관 9·처리방침 3 포함)이 남는다. 겹침을 없애려면 이 116곳이나 공개 페이지 쪽 이름 중 하나를 바꿔야 한다 |
| 용어집에서 고칠 행 | 159·161행 | 157·159행 |
| 약관·처리방침 개정 | 필요 없다 | 겹침을 없애려면 필요하다 |
| 덤 | 「채널 만들기」 20곳도 「내 팬꾹 만들기」로 바꾸면 「채널」이 방송 채널 한 뜻만 남는다 | 「채널 만들기」 20곳은 그대로 둬도 이름이 맞는다 |
| **합계(최소)** | **10곳 + 용어집 2행** | **10곳 + 용어집 2행**, 다만 「채널」 두 뜻이 116곳에 남는다 |
