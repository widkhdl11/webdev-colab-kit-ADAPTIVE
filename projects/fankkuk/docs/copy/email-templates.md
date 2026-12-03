# 이메일 문구 모음

> **이 문서는 코드에서 뽑은 사본이다 — 손으로 고치지 않는다.** 실제로 나가는 문구의 정본은 아래 코드이고, 이 문서는 한눈에 보고 고칠 곳을 고르기 위한 것이다.
> 메일 문구를 고친 뒤 `npm run copy:emails` 로 이 문서를 다시 뽑는다. 문서와 코드가 다르면 시험(`tests/email-templates-doc.test.ts`)이 실패한다.
>
> - 가입 환영 메일: `src/features/signup/lib/signup-mail.ts`
> - 이메일 변경 안내(예전 주소로): `src/features/account-edit/lib/email-changed-mail.ts`
> - 메일 끝 안내(알림 설정·1:1 문의 링크): `src/shared/config/mail-footer.ts`
> - 알림 메일 전부: `src/features/notification-dispatch/lib/notification-body.ts` (알림톡과 같은 틀 — notifications INV-N1, 알림톡 문구는 `alimtalk-templates.md`)
>
> 메일은 텍스트판과 HTML판을 함께 보낸다(`src/shared/api/mail/compose.ts`). 이 문서는 텍스트판이고, HTML판은 같은 내용에서 링크 이름(「선물 보기」「계정 설정」「1:1 문의」 등)이 눌리는 링크가 되고 그 아래 주소 줄이 빠진다. 보내는 사람·답장 주소는 `src/shared/api/mail/config.ts`.
> 예시 값: 받는 사람 닉네임 하루 · 주문번호 FC-7K3M9 · 보낸 팬 별빛 · 보낸 크리에이터 모모 · 승인 대기 3건 · 남은 날 2 · 하루 묶음 4건.
> 배송 중(`in_transit`)·수령(`delivered`) 알림은 아직 보내는 경로가 없어 본문이 없다.

## 계정 메일

### 가입 환영 메일 — 팬

- 제목: [팬꾹] 가입을 환영합니다

```
안녕하세요, 하루님.
팬꾹에 가입해 주셔서 감사합니다.

앞으로 선물 소식은 카카오톡과 이 메일로 함께 알려 드립니다.

팬꾹 바로가기
https://fankkuk.com

본인이 가입하지 않았다면 이 메일에 회신해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 가입 환영 메일 — 크리에이터(채널 만들기 전이라 닉네임 없음)

- 제목: [팬꾹] 가입을 환영합니다

```
안녕하세요.
팬꾹에 가입해 주셔서 감사합니다.

앞으로 선물 소식은 카카오톡과 이 메일로 함께 알려 드립니다.

팬꾹 바로가기
https://fankkuk.com

본인이 가입하지 않았다면 이 메일에 회신해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 이메일 변경 안내 — 예전 주소로

- 제목: [팬꾹] 이메일 주소가 변경되었습니다

```
안녕하세요, 하루님.
팬꾹 계정의 이메일 주소가 변경되었습니다.
앞으로 팬꾹 메일은 새 주소로 보내 드립니다.

본인이 변경하지 않았다면 이 메일에 회신해 주세요.

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

## 알림 메일

「꼭 가는 알림」은 받는 사람이 알림을 꺼도 가는 종류다 — 다만 이메일을 끈 사람에게는 메일로 가지 않는다(notifications INV-N6, 2026-12-03). 메일 문구는 같다.

### 승인 요청 `approval_request` (꼭 가는 알림)

- 제목: [팬꾹] 새 선물 승인 요청

```
안녕하세요, 하루님.

별빛님이 선물을 보내려고 승인을 요청했습니다.
승인 대기: 총 3건
승인 화면에서 선물 내용을 확인하고 승인 또는 거절해 주세요. 7일 안에 승인하지 않은 요청은 자동으로 반려됩니다.

승인 화면 열기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 요청 `approval_request` — 보낸 팬 여럿 (꼭 가는 알림)

- 제목: [팬꾹] 새 선물 승인 요청

