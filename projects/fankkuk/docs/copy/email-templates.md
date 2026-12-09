# 이메일 문구 모음

> **이 문서는 코드에서 뽑은 사본이다 — 손으로 고치지 않는다.** 실제로 나가는 문구의 정본은 아래 코드이고, 이 문서는 한눈에 보고 고칠 곳을 고르기 위한 것이다.
> 메일 문구를 고친 뒤 `npm run copy:emails` 로 이 문서를 다시 뽑는다. 문서와 코드가 다르면 시험(`tests/email-templates-doc.test.ts`)이 실패한다.
>
> - 가입 환영 메일: `src/features/signup/lib/signup-mail.ts`
> - 이메일 변경 안내(예전 주소로): `src/features/account-edit/lib/email-changed-mail.ts`
> - 메일 끝 안내(알림 설정·1:1 문의 링크): `src/shared/config/mail-footer.ts`
> - 채널 인증 요청 알림(운영자에게): `src/features/creator-verify/lib/verification-request-mail.ts` (creator-verification INV-V25 — 받는 주소는 사이트 정보의 고객센터 이메일)
> - 1:1 문의 접수 알림(운영자에게): `src/features/inquiry-submit/lib/inquiry-received-mail.ts` (admin-console INV-K20 — 닉네임·관리자 화면 주소만, 문의 내용은 넣지 않는다)
> - 알림 메일 전부: `src/features/notification-dispatch/lib/notification-body.ts` (알림톡과 같은 틀 — notifications INV-N1, 알림톡 문구는 `alimtalk-templates.md`)
>
> 메일은 텍스트판과 HTML판을 함께 보낸다. 회원에게 가는 메일(계정 메일·알림 메일)은 공통 양식(`src/shared/api/mail/layout.ts`, design-rules 52절)이다 — 인사 · 큰 제목 · 설명 · 정보 줄(주문번호·승인 대기 건수) · 버튼 · 작은 안내 · 끝 줄 순서이고, HTML판에서는 버튼과 링크 이름(「계정 설정」「1:1 문의」)이 눌리는 링크가 되고 그 아래 주소 줄이 빠진다. 받은편지함 미리보기 한 줄은 HTML판에만 있다(`node scripts/email-preview.mjs` 로 만드는 미리보기 화면에 나온다). 운영자 메일은 짧은 사실 문장 그대로다(`src/shared/api/mail/compose.ts`). 이 문서는 텍스트판이다. 보내는 사람·답장 주소는 `src/shared/api/mail/config.ts`.
> 예시 값: 받는 사람 닉네임 하루 · 주문번호 FC-7K3M9 · 보낸 팬 별빛 · 보낸(승인한) 크리에이터 모모 · 승인 대기 3건 · 남은 날 2 · 하루 묶음 4건 · 추가 금액 12,000원 · 결제 기한 11월 20일.
> 배송 중(`in_transit`)·수령(`delivered`) 알림은 아직 보내는 경로가 없어 본문이 없다.
> 입고(`arrived`)·검수 끝(`inspected`)·상자 도착(`box_arrived`)·받았다고 확인(`gift_received`) 알림은 2026-12-09 껐다(notifications INV-N3·N14) — 새로 나가지 않아 이 문서에서 뺐다.

## 계정 메일

### 가입 환영 메일 — 팬

- 제목: [팬꾹] 가입 완료 안내

```
안녕하세요, 하루님.

팬꾹에 오신 것을 환영해요

팬꾹에 가입해 주셔서 감사합니다.
선물 소식은 카카오톡과 이메일로 안내해 드립니다.

팬꾹 바로가기
https://fankkuk.com

본인이 가입하지 않았다면 이 메일에 회신해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 가입 환영 메일 — 크리에이터(채널 만들기 전이라 닉네임 없음)

- 제목: [팬꾹] 가입 완료 안내

```
안녕하세요.

팬꾹에 오신 것을 환영해요

팬꾹에 가입해 주셔서 감사합니다.
선물 소식은 카카오톡과 이메일로 안내해 드립니다.

팬꾹 바로가기
https://fankkuk.com

본인이 가입하지 않았다면 이 메일에 회신해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 이메일 변경 안내 — 예전 주소로

- 제목: [팬꾹] 계정 이메일 변경 안내

