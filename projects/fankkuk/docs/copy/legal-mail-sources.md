---
source:
  - src/widgets/legal/model/terms-doc.ts
  - src/widgets/legal/model/terms-2026-10-01.ts
  - src/widgets/legal/model/privacy-doc.ts
  - src/widgets/legal/model/privacy-2026-11-11.ts
  - src/widgets/legal/model/legal-versions.ts
  - src/features/signup/lib/
  - src/features/account-edit/lib/
  - src/features/creator-verify/lib/
  - src/features/inquiry-submit/lib/
  - src/shared/api/mail/
  - src/shared/config/mail-footer.ts
  - src/widgets/legal/model/faq-doc.ts
  - src/widgets/legal/model/guide-fan-doc.ts
  - src/widgets/legal/model/inspection-doc.ts
  - src/widgets/pricing/ui/pricing-page.tsx
  - src/widgets/pricing/ui/pricing-fold.tsx
  - src/widgets/support/ui/support-page.tsx
not_payment:
  - src/entities/payment/config/difference-deadline.ts
---
# 약관·개인정보처리방침·메일 문구가 들어 있는 코드

이 세 가지 문구는 문서가 아니라 코드가 정본이다. 위 목록은 그 문구가 실제로 들어 있는 파일과 폴더다.
고치면 회원과의 약속이 바뀌므로, 고치기 전후 원문을 사용자에게 보여 확인받는다.

- 이용약관: 지금 판 `terms-doc.ts`, 지난 판 `terms-2026-10-01.ts`, 판 목록과 시행일 `legal-versions.ts`
- 개인정보처리방침: 지금 판 `privacy-doc.ts`, 지난 판 `privacy-2026-11-11.ts`
- 메일: 각 메일 본문 파일이 든 폴더와 공통 양식(`src/shared/api/mail/`), 끝 안내(`mail-footer.ts`).
  한눈에 보는 사본은 `email-templates.md` 다 — 코드에서 뽑아 만드는 문서라 여기 목록을 같이 적지 않았다.
- 알림톡 문구의 코드 위치는 `alimtalk-templates.md` 머리에 적었다.
- 안내 화면(2026-12-07 추가): 자주 묻는 질문 `faq-doc.ts`, 팬 이용 안내 `guide-fan-doc.ts`, 검수 안내 `inspection-doc.ts`,
  요금 안내 `pricing-page.tsx`·`pricing-fold.tsx`, 고객센터 `support-page.tsx`. 환불·차액·요금 약속이 문구로 들어 있어 약관처럼 다룬다.

`not_payment` 는 결제 폴더에 있지만 결제 동작이 아닌 파일이다. 여기에만 닿는 화면은 결제 화면으로 보지 않는다.
- `difference-deadline.ts`: 차액 결제 기한 일수(7일)를 화면 문구에 보여 주는 값. 기한 판정은 DB 가 한다.
