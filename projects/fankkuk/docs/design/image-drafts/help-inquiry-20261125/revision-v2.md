# 문의·도움말 — 몸통 수정

- 최신 파일: `help-inquiry-v2.png`. 사용자 확인 대기.
- 사용자 피드백: 뱃살이 있어 보인다.
- 원인: 배에 가로로 들어간 음영과 바깥 윤곽의 굴곡이 접힌 배처럼 보였다.
- 수정: 몸통의 가로 음영을 제거하고 외곽을 매끈하게 줄였다. 얼굴·말풍선·네 발·투명 배경 유지.
- 기준 제안: 마스코트 몸통에는 배가 접혀 보이는 가로 음영이나 겹친 곡선을 넣지 않는다. 사용자 확인 후 공통 기준 반영 검토.
- 내장 이미지 생성 도구로 편집하고 결과에서 가로 음영 제거를 시각적으로 확인했다. 서비스 코드 변경 없음.

## 프롬프트

```text
Make a targeted edit to this exact attached cat help illustration. Preserve the face, head size and location, ears, expression, forehead stripes, whiskers, colors, question-mark speech bubble, navy outline style, transparent background and overall composition. Correct ONLY the lower body to remove the appearance of belly folds. REMOVE ALL horizontal pale-blue bands/shadows across the torso and abdomen. The abdomen must be a single clean white uninterrupted area with NO belly crease, no rings, no roll, no waist band, no belly button, no curved internal abdomen outline. Slightly shorten and narrow the torso, about 15 percent, using a gently tapered continuous outer contour from shoulders to hips, not a bulging pear shape. Keep the cat pleasantly cute with a large head and modest small body, not skinny or muscular. Two short front legs rest naturally in front of the torso ending in two small paws, with clear anatomy; two small hind feet remain side by side at the base. Exactly four paws total. Do not let arms create a horizontal line across the belly. Keep one curved tail attached naturally at the right hip; adjust its base to match the revised body. Simplify lower-body shading to virtually none, solid white fills with the existing dark navy outlines. No detailed fur or 3D rendering. Preserve the question bubble and the rest unchanged. One square image, genuine transparent alpha background, no text beyond existing question mark.
```