```
안녕하세요, 하루님.

계정에 등록된 이메일 주소가 변경되었습니다

앞으로 팬꾹에서 보내는 메일은 새 이메일 주소로 발송됩니다.

본인이 변경하지 않았다면 이 메일에 회신해 주세요.

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

## 운영자 메일

### 채널 인증 요청 알림 — 운영자에게

- 제목: [팬꾹 운영] 채널 인증 요청 — 하루

```
채널 인증 요청이 접수되었습니다.

닉네임: 하루

크리에이터 확인 열기
https://fankkuk.com/admin/creators
```

### 1:1 문의 접수 알림 — 운영자에게

- 제목: [팬꾹 운영] 1:1 문의 접수 — 별빛

```
1:1 문의가 접수되었습니다.

닉네임: 별빛

1:1 문의 열기
https://fankkuk.com/admin/inquiries
```

## 알림 메일

「꼭 가는 알림」은 받는 사람이 알림을 꺼도 가는 종류다 — 다만 이메일을 끈 사람에게는 메일로 가지 않는다(notifications INV-N6, 2026-12-03). 그 종류의 알림톡이 아직 없으면 이메일을 끈 사람에게도 메일로 간다(같은 INV, 2026-12-09). 메일 문구는 같다.

### 승인 요청 `approval_request` (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 요청 안내

```
안녕하세요, 하루님.

승인을 기다리는 선물이 있습니다

별빛님이 선물을 보내기 위해 승인을 요청했습니다.
선물 내용을 확인한 뒤 승인하거나 거절해 주세요.
7일 안에 승인하지 않은 요청은 자동으로 반려됩니다.

승인 대기: 총 3건

승인 화면 열기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 요청 `approval_request` — 보낸 팬 여럿 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 요청 안내

```
안녕하세요, 하루님.

승인을 기다리는 선물이 있습니다

별빛님 외 2명이 선물을 보내기 위해 승인을 요청했습니다.
선물 내용을 확인한 뒤 승인하거나 거절해 주세요.
7일 안에 승인하지 않은 요청은 자동으로 반려됩니다.

승인 대기: 총 3건

승인 화면 열기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 재알림 `approval_reminder` — 3일째 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 기한 안내

```
안녕하세요, 하루님.

승인 기한이 다가오고 있습니다

별빛님의 선물 요청이 아직 승인 대기 중입니다.
2일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.
선물 내용을 확인한 뒤 승인하거나 거절해 주세요.

승인 대기: 총 3건

승인 화면 열기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 재알림 `approval_reminder` — 6일째 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 기한 안내

```
안녕하세요, 하루님.

승인 기한이 다가오고 있습니다

별빛님의 선물 요청이 아직 승인 대기 중입니다.
2일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.
선물 내용을 확인한 뒤 승인하거나 거절해 주세요.

승인 대기: 총 3건

승인 화면 열기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 출고 `shipped`

- 제목: [팬꾹] 선물 출고 안내

```
안녕하세요, 하루님.

보내신 선물 3상자 중 2상자가 출고되었습니다

택배사에 인계되면 배송이 시작됩니다.

주문번호: FC-7K3M9

진행 상황 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 출고 `shipped` — 역조공을 보낸 크리에이터

- 제목: [팬꾹] 선물 출고 안내

```
안녕하세요, 하루님.

보내신 선물 3상자 중 2상자가 출고되었습니다

택배사에 인계되면 배송이 시작됩니다.

진행 상황 보기
https://fankkuk.com/creator/revgifts

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 출고 `shipped` — 발송 묶음 전에 생긴 줄(상자 수 없음)

- 제목: [팬꾹] 선물 출고 안내

```
안녕하세요, 하루님.

보내신 선물의 출고 처리가 완료되었습니다

택배사에 인계한 뒤 배송이 시작됩니다.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추적기 보관 `hold` (꼭 가는 알림)

- 제목: [팬꾹] 추적 장치 발견 및 신고 여부 확인

```
안녕하세요, 하루님.

검수 중 추적 장치가 발견되었습니다

신고 여부를 선택해 주세요.
검수 완료 후 7일 이내에 선택하지 않으면 반송됩니다.

주문번호: FC-7K3M9

신고 여부 선택하기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 돌려보낼 상자 `hold_fan` (꼭 가는 알림)

- 제목: [팬꾹] 검수 미통과 상자 반송 안내

```
안녕하세요, 하루님.

