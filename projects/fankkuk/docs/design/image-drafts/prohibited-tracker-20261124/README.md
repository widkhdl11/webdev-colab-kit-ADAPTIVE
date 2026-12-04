# 추적 장치 금지 안내 — 1차 시안

- 상태: 제작 완료·사용자 확인 대기. 2026-11-24 기존 다섯 항목 이후 추가 제작.
- 파일: `prohibited-tracker-v1.png`
- 용도: 검수 기준·보낼 수 없는 물품 안내의 보조 그림.
- 근거: `src/widgets/legal/model/guide-fan-doc.ts`와 `terms-doc.ts`의 추적 장치 금지 안내. 운영자가 바꿀 수 있는 전체 금지 품목 목록을 확정하거나 대체하지 않는다.
- 형태: 하늘색 리본 선물 상자, 일반적인 위치 추적 태그, 금지 표시. 글자 없는 투명 배경.
- 사용자 확인을 받은 빈 선물함 2차 시안처럼 세밀한 질감·광택·진한 그림자를 줄인 방향을 요청했다.
- 내장 이미지 생성 도구로 제작. 생성 결과를 시각적으로 확인했다. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Create ONE finished website spot illustration for the Korean gift platform Fankkuk: a warning that location-tracking devices must not be sent as gifts. Square canvas, genuine transparent alpha background. A white gift parcel with a sky-blue ribbon is positioned slightly behind to the left. In the foreground to the right, a generic small round white location-tracker tag with a simple navy location-pin symbol, and a tiny sky-blue signal arc beside it. A single clear muted coral-red prohibition circle and diagonal slash crosses ONLY the tracker, not the gift box. The tracker is outside the box and separate from it; do not show concealment or instructions for inserting it. No manufacturer logo, no product name, no phone, no satellite, no map, no human or cat, no police, no text or numbers.
Visual style: polished friendly 2D brand illustration with smooth confident dark navy contours, rounded pleasing shapes, white and pale sky-blue surfaces. Match a cute white cat/gift-box brand illustration without adding a mascot. Keep the pleasing gift box proportions and moderately detailed bow silhouette, but use only very subtle broad pale-blue shading to distinguish planes. No fine paper grain or surface texture, no fabric texture, no shiny reflections, no realistic lighting, no dark ambient occlusion, no dramatic shadows, no floor shadow, no 3D plastic rendering. Neither a crude line diagram nor a photorealistic image. The prohibitory symbol is a graphic overlay in a single flat muted coral red; its ring and slash are clean and legible without covering the entire tracker. The composition should read clearly at 200px. Plenty of transparent padding around every side, all objects entirely in frame. No headlines, no UI frame, no background scene, no decorative sparkles, no hearts, no watermark.
```

