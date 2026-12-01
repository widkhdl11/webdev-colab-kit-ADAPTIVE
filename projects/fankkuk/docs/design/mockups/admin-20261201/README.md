# 팬꾹 운영자 화면 시안 — 2026-12-01

## 현재 전달 상태

**PNG 원본 9장이 화면별 폴더에 있습니다.** 아래 로컬 링크로 이미지를 직접 읽을 수 있습니다.
기본 참고안 6장과 비교용 대안·이전안 3장을 분리했습니다. 외부 로그인이나 다운로드는 필요하지 않습니다.

| 화면 | 로컬 이미지 | 구분 |
| --- | --- | --- |
| 대시보드 | [dashboard.png](01-dashboard/dashboard.png) | 기본 참고안 |
| 들어온 상자 | [boxes-v2-selected.png](02-boxes/boxes-v2-selected.png) | 사용자 선택: 2안, 아래쪽 상세 패널 |
| 입고 | [inbound-scanner.png](03-inbound/inbound-scanner.png) | 기본 참고안 |
| 결제·환불 | [payments-refunds.png](04-payments/payments-refunds.png) | 기본 참고안 |
| 1:1 문의 | [support-inbox.png](05-support/support-inbox.png) | 기본 참고안 |
| 회원 관리 | [member-dashboard.png](06-members/member-dashboard.png) | 최신 참고안 |
| 상자 목록 1안 | [boxes-v1-right-panel.png](alternatives/boxes/boxes-v1-right-panel.png) | 비교용: 오른쪽 상세 패널 |
| 상자 목록 3안 | [boxes-v3-three-columns.png](alternatives/boxes/boxes-v3-three-columns.png) | 비교용: 3단 구성 |
| 회원 관리 이전안 | [member-dashboard-v1.png](alternatives/members/member-dashboard-v1.png) | 비교용 |

## 선택된 방향

- 들어온 상자 목록: 사용자가 **2안(넓은 표 + 아래쪽 상세 패널)**을 선택했습니다.
- 회원 관리: 최신 시안을 우선 참고합니다. 이전안은 비교용입니다.
- 나머지 화면은 제작된 시안이며, 구현 완료나 전체 디자인 승인으로 간주하지 않습니다.
- 화면 구성은 대시보드, 들어온 상자, 입고, 결제·환불, 1:1 문의, 회원 관리의 6개입니다.
- 전체 원본은 대안·이전안 포함 9장입니다.

## 원본 출처

