# 상자 크기 측정 안내 — 1차 시안

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 확인 대기
- 파일: `box-measurement-v1.png`
- 용도: 요금 안내·선물 보내기·이용 안내의 상자 측정 설명.
- 닫힌 배송 상자의 바깥쪽 가로·세로·높이를 화살표로 표시했다. 하단에는 세 변을 더한다는 설명을 넣었다. 요금과 치수 제한은 넣지 않았다.
- 기존 선물 상자의 하늘색·짙은 외곽선·옅은 질감을 참고했다. 측정 대상이 분명하도록 리본 장식 대신 닫힌 택배 상자를 그렸다.
- 적용 기준: design-prompt 1-2(핵심 정보 하나), 2-13(그림 설명), CLAUDE.md 문구 규칙 5(한 문구에 한 가지 핵심).
- 검토: 생성 결과에서 세 방향 화살표와 한글 표기를 시각적으로 확인했다. 서비스 코드는 변경하지 않았다.
- 제작 도구: 내장 이미지 생성 도구.

## 사용한 프롬프트

```text
Create ONE Korean parcel-measuring guide illustration for the Fankkuk gift delivery website. Landscape 4:3 composition, white background, generous margins. Style: clean softly shaded hand-drawn product illustration, dark navy outlines (#1F2937), very pale blue-white surfaces, sky blue (#89CFF0) tape, legible dark blue (#0369A1) dimension arrows. A single CLOSED rectangular shipping carton in three-quarter/isometric view, visible top, front and right faces, no ribbon bow, no protruding decoration. A simple sky-blue packing tape strip across the lid. It is a real shipping carton shape with straight edges, lightly rounded line joins, subtle paper texture, soft very faint shadow. Three accurate double-headed dimension arrows OUTSIDE the box: one parallel to the front bottom edge labeled exactly "가로"; one parallel to the receding right bottom edge labeled exactly "세로"; one vertical beside the far right edge spanning from bottom to lid labeled exactly "높이". Thin extension lines connect endpoints to the respective box corners, avoid overlaps. Make each label clearly associated with only its arrow, all Korean type horizontal, dark, clean sans serif. At the bottom, one centered line of clean Korean text exactly "가로 + 세로 + 높이 = 세 변의 합". No other text, no measurements, no pricing, no numbers, no logos, no characters, no mascot, no decorative icons, no UI cards, no outer border. The diagram should communicate how to measure the OUTSIDE of a closed parcel, not its contents. Calm friendly professional visual consistent with pale-blue gift illustrations; accuracy and readable arrows are essential.
```
