# 배송지 정보 보호 안내 — 1차 시안

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 「그래 다음」으로 확인 완료
- 파일: `address-protection-v1.png`
- 용도: 소개·보안 안내의 보조 그림. 기존 `promise-lock.webp`와 역할이 겹치므로 실제 적용 시 하나를 선택한다.
- 근거: `src/widgets/legal/model/security-doc.ts`의 주소 암호화·열람 조건 안내. 실제 주소는 넣지 않고 가려진 정보와 닫힌 자물쇠로 표현했다. 구체적인 공개 범위와 열람 조건은 화면 글자로 유지한다.
- 스타일: 흰색·하늘색·짙은 윤곽선, 옅은 음영, 투명 배경.
- 내장 이미지 생성 도구로 제작하고 결과를 시각적으로 확인했다. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Create ONE polished illustration asset for a Korean gift delivery platform, communicating restricted access to delivery address information. Square composition, genuine transparent alpha background.
Main subject: a softly rounded white address-information card standing slightly tilted, drawn at a very shallow perspective, with a small sky-blue location-pin icon in its upper left. Three short horizontal navy-blue-gray masked information strokes and small round dots on the card represent private information; NO actual readable letters, numbers, names, addresses, QR codes or barcodes. A friendly rounded CLOSED padlock is in front of the bottom-right portion of the card, occupying about a third of its area. The padlock body is light sky blue, shackle dark navy with white interior, simple navy keyhole. Behind the card at the lower left is a small white gift box with a modest blue ribbon, secondary and about one-third the card's height, to connect the image to gift delivery.
Visual treatment must match an established white-cat-and-blue-gift brand: confident smooth dark navy outlines, white and pale sky blue, clear rounded forms, finished 2D cartoon illustration. Use very light broad shading only to distinguish overlapping forms. Keep surfaces mostly flat white or blue. No detailed texture, no paper grain, no metallic reflections, no glossy shine, no dark contact shadows, no floor shadow, no realistic lighting, no plastic 3D look. Preserve polish through contour design and balanced proportions, not surface rendering. Avoid crude line diagrams or excessively simplified thin-line icons.
The padlock means access is restricted, not an absolute security guarantee. No shield, no checkmark, no '100%', no fortress, no force field. No people, no cat, no hands, no background scene or panel, no floating decorative symbols. No headline, captions, watermark or logo. All objects completely in frame, ample transparent padding. One coherent compact grouping readable at 200px.
```

