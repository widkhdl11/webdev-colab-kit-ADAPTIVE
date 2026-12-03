import { channelBadgeTitle, channelPlatformLabel, type ChannelBadge } from "../model/channel-badge";
import { TagIconBadge } from "./creator-tag";
import { CheckIcon } from "./check-icon";
import s from "./channel-badge-icon.module.css";

// 확인된 채널 표시 둘 (추가분 4-3·4-5). 풀이 글자는 channelBadgeTitle 하나에서만 만든다 — 「@핸들 · YYYY.MM.DD 확인」.
// 마우스를 올리면 title 로, 화면 읽기에는 aria-label 로 같은 글자가 나온다.

/** 채널 정보 없이 확인됨만 알리는 이름(용어집 「채널 소유자 확인」) — 공개 페이지 태그 줄의 글자와 같다. */
export const VERIFIED_LABEL = "채널 소유자 확인";

/** 링크 페이지 닉네임 아래 — 플랫폼 아이콘 하나, 누르면 채널이 새 탭으로 열린다. */
export function ChannelLinkIcon({ channel, className }: { channel: ChannelBadge; className?: string }) {
  const label = channelPlatformLabel(channel);
  const title = channelBadgeTitle(channel);
  return (
    <a
      className={className ? `${s.link} ${className}` : s.link}
      href={channel.channelUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      aria-label={`${label} 채널 새 탭에서 열기 (${title})`}
    >
      <TagIconBadge name={label} />
    </a>
  );
}

/**
 * 채널 소유 확인 표시(누르는 곳은 아니다) — 함께한 시간 상단 프로필 옆, 크리에이터 카드·추천 카드의 이름 옆(creator-verification INV-V22 ①).
 * channel 이 있으면 풀이(「@핸들 · 날짜 확인」)까지, 없으면(목록 카드 — 채널 칸을 읽지 않는다) 「채널 소유자 확인」만 읽힌다.
 */
export function ChannelVerifiedMark({ channel, className }: { channel?: ChannelBadge | null; className?: string }) {
  const title = channel ? channelBadgeTitle(channel) : VERIFIED_LABEL;
  const label = channel ? `${channelPlatformLabel(channel)} 채널 소유 확인 (${title})` : VERIFIED_LABEL;
  return (
    <span className={className ? `${s.mark} ${className}` : s.mark} role="img" title={title} aria-label={label}>
      <CheckIcon />
    </span>
  );
}