검수를 통과하지 못한 상자가 있습니다

상자를 돌려받을 주소를 확인해 주세요.

주문번호: FC-7K3M9

반송 주소 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 도착하지 않은 상자 `box_missing` (꼭 가는 알림)

- 제목: [팬꾹] 미도착 상자 처리 안내

```
안녕하세요, 하루님.

아직 선물이 팬꾹에 도착하지 않았습니다

결제 후 30일이 지나도 도착하지 않은 상자는 접수가 종료됩니다.
해당 상자의 결제 금액은 환불됩니다.
상자가 하나도 도착하지 않았다면 선물이 취소됩니다.
이 경우 결제 금액 전액이 환불됩니다.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 거절 뒤 남은 상자 `gift_pending_box` (꼭 가는 알림)

- 제목: [팬꾹] 미도착 상자의 환불·반송 안내

```
안녕하세요, 하루님.

아직 팬꾹에 도착하지 않은 상자가 있습니다

택배비를 제외한 금액을 먼저 환불해 드립니다.
이미 보내신 상자는 도착하는 대로 반송해 드립니다.
결제 후 30일 안에 도착하지 않으면 택배비도 환불해 드립니다.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 선물이 전해지지 못함 `gift_undelivered` (꼭 가는 알림)

- 제목: [팬꾹] 선물 수령 거절 안내

```
안녕하세요, 하루님.

선물이 전달되지 않았습니다

크리에이터가 선물 수령을 거절했습니다.
결제 금액은 환불해 드립니다.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 선물이 전해지지 못함 `gift_undelivered` — 7일 반려 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 기한 만료 안내

```
안녕하세요, 하루님.

선물이 전달되지 않았습니다

승인 기한이 지나 보내신 선물이 자동으로 반려되었습니다.
결제 금액은 환불해 드립니다.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추가 결제 요청 `difference_due` (꼭 가는 알림)

- 제목: [팬꾹] 상자 크기에 따른 추가 결제 안내

```
안녕하세요, 하루님.

추가 결제를 진행해 주세요

보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.
추가 결제를 완료하면 크리에이터에게 발송합니다.
결제 기한까지 결제하지 않으면 보내신 주소로 반송됩니다.

추가 금액: 12,000원
결제 기한: 11월 20일
주문번호: FC-7K3M9

추가 결제하기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 결제 취소 `payment_canceled` (꼭 가는 알림)

- 제목: [팬꾹] 결제 취소 및 선물 재등록 안내

```
안녕하세요, 하루님.

결제가 취소되었습니다

결제 금액을 확인하지 못해 결제를 전액 취소했습니다.
카드사에 따라 환불까지 며칠이 걸릴 수 있습니다.
선물을 보내려면 다시 등록해 주세요.

주문번호: FC-7K3M9

선물 다시 등록하기
https://fankkuk.com/gifts/new

선물의 자세한 내용은 메일에 포함하지 않습니다.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추가 결제 취소 `difference_canceled` (꼭 가는 알림)

- 제목: [팬꾹] 추가 결제 취소 및 재결제 안내

```
안녕하세요, 하루님.

추가 결제가 취소되었습니다

결제 금액을 확인하지 못해 결제를 전액 취소했습니다.
카드사에 따라 환불까지 며칠이 걸릴 수 있습니다.
추가 결제를 다시 진행해 주세요.

주문번호: FC-7K3M9

추가 결제하기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 답장 `gift_reply`

- 제목: [팬꾹] 선물 답장 안내

```
안녕하세요, 하루님.

모모님이 하루님의 선물에 답장을 보냈습니다

주문번호: FC-7K3M9

답장 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 크리에이터 확인 `creator_check` (꼭 가는 알림)

- 제목: [팬꾹] 상자 수령 여부 선택 안내

```
안녕하세요, 하루님.

받을지 선택해야 하는 상자가 있습니다

상자 내용을 확인한 뒤 수령 여부를 선택해 주세요.
검수 완료 후 7일 이내에 선택하지 않으면 반송됩니다.

주문번호: FC-7K3M9

수령 여부 선택하기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 6자리 없는 상자 `box_no_code` (꼭 가는 알림)

- 제목: [팬꾹] 배송 지연 안내 (주소 내 6자리 코드 누락)

```
안녕하세요, 하루님.

