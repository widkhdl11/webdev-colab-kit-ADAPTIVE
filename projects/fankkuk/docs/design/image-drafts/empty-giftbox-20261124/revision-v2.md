
## 2차 시안: 음영 완화

- 확정 파일: `empty-giftbox-v2-soft.png` — 2026-11-24 사용자 「좋다. 다음」으로 확인 완료.
- 피드백: 음영과 그림자가 너무 세밀해 어색하다.
- 원인: 고양이 몸·리본·상자에 서로 다른 세밀한 입체 표현이 겹쳐 기존 마스코트와 어울리지 않았다.
- 반영: 구도와 마스코트를 유지하고 몸의 진한 음영, 리본 광택, 표면 질감을 줄였다. 투명 배경 유지. 내장 이미지 생성 도구로 편집했고 결과를 시각적으로 확인했다.
- 기준 제안: “마스코트 보조 그림은 형태와 색을 유지하되 음영은 넓고 옅게 쓰고, 세밀한 질감·광택·접촉 그림자는 줄인다.” 사용자 확인 전 공통 기준에는 반영하지 않는다.

### 2차 프롬프트

```text
Edit the attached illustration with a targeted rendering adjustment ONLY. Preserve exactly the composition, the recognizable white Fankkuk cat identity, facial features, proportions, pose, paw on the box edge, sky-blue forehead stripes and whiskers, peach ears, curved tail with small ribbon, open EMPTY white gift box at left, tilted lid and bow, dark navy outlines and all object positions. Make shading much quieter and more natural for a brand mascot illustration. Remove fine paper texture, surface grain, glossy ribbon highlights, dark creases, realistic cast shadows, volumetric/plastic 3D rendering, ambient occlusion underneath the cat chin and between limbs. White cat body and face should be nearly solid white with at most one extremely pale, broad, soft blue shadow at a few overlaps. Box outside nearly solid white; inside one uniform very pale blue with only a minimal gentle difference between planes. Ribbon sky-blue with at most two close tones to keep its pleasing rounded silhouette, no specular shine or detailed fabric folds. Preserve the polished rounded contour shapes and original drawing quality; do NOT turn this into thin-line schematic art, a crude icon, geometric diagram or low-detail outline sketch. The desired result is a finished friendly 2D mascot illustration with restrained soft shading, intermediate between the original highly rendered image and flat line art. Keep all text absent. Keep transparent alpha background, no floor shadow, no checkerboard painted in. One square image.
```