```
안녕하세요, 하루님.

별빛님 외 2명이 선물을 보내려고 승인을 요청했습니다.
승인 대기: 총 3건
승인 화면에서 선물 내용을 확인하고 승인 또는 거절해 주세요. 7일 안에 승인하지 않은 요청은 자동으로 반려됩니다.

승인 화면 열기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 재알림 `approval_reminder` — 3일째 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 기한 안내

```
안녕하세요, 하루님.

별빛님이 요청한 선물 승인이 아직 대기 중입니다.
승인 대기: 총 3건
2일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.

승인 화면 열기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 승인 재알림 `approval_reminder` — 6일째 (꼭 가는 알림)

- 제목: [팬꾹] 선물 승인 기한 안내

```
안녕하세요, 하루님.

별빛님이 요청한 선물 승인이 아직 대기 중입니다.
승인 대기: 총 3건
2일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.

승인 화면 열기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 입고 `arrived`

- 제목: [팬꾹] 선물 도착 완료

```
안녕하세요, 하루님.

보내신 선물이 팬꾹에 도착했습니다.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 검수 `inspected`

- 제목: [팬꾹] 선물 검수 완료

```
안녕하세요, 하루님.

보내신 선물의 검수가 완료되었습니다.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 출고 `shipped`

- 제목: [팬꾹] 선물 출고 완료

```
안녕하세요, 하루님.

보내신 선물이 팬꾹에서 출고 처리되었습니다. 택배사 인계 후 배송이 진행됩니다.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추적기 보관 `hold` (꼭 가는 알림)

- 제목: [팬꾹] 추적 장치 발견 안내

```
안녕하세요, 하루님.

검수 중 추적 장치가 발견되었습니다.
신고 여부를 선택해 주세요. 검수 완료 후 7일 이내에 선택하지 않으면 반송 처리됩니다.
주문번호 FC-7K3M9

확인하기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 상자 도착 `box_arrived`

- 제목: [팬꾹] 상자 도착 완료

```
안녕하세요, 하루님.

보내신 상자 하나가 팬꾹에 도착했습니다.
주문번호 FC-7K3M9

상자 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 돌려보낼 상자 `hold_fan` (꼭 가는 알림)

- 제목: [팬꾹] 돌려보낼 상자가 있어요

```
안녕하세요, 하루님.

검수를 통과하지 못한 상자가 있어요.
돌려받을 주소를 확인해 주세요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 도착하지 않은 상자 `box_missing` (꼭 가는 알림)

- 제목: [팬꾹] 아직 선물이 팬꾹에 도착하지 않았어요

```
안녕하세요, 하루님.

아직 선물이 팬꾹에 도착하지 않았어요.
결제하고 30일이 지나도 도착하지 않으면 그 상자는 닫히고 그 상자 금액을 돌려드려요.
상자가 하나도 도착하지 않았다면 선물이 취소되고 결제 금액을 모두 돌려드려요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 거절 뒤 남은 상자 `gift_pending_box` (꼭 가는 알림)

- 제목: [팬꾹] 아직 도착하지 않은 상자가 있어요

```
안녕하세요, 하루님.

아직 도착하지 않은 상자가 있어요.
택배비를 뺀 금액을 먼저 돌려드려요.
이미 보내셨다면 도착하는 대로 돌려보내 드려요. 결제하고 30일 안에 도착하지 않으면 택배비도 돌려드려요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 선물이 전해지지 못함 `gift_undelivered` (꼭 가는 알림)

- 제목: [팬꾹] 크리에이터가 선물 수령을 거절했습니다

```
안녕하세요, 하루님.

크리에이터가 선물 수령을 거절했습니다.
결제 금액은 돌려드려요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 선물이 전해지지 못함 `gift_undelivered` — 7일 반려 (꼭 가는 알림)

- 제목: [팬꾹] 보낸 선물의 승인 기한이 지나 자동 반려되었습니다

```
안녕하세요, 하루님.

보내신 선물의 승인 기한이 지나 자동 반려되었습니다.
결제 금액은 돌려드려요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추가 결제 요청 `difference_due` (꼭 가는 알림)

- 제목: [팬꾹] 추가 결제가 필요한 상자가 있어요

```
안녕하세요, 하루님.

보내신 상자가 신청하신 크기보다 커서 추가 결제가 필요해요.
추가 결제가 끝나면 크리에이터에게 보내 드려요.
7일 안에 결제하지 않으면 보내신 주소로 돌려보내요.
주문번호 FC-7K3M9

