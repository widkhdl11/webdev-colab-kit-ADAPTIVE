# 선물 도착 안내 — 몸 형태 수정

- 최신 파일: `gift-arrival-v2.png`. 사용자 확인 대기.
- 사용자 피드백: 고양이 몸이 이상하다.
- 원인: 좁게 드러난 몸통과 다리·꼬리가 겹쳐 연결이 어색했다.
- 수정: 얼굴과 문·선물 구도는 유지하고 몸통·다리·꼬리는 문 뒤에 가렸다. 얼굴과 문을 잡은 앞발 하나만 보이게 했다.
- 기준 제안: 마스코트가 사물 뒤에서 나오는 장면은 몸통·팔다리의 연결과 가려지는 위치를 확인하고, 좁은 공간에 다리와 꼬리를 억지로 모두 노출하지 않는다.
- 내장 이미지 생성 도구로 편집 후 결과를 시각적으로 확인했다. 투명 배경 유지. 서비스 코드 변경 없음.

## 사용한 프롬프트

```text
Correct the anatomy in this exact attached Fankkuk cat doorway illustration. Targeted edit, NOT a redesign. Preserve the composition, gift box, doorway, door angle, colors, soft minimal shading, thick smooth navy outlines, transparent background, and the cat's recognizable face and cheerful expression. The current lower torso, legs and tail form an awkward tangled narrow shape. Replace that entire visible lower-body area with the plain pale-blue interior of the doorway, matching its surroundings seamlessly. The cat's torso, hind legs, feet and tail should now be fully OCCLUDED behind the open door on the right. Show ONLY the cat's large head peeking around the left vertical edge of the door and ONE small rounded front paw holding that door edge, just below the cheek. A tiny smooth white shoulder/neck curve may connect head to the concealed body but no exposed elongated torso. The hidden body position should be naturally to the right behind the door, with the head leaning left around the edge; it must read as a cat peeking, not a floating head. No feet at the threshold, no tail ribbon visible, no extra paws, no limbs emerging from the face, no disconnected fragments. Preserve all face details, ears, forehead stripes, whiskers and proportions. The white gift with blue ribbon stays outside the doorway at lower left unchanged. Keep transparent alpha outside the illustrated doorway. No new objects, no texture, no deep shadow, no text. Produce ONE corrected image.
```

