# 빈 선물함 그림 — 1차 시안

- 제작일: 2026-11-24
- 상태: 1차 시안은 비교용으로 보존. 음영을 줄인 2차 시안을 사용자가 확인했다.
- 확정 파일: `empty-giftbox-v2-soft.png`. 변경 사항과 프롬프트는 `revision-v2.md` 참고.
- 용도: 아직 선물함이 없는 목록의 작은 보조 그림.
- 원본 마스코트: `public/images/mascot-gift.png`.
- 구성: 빈 열린 선물 상자와 그 옆에 앉은 고양이. 원래 그림체의 입체 음영과 하늘색 리본을 유지했다. 글자는 없으며 배경은 투명으로 생성했다.
- 적용 기준: design-prompt 1-2(핵심 정보 하나). 실제 적용 시 빈 상태 설명과 행동 버튼은 화면 글자로 제공한다.
- 내장 이미지 생성 도구로 편집. 생성 결과에서 빈 상자·고양이·글자 없는 구성을 시각적으로 확인했다. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Edit and recompose the supplied Fankkuk cat mascot into ONE transparent-background empty-gift-box illustration for a website empty state. Preserve the mascot's recognizable identity: white round face, dark navy outline, three sky-blue forehead stripes, blue whiskers, peach inner ears, short white body, curved tail with a small blue ribbon. The cat is calmly sitting to the RIGHT of ONE open empty white gift box, a front paw lightly resting on its rim, looking toward the viewer with a relaxed friendly small smile. The box occupies the left half, slightly larger than the seated cat body but not its head, viewed from above enough to clearly see its EMPTY pale-blue interior. The lid with a modest sky-blue ribbon bow rests tilted beside the box to the left. Remove the closed gift being held in the original image. Nothing inside the open box. Use the established refined illustration look: soft dimensional shading on the box and ribbon, very subtle paper surface, clean navy outlines, white and pale sky-blue palette, small peach ear accents. The cat remains a 2D brand mascot with gentle shading, not furry photorealistic or a plastic 3D toy. Calm compact composition suitable at 160–240px, all subject parts fully visible, centered with ample transparent margin. No sadness, tears, pleading, loneliness, sleeping or question marks. No floating symbols, sparkles, hearts, background scene, floor plane, labels, text, logos or watermark. No extra gifts. Square canvas. Genuine transparent alpha background, no checkerboard drawn into image.
```