추가 결제하기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 결제 취소 `payment_canceled` (꼭 가는 알림)

- 제목: [팬꾹] 결제를 취소했어요

```
안녕하세요, 하루님.

결제 금액을 확인하지 못해 결제를 모두 취소했어요.
카드사에 따라 돌려받기까지 며칠 걸릴 수 있어요.
선물을 보내시려면 다시 등록해 주세요.
주문번호 FC-7K3M9

선물 다시 등록하기
https://fankkuk.com/gifts/new

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 추가 결제 취소 `difference_canceled` (꼭 가는 알림)

- 제목: [팬꾹] 결제를 취소했어요

```
안녕하세요, 하루님.

결제 금액을 확인하지 못해 결제를 모두 취소했어요.
카드사에 따라 돌려받기까지 며칠 걸릴 수 있어요.
추가 결제를 다시 해 주세요.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 답장 `gift_reply`

- 제목: [팬꾹] 선물 답장 도착

```
안녕하세요, 하루님.

모모님이 하루님이 보낸 선물에 답장을 보냈습니다.
주문번호 FC-7K3M9

답장 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 받았어요 확인 `gift_received`

- 제목: [팬꾹] 크리에이터 수령 확인

```
안녕하세요, 하루님.

크리에이터가 선물 수령을 확인했습니다.
주문번호 FC-7K3M9

선물 보기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 크리에이터 확인 `creator_check` (꼭 가는 알림)

- 제목: [팬꾹] 선물 수령 여부 확인 요청

```
안녕하세요, 하루님.

수령 여부를 확인할 상자가 있습니다.
검수 완료 후 7일 이내에 선택하지 않으면 반송 처리됩니다.
주문번호 FC-7K3M9

확인하기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 6자리 없는 상자 `box_no_code` (꼭 가는 알림)

- 제목: [팬꾹] 팬꾹 주소 없이 보낸 상자가 있어요

```
안녕하세요, 하루님.

팬꾹 주소 없이 보낸 상자가 있어요.

팬꾹 주소 없이 보냈어요
https://fankkuk.com/gifts/FC-7K3M9#todo

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 팬에게 보낸 선물 받기 `revgift_offer` (꼭 가는 알림)

- 제목: [팬꾹] 모모님이 선물을 보냈어요

```
안녕하세요, 하루님.

모모님이 선물을 보냈어요.

선물 받기
https://fankkuk.com/gifts/FC-7K3M9#todo

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 반송 주소 확인 `return_address` (꼭 가는 알림)

- 제목: [팬꾹] 돌려보낼 상자가 있어요

```
안녕하세요, 하루님.

돌려보낼 상자가 있어요.
돌려받을 주소를 확인해 주세요. 30일 안에 확인하지 않으면 상자를 처분해요.
주문번호 FC-7K3M9

반송 주소 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 반송 주소 확인 `return_address_reminder` (꼭 가는 알림)

- 제목: [팬꾹] 돌려받을 주소를 아직 확인하지 않았어요

```
안녕하세요, 하루님.

돌려받을 주소를 아직 확인하지 않았어요.
11월 16일까지 확인하지 않으면 상자를 처분해요.
주문번호 FC-7K3M9

반송 주소 확인하기
https://fankkuk.com/gifts/FC-7K3M9

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 하루 묶음 `status_digest`

- 제목: [팬꾹] 새 선물 소식

```
안녕하세요, 하루님.

새 선물 소식 4건이 있습니다.
선물 진행 상황은 로그인 후 확인해 주세요.

선물 보기
https://fankkuk.com/gifts

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/me

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```

### 하루 묶음 `status_digest` — 받는 사람이 크리에이터

- 제목: [팬꾹] 새 선물 소식

```
안녕하세요, 하루님.

새 선물 소식 4건이 있습니다.
선물 진행 상황은 로그인 후 확인해 주세요.

선물 보기
https://fankkuk.com/creator/actions

선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.

이메일 알림은 계정 설정 페이지에서 설정해 주세요.
https://fankkuk.com/creator/account

궁금한 점은 1:1 문의로 남겨 주세요.
https://fankkuk.com/support#inquiry-title
```
