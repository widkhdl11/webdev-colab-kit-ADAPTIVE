# 배송 중 안내 — 1차 시안

- 제작일: 2026-11-25
- 상태: 제작 완료·사용자 확인 대기
- 파일: `gift-transit-v1.png`
- 용도: 선물 현황·배송 상세의 배송 중 안내 보조 그림. 실제 배송 상태와 함께 사용하며 도착·수령 완료 표시로 쓰지 않는다.
- 구성: 하늘색 배송차에 흰 선물 상자 하나. 옅은 음영, 글자 없는 투명 배경.
- 기존 트럭 아이콘의 대안이며 같은 위치에 중복 배치하지 않는다.
- 내장 이미지 생성 도구로 제작했다. 차량·선물 배치와 글자 없는 구성을 결과에서 시각적으로 확인했다. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Create exactly ONE finished illustration asset for the Korean gift platform Fankkuk, communicating a gift in transit. Square canvas with genuine transparent alpha background.
Subject: ONE compact friendly sky-blue delivery truck, viewed in a clear front three-quarter view, facing LEFT. Rounded compact cab at left, short open cargo bed at right. Exactly two visible dark navy wheels along the near side, consistent perspective, wheels attached naturally beneath the chassis. In the cargo bed sits ONE white gift box with a modest sky-blue ribbon bow, securely seated fully inside the bed. The gift is slightly taller than the bed sides and clearly visible; no floating cargo. Truck front windshield and side window are pale blue-white, a simple small white headlamp, a restrained dark navy bumper. No driver, no animal, no mascot, no logo, no license plate characters, no readable text or numbers. Vehicle geometry should be coherent, not a toy with impossible axles or oversized wheels. Gift should not obscure the driver's cab or windshield.
Style: polished friendly 2D brand illustration matching white gift boxes with sky-blue ribbons and dark navy smooth outlines. Confident rounded contours of medium thickness, mostly white and sky-blue fills. Broad very pale blue shading only to separate surfaces. No paper texture or grain, no metallic reflections, no plastic 3D gloss, no dark contact shadows, no realistic rendering, no cast ground shadow. Maintain thoughtful proportions and a professional finish, not a thin-line schematic or crude icon.
Add only TWO short small sky-blue horizontal motion strokes behind the truck at far right, clearly separated from the truck silhouette. No smoke, no dust cloud, no floating hearts, no speed blur, no confetti, no road, no ground, no scenery, no destination building, no arrows, no checkmarks, no timestamps or promise of delivery speed. Compact balanced single-object composition, full vehicle and gift visible with comfortable transparent padding around all sides. Must read clearly at 200px. No background rectangle, no watermark, no transparency checkerboard baked in.
```

