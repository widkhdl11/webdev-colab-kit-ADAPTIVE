# 팬별 선물 포장 예시 — 1차 시안

## 2차 시안: 단순한 선 그림

- 채택 파일: `fan-packing-v1.png`. 사용자 「원래대로 하자. 다음으로 가자」에 따라 1차 시안으로 복귀. 2차 시안은 제외하고 비교 기록으로만 보존.
- 사용자 피드백: 설명용 이미지가 너무 정교하면 AI로 만든 느낌이 강하므로 단순하게 제작.
- 반영: 입체 음영·종이 질감·완충재 묘사를 줄이고, 윤곽선·흰 면·하늘색 리본으로 단순화. 이름표에는 닉네임만 남김.
- 이후 설명용 이미지도 원래의 입체 음영과 옅은 질감이 있는 그림체로 제작한다. 단순한 선 그림을 공통 기준으로 삼자는 제안은 철회했다.
- 제작: 내장 이미지 생성 도구로 1차 시안을 편집. 서비스 코드 변경 없음.

### 2차 시안 프롬프트

```text
Redraw the attached packing example as a very simple flat low-detail line illustration for a practical website help guide. Preserve its meaning: one open large shipping carton containing three small separate closed gift boxes, each identified with a fan nickname. Completely remove ALL photorealistic rendering, 3D shading, paper textures, grain, gradients, highlights, glossy surfaces, shadows, realistic folds and elaborate ribbons. Style: spare 2D instructional spot illustration, clean thin uniform dark blue-gray lines, plain solid white fills, ONE flat pale sky-blue accent only. Like a simple diagram drawn by a human graphic designer, deliberately restrained and unembellished. Box geometry uses just a few straight lines. Ribbon bows simplified into two outline loops and a tiny center knot, not dimensional fabric. Remove cushioning paper completely. Three small boxes fit inside the open large box, viewed from a slightly elevated front angle so labels remain legible. On each small box a plain unadorned rectangular sticker, with ONLY one short Korean nickname in normal medium weight sans-serif: left "별빛", middle "달빛", right "구름". Remove the repeated word "닉네임". Avoid oversized bold lettering. Equal visual weight, substantial empty white margin around the whole illustration, landscape 4:3 canvas. No headline, caption, mascot, decorative sparkles, hearts, extra icons, UI cards, watermarks or background shapes. The priority is immediate legibility and simplicity at small size, not richness or detailed illustration. Opaque pure white background. Produce ONE image.
```

## 1차 시안 기록

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 확인 대기
- 파일: `fan-packing-v1.png`
- 용도: 소개 페이지에서 팬별 선물을 큰 상자에 모아 보내는 모습의 예시.
- 내용: 별빛·달빛·구름이라는 예시 닉네임이 각각 붙은 작은 선물 상자 세 개를 큰 상자 안에 담았다.
- 기존 `public/images/home/revgift-pack.png`의 하늘색 리본·흰 상자·짙은 외곽선을 참고했다.
- 제작 도구: 내장 이미지 생성 도구. 결과에서 세 상자와 닉네임 표기를 시각적으로 확인했다.
- 적용 기준: design-prompt 1-2(핵심 정보 하나), 1-8(구체적인 사용 방법). 서비스 코드에는 연결하지 않았다.

## 실제 발송 안내에 쓰기 전 확인할 차이

현재 `src/widgets/about/ui/about-page.tsx`는 팬별 선물에 닉네임을 적고 큰 상자에 모아 보내라고 안내한다. 반면 `src/widgets/revgift-sent/ui/revgift-sent-page.tsx`와 `src/widgets/legal/model/guide-creator-doc.ts`는 팬마다 따로 포장해 팬별 팬꾹 주소로 보내라고 안내한다. 이 시안은 사용자가 요청한 소개 페이지 방향에 따른 예시이며, 합포장 운영 방식이 확정됐다는 뜻은 아니다. 실제 발송 안내에 적용하기 전에 안내 내용과 운영 방식을 맞춰야 한다.

## 사용한 프롬프트

```text
Create ONE polished illustration asset for the Korean gift platform Fankkuk showing gifts sorted by fan nickname and packed together in one larger shipping carton. Landscape 4:3 composition on a clean white opaque background. Same visual language as friendly pale-blue gift illustrations: precise dark navy (#1F2937) ink outlines, white and very pale icy blue surfaces, softly shaded sky blue (#89CFF0) ribbon bows, extremely subtle paper grain, restrained professional look. Central subject: ONE large open white shipping carton, seen from above at a three-quarter angle, all flaps folded outward. Inside it sit exactly THREE separate smaller CLOSED white gift boxes neatly side by side, each with a modest sky-blue ribbon bow and its own clearly visible white rectangular nickname sticker on its FRONT face. All three gift boxes sit physically INSIDE the outer carton; do not stack them vertically or float them. Use a slightly lower front carton wall / camera angle so all three front stickers can be read. The large outer carton has enough room around the gifts with subtle pale paper cushioning at the sides. Clear realistic perspective and spatial containment. Each sticker shows two lines in crisp readable Korean sans-serif: small label "닉네임", larger fan nickname. The left gift's nickname is exactly "별빛", the middle is "달빛", the right is "구름". Three distinct readable tags, one per box, not a list on the outside carton. No real names, no addresses, no phone numbers, no shipping codes. No people, no mascot, no buildings, no arrows, no extra objects outside the carton, no headline or paragraph, no logo, no watermark, no UI frame. Keep plenty of white margin and a very subtle ground shadow. This is a single visual packing example for an introduction page, not a step-by-step instructional poster.
```