| 화면 | 저장 경로 | 원본 |
| --- | --- | --- |
| 대시보드 | 01-dashboard/dashboard.png | [팬꾹 물류 운영 대시보드.png](https://chatgpt.com/library?file_id=libfile_2323d85d0fe08191b5e9d5a69be8b6a0&account_id=personal) |
| 회원 관리 최신안 | 06-members/member-dashboard.png | [팬꾹 회원 관리 대시보드.png](https://chatgpt.com/library?file_id=libfile_b8f76b49bd3c81918f2138930d196a30&account_id=personal) |
| 회원 관리 이전안 | alternatives/members/member-dashboard-v1.png | [팬꾹 회원 요청 관리 대시보드.png](https://chatgpt.com/library?file_id=libfile_5b59e124d6b0819195077b6a665c5212&account_id=personal) |
| 상자 목록 후보 원본 A | 아래 분류 기준 참조 | [팬꾹 들어온 상자 스캔 관리.png](https://chatgpt.com/library?file_id=libfile_073be0944f30819195d38e80bbf46b62&account_id=personal) |
| 상자 목록 후보 원본 B | 아래 분류 기준 참조 | [팬꾹 들어온 상자 관리.png](https://chatgpt.com/library?file_id=libfile_8f4aaae4121c8191a97ebf5f70fb5131&account_id=personal) |
| 상자 목록 후보 원본 C | 아래 분류 기준 참조 | [팬꾹 들어온 상자 운영 대시보드.png](https://chatgpt.com/library?file_id=libfile_95cefd9de74881918d954362562a37f1&account_id=personal) |
| 입고 | 03-inbound/inbound-scanner.png | [팬꾹 입고 스캐너 운영 화면.png](https://chatgpt.com/library?file_id=libfile_2fc393fda3c8819189b1e1af4d1ec1f8&account_id=personal) |
| 결제·환불 | 04-payments/payments-refunds.png | [팬꾹 결제·환불 관리 화면.png](https://chatgpt.com/library?file_id=libfile_9923398e09648191ababf5e2ef23598b&account_id=personal) |
| 1:1 문의 | 05-support/support-inbox.png | [팬꾹 1:1 문의 운영 화면.png](https://chatgpt.com/library?file_id=libfile_67dc36e7a1cc8191b998b160665dbff2&account_id=personal) |

상자 목록 원본 세 개는 실제 이미지를 열어 배치를 확인했습니다. ‘상자 관리’는 2안, ‘상자 운영 대시보드’는 1안, ‘상자 스캔 관리’는 3안입니다.

- 넓은 표 + 아래쪽 상세: `02-boxes/boxes-v2-selected.png` (사용자 선택).
- 표 + 오른쪽 상세: `alternatives/boxes/boxes-v1-right-panel.png`.
- 목록·이력·다음 작업의 3단 구성: `alternatives/boxes/boxes-v3-three-columns.png`.

## 화면별 의도

1. 대시보드: 급한 업무순 대기열, 오늘 처리 현황, 최근 처리 기록.
2. 들어온 상자: 상태 필터, 주문·닉네임·크기·상태·입고 시각·대기 시간 표. 선택한 상자의 이력과 다음 스캔 안내를 표 아래 표시.
3. 입고: 큰 스캔 입력, 방금 처리한 상자의 결과, 오늘 입고 수와 최근 5건.
4. 결제·환불: 결제 내역·환불 대기·실패 탭, 대표 전용 환불 실행, 추가결제 현황.
5. 1:1 문의: 답변 전 문의를 오래된 순으로 표시. 관련 주문, 본문, 답변 입력, 자주 쓰는 답변.
6. 회원 관리: 해야 할 일과 회원 응답 대기 분리. 회원별 인증 상태와 요청 상태, 추가결제 요청 작성 및 요청 이력.

## 반드시 지킬 제약

- 사람은 아이디·닉네임만 표시합니다. 주소·실명·전화번호·사진 칸을 만들지 않습니다.
- 예외는 크리에이터 목록의 가린 휴대폰 번호와 대표에게만 보이는 보기 버튼입니다.
- 상자 상태는 바코드 스캔으로만 바뀝니다. 목록·상세에 상태 변경 버튼을 추가하지 않습니다.
- 요금 수정·환불 실행은 대표 전용이며 직원에게 버튼 자체를 표시하지 않습니다.
- 추가결제 요청을 직원도 보낼 수 있는지는 아직 정하지 않았습니다.
- 결제 완료와 상자 출고는 별도입니다. 결제 완료만으로 상자를 출고 상태로 바꾸지 않습니다.
- 발송 성공과 회원의 요청 이행 완료는 따로 표시합니다.
- 회원에게 보내는 요청: 추가결제, 인증, 자료 보완, 수령 의사 확인, 배송정보 등록·수정, 반송 확인, 상자 관련 확인.
- 배송정보는 회원이 등록·수정하며 운영 화면에서는 완료 여부만 확인합니다.
- 이미지에 있는 금액·건수·시각은 예시입니다. 실제 요금 정책이나 처리 기한으로 구현하지 않습니다.
- 문의 본문의 ‘—’는 원문 미제공 표시이며 실제 화면의 최종 문구가 아닙니다.
- 입고 원안의 ‘받는 주소 6자리 입력’은 개인정보 표시 금지 및 스캔 전용 요구와 충돌해 제작 시 제외했습니다. 대체한 ‘검수 라벨’ 안내는 실제 업무의 바코드 종류와 대조가 필요합니다.
- 이미지의 정렬·강조·표시 오류가 아래 명시된 규칙보다 우선하지 않습니다.

## 공통 외형

- 시안 1536×1024, PC 운영 화면. 왼쪽 메뉴 약 240px.
- 작업·돈·고객·관리 메뉴 그룹. 회원 관리는 고객 그룹의 추가 제안.
- 배경 #F7F9FB, 흰 카드·표, 테두리 #DCE3EA.
- 본문 #1F2937, 보조 #55606E, 강조 링크 #0369A1, 주요 버튼 #89CFF0.
- 대기·확인 필요는 옅은 호박색, 완료는 옅은 초록색, 실패·기한 넘김은 옅은 빨강색.
- 모서리 6~8px, 그림자 최소, 표 글자 13~14px, 화면 제목 20px.
- 사이트 머리말·바닥글 없음. 새로운 제안에는 작은 회색 ‘제안’ 표시.

## Claude Code 전달 문구

이 README와 실제 PNG 원본을 함께 읽고 관리자 화면 작업에 참고하세요.
들어온 상자는 2안을 기준으로 합니다. 다른 배치안이나 회원 관리 이전안을 섞지 마세요.
새 기능의 권한·요금·인증 조건·요청 기한은 시안만으로 확정하지 말고 기존 코드와 문서를 확인하세요.
이 폴더의 시안 전달은 구현·배포 지시가 아닙니다.