배송이 일시 보류되었습니다

팬꾹으로 발송된 상자 중 받는 사람 주소에 6자리 코드가 입력되지 않은 건이 확인되어 배송이 일시 보류되었습니다.
신속한 처리를 위해 발송 정보를 확인해 주세요.

상자 확인하기
https://fankkuk.com/gifts/FC-7K3M9#todo

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 팬에게 보낸 선물 받기 `revgift_offer` (꼭 가는 알림)

- 제목: [팬꾹] 모모님이 보낸 선물 안내

```
안녕하세요, 하루님.

모모님이 선물을 보냈습니다

선물 받기
https://fankkuk.com/gifts/FC-7K3M9#todo

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 반송 주소 확인 `return_address` (꼭 가는 알림)

- 제목: [팬꾹] 반송 주소 확인 요청

```
안녕하세요, 하루님.

반송할 상자가 있습니다

상자를 돌려받을 주소를 확인해 주세요.
30일 안에 확인하지 않으면 상자가 처분됩니다.

주문번호: FC-7K3M9

반송 주소 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 반송 주소 확인 `return_address_reminder` (꼭 가는 알림)

- 제목: [팬꾹] 반송 주소 확인 기한 안내

```
안녕하세요, 하루님.

상자를 돌려받을 주소가 아직 확인되지 않았습니다

반송 주소를 확인해 주세요.
11월 16일까지 확인하지 않으면 상자가 처분됩니다.

주문번호: FC-7K3M9

반송 주소 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 하루 묶음 `status_digest`

- 제목: [팬꾹] 선물 진행 상황 안내

```
안녕하세요, 하루님.

새로 확인할 선물 소식이 4건 있습니다

로그인 후 선물별 진행 상황을 확인해 주세요.

선물 보기
https://fankkuk.com/gifts

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 하루 묶음 `status_digest` — 받는 사람이 크리에이터

- 제목: [팬꾹] 선물 진행 상황 안내

```
안녕하세요, 하루님.

새로 확인할 선물 소식이 4건 있습니다

로그인 후 선물별 진행 상황을 확인해 주세요.

선물 보기
https://fankkuk.com/creator/actions

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 결제 완료 `payment_done` (꼭 가는 알림)

- 제목: [팬꾹] 결제 완료 안내

```
안녕하세요, 하루님.

선물 보내기 결제가 완료되었습니다

상자 보내는 방법과 진행 상황은 아래 버튼에서 확인해 주세요.

주문번호: FC-7K3M9

상자 보내는 방법 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 크리에이터가 승인함 `gift_approved` (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 안내

```
안녕하세요, 하루님.

모모님이 선물을 승인했습니다

아직 보내지 않은 상자가 있다면 선물 상세에서 받는 주소를 확인해 보내 주세요.

주문번호: FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물의 자세한 내용은 메일에 포함하지 않습니다.
로그인 후 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 1:1 문의 답변 `inquiry_reply` (꼭 가는 알림)

- 제목: [팬꾹] 문의 답변 안내

```
안녕하세요, 하루님.

1:1 문의에 답변이 등록되었습니다

답변은 로그인 후 확인해 주세요.

답변 보기
https://fankkuk.com/support#mine-title

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 1:1 문의 답변 `inquiry_reply` — 받는 사람이 크리에이터 (꼭 가는 알림)

- 제목: [팬꾹] 문의 답변 안내

```
안녕하세요, 하루님.

1:1 문의에 답변이 등록되었습니다

답변은 로그인 후 확인해 주세요.

답변 보기
https://fankkuk.com/support#mine-title

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 채널 인증 안내 `channel_verify`

- 제목: [팬꾹] 채널 인증 안내

```
안녕하세요, 하루님.

본인 채널 인증을 마쳐 주세요

본인 채널 인증을 마쳐야 팬의 선물을 받을 수 있습니다.
채널 소개에 팬꾹 링크를 올린 뒤 아래 버튼에서 인증을 요청해 주세요.

채널 인증하기
https://fankkuk.com/creator/profile?tab=channel#verify

이메일 알림은 계정 설정에서 변경할 수 있습니다.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```
