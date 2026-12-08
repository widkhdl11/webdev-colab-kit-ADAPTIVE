import type { CardLook } from "../model/card-look";
import type { ThemeColor } from "../model/creator-color";
import { CardButtonLabel, CreatorCardActions, CreatorCardFoot, CreatorCardHead, CreatorCardLine, creatorCardClass } from "./creator-card-head";

// 설정 화면의 카드 미리보기 — 찾기 화면 카드 하나를 링크 없이 그린다(팬에게 보이는 카드 그대로).
// 2026-12-06 프로필 수정 v4(design-rules 58절): 세 탭이 같은 카드 미리보기를 쓴다 — 프로필 탭은 입력 중인 이름·소개, 꾸미기 탭은 입력 중인 팬덤 값,
// 채널 탭은 저장된 값. 값은 부르는 쪽이 넘기고, 여기는 카드 모양만 정한다.

export type CreatorCardPreviewProps = {
  name: string;
  intro: string;
  look: CardLook;
  theme: ThemeColor | null;
  faceTone: string;
  verified: boolean;
  tags: readonly string[];
};

export function CreatorCardPreview(p: CreatorCardPreviewProps) {
  return (
    <div className={creatorCardClass} role="group" aria-label="크리에이터 카드 미리보기" data-card-preview="">
      <CreatorCardHead name={p.name} href={null} look={p.look} colors={{ personal: p.theme }} faceTone={p.faceTone} verified={p.verified} />
      <CreatorCardLine intro={p.intro} />
      <CreatorCardFoot tags={p.tags} />
      {/* 처음 보는 팬에게 보이는 모양 — 「팔로우」 하나(누를 수 없는 모양) */}
      <CreatorCardActions>
        <span className="btn btn--sm btn--line" aria-hidden="true" data-card-btn="main" data-follow-cta="">
          <CardButtonLabel icon="heart">팔로우</CardButtonLabel>
        </span>
      </CreatorCardActions>
    </div>
  );
}
