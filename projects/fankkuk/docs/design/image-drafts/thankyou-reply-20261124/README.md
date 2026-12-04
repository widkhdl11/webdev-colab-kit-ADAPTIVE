# 감사 답장 안내 — 1차 시안

- 제작일: 2026-11-24
- 상태: 제작 완료·사용자 확인 대기
- 파일: `thankyou-reply-v1.png`
- 용도: 선물을 받은 뒤 감사 답장을 안내하는 보조 그림. 기존 답장 화면의 메시지나 실제 사용자 답장을 대체하지 않는다.
- 원본: `public/images/mascot-gift.png`
- 구성: 정면으로 앉아 편지 봉투를 두 앞발로 든 고양이. 옅은 음영, 글자 없는 투명 배경.
- 내장 이미지 생성 도구로 편집. 앞발 두 개와 뒷발 두 개의 배치, 봉투와 고양이 연결을 결과에서 시각적으로 확인했다. 서비스 코드에는 연결하지 않았다.

## 사용한 프롬프트

```text
Edit the provided Fankkuk cat mascot into ONE illustration for a gift thank-you reply feature. Keep the mascot's exact recognizable identity: large rounded white face, dark navy smooth outlines, three sky-blue forehead stripes, blue whiskers, peach inner ears, dark round eyes, small friendly smile. Replace the gift it holds with ONE white paper envelope, closed, with a simple small sky-blue heart-shaped seal centered on the flap. No letters or handwriting. The cat sits facing forward with its short rounded torso clearly centered under the head. Two short symmetrical arms connect naturally from its shoulders to two rounded front paws holding the left and right edges of the envelope at chest height. Its two small hind feet are visible below the torso, planted at the same level, with a clear separation. Exactly four paws in total: two holding the envelope and two feet. The envelope should be about half the width of the cat's face. A single short tail curves naturally from the right hip, no additional ribbon or decorations. Ensure clean anatomy: no fused arms, extra legs, disconnected paws, pinched waist or limbs emerging from the head. Compact balanced silhouette.
Polished friendly 2D brand mascot rendering, mostly white fills and flat sky-blue accents. Only broad extremely pale blue shading at a few overlaps; no detailed texture, no grain, no fur, no gloss, no metallic shine, no deep shadows, no realistic 3D rendering or floor shadow. Keep pleasing rounded forms and confident outlines, not a crude schematic or thin-line icon. Gentle expression, no tears or exaggerated celebration.
Square canvas, genuine transparent alpha background, all ears, feet and tail fully inside with ample transparent padding. No background, no table, no surrounding gifts, no floating hearts, no sparkles, no speech bubbles, no text, no watermark. Produce ONE finished illustration.
```

