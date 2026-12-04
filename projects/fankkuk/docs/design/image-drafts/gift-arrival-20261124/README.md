# 선물 도착 안내 — 1차 시안

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 확인 대기
- 최신 파일: `gift-arrival-v2.png`. 몸 형태 수정 내역은 `revision-v2.md` 참고. 1차 시안은 비교용으로 보존.
- 참고 원본: `public/images/mascot-gift.png`
- 용도: 배송 완료·선물 도착 안내의 보조 그림. 실제 완료 상태일 때만 사용하며 배송 중 상태에는 사용하지 않는다.
- 구성: 문을 열고 선물을 반기는 고양이. 흰색·하늘색·짙은 윤곽선, 넓고 옅은 음영, 투명 배경. 글자와 실제 주소 없음.
- 내장 이미지 생성 도구로 원본 마스코트를 편집했다. 결과를 시각적으로 확인했으며 서비스 코드에는 연결하지 않았다.

## 사용한 프롬프트

```text
Adapt the provided Fankkuk white cat mascot into ONE new illustration for a gift-arrival notification in a gift delivery website. Preserve recognizable mascot identity: white round face, thick smooth dark navy outline, three sky-blue forehead stripes, sky-blue whiskers, peach inner ears, small friendly face and curved tail. The mascot is peeking from a partly open pale sky-blue door on the RIGHT, looking pleasantly toward a single white gift box just outside the doorway at LOWER LEFT. One paw rests on the door edge. Gift has a neatly shaped sky-blue ribbon bow. Clearly communicate a gift arriving at the recipient's door. There is no gift in the cat's paws. The box is outside and the cat inside. Compact 3/4 view doorway only, not a full house or large background scene. A simple white door frame and pale-blue open door provide enough context, with one small unmarked dark navy round knob. No address sign, no house number, no delivery label, no postal worker, no delivery truck.
Style: polished friendly 2D brand cartoon, white and sky-blue surfaces, dark navy contours. Follow a restrained shading style: mostly solid color with only broad very pale blue shadows separating overlapping forms. No fine paper grain or texture, no realistic material rendering, no glossy highlights, no dark ambient shadows, no dramatic lighting, no cast floor shadow. Keep rounded attractive original mascot quality; do not turn it into a crude schematic or thin-line icon. Slight soft smile, no exaggerated celebratory expression. No floating hearts, sparkles, confetti, checkmarks, speech bubbles, letters, logos or watermark.
Square canvas with genuine transparent alpha background. Isolated group with fully visible doorway, cat and gift; substantial transparent padding around all sides. No opaque background rectangle, no floor or room scene, no transparency checkerboard baked in. Clear silhouette at small website size. Produce only ONE image.
```

