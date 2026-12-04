# 팬 선물 검수 안내 — 1차 시안

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 확인 대기
- 파일: `inspection-v1.png`
- 사용처: 검수 기준 페이지의 팬 선물 검사 설명.
- 근거: `src/widgets/legal/model/inspection-doc.ts` 공개 안내. 겉면 확인 → 탐지기 검사 → 반응이 있을 때 개봉 확인.
- 장비는 검사 종류를 설명하는 개념 그림이며 실제 장비 사진이 아니다. 적용 시 기존 검수 범위·한계 안내를 유지한다. 역조공 상자의 추적 장치 검사 안내로 사용하지 않는다.
- 사용자 「원래대로」 지시에 따라 입체 음영·옅은 질감·흰 상자·하늘색 포인트를 사용.
- 적용 기준: design-prompt 2-11~2-14(단계 그림·설명), CLAUDE.md 3·10(기준과 조건 보존).
- 내장 이미지 생성 도구로 제작. 한글과 조건부 개봉 표시를 시각적으로 확인했다. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Create exactly ONE wide landscape 3:2 Korean explanatory illustration for the Fankkuk gift service showing the inspection of gifts sent by fans. Use the original refined illustration style: white parcel boxes, sky blue packing tape #89CFF0, dark navy outlines #1F2937, gentle dimensional shading, delicate paper texture, clean professional finish. Not flat pictograms, not photorealistic. White background with generous white space.
Composition: THREE clear equally sized scenes left to right, with small thin blue rightward arrows between scenes. No enclosing cards, no colored background panels, no mascot. Same white shipping carton in each scene.
Scene 1 at left: a CLOSED white shipping carton with blue tape, a small magnifying glass examining only the OUTSIDE corner and surface. No transparent walls or visible contents. Beneath this scene exact Korean caption "겉면 확인".
Scene 2 at center: the CLOSED carton being examined with a generic handheld dark navy and pale blue detector, simple short antenna and a few small signal arcs close to the carton; beside it a second simple handheld metal detector wand. Both are generic illustrative equipment, no brand, no numerical display, no realistic certification. Do not use an X-ray scanner, tunnel, conveyor, radiation icon, see-through carton, screen showing contents, magical beam, protective shield or guarantee checkmark. Beneath exact caption "탐지기 검사". On a small second line underneath exact text "블루투스 · RF · 금속".
Scene 3 at right: the same carton OPEN, with its flaps out and a simple white wrapped item visible inside, to convey checking only when the detector reacts. Above this scene show a modest amber text label exactly "반응이 있을 때". Beneath exact caption "개봉 확인".
All captions set in clean readable Korean sans-serif, regular medium weight, dark navy, horizontally aligned on the same baseline. Minimal text only as specified; do not add a headline or disclaimer or any other words. The third scene must be conditional, not a mandatory step for every parcel. These are conceptual illustrations of the process, not a photo of actual facilities. No police, weapons, dangerous objects, paperwork, addresses, barcode, personal data, embellishments or watermark. Make the illustrations soft and dimensional like a well drawn white gift-box asset with blue accents, while keeping the sequence clear at website size.
```

