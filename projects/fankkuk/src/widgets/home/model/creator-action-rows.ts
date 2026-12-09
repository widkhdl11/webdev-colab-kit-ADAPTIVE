import { CHANNEL_VERIFY_LINE, creatorActionHref, type CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import type { StatusTone } from "@/shared/ui/status-tone";

// 크리에이터 「지금 할 일」 한 줄의 글 — 홈 역할별 구역(member-home)의 할 일 목록이 쓴다(옛 크리에이터 홈 /creator 에서 옮김, 2026-12-09).

/** 상태 이름은 기존 표시 함수를 라우트에서 적용한 값이다. tone = 뱃지 색 갈래(없으면 회색). href = 그 줄만 다른 곳으로 갈 때(없으면 묶음의 주소) */
/** titleKeep = 좁은 화면에서도 한 줄로 묶을 제목 끝 구절(KeepTail) */
export type HomeProgressRow = { id: string; title: string; titleKeep?: string; description: string; status: string; tone?: StatusTone; href?: string; security?: boolean };

const ACTION_LABEL: Record<CreatorActionItem["kind"], string> = {
  channel_create: "만들기 전", channel_verify: CHANNEL_VERIFY_LINE.idle.status, address_register: "등록 전", signature_link: "연결 전", approval: "승인 대기", bluetooth: "확인할 선물", tracker: "확인할 선물", unconfirmed: "내 상자 찾기",
  difference: "추가 결제", missing_box: "내 상자 찾기", return_address: "반송 주소 확인", unpaid: "결제 대기",
};
/** 홈 「지금 할 일」 한 줄 — 채널 만들기 줄은 가입 단계 화면, 배송지 등록 줄은 설정의 주소 칸, 승인 서명 연결 줄(signup INV-U20)은 연결 화면으로, 나머지는 처리할 일 화면으로 간다 */
export function creatorActionRows(actions: readonly CreatorActionItem[]): HomeProgressRow[] {
  return actions.map(creatorActionRow);
}

/** 크리에이터 할 일 한 줄 — 크리에이터 홈 「지금 할 일」 줄과 메인 개인 카드 첫 줄이 같은 글을 쓴다 */
export function creatorActionRow(item: CreatorActionItem): HomeProgressRow {
  // signup INV-U21: 채널을 만들기 전 — 가입 4단계(채널 만들기)로
  if (item.kind === "channel_create") {
    return { id: item.kind, title: "내 팬꾹 만들기", description: "선물함과 팬꾹 링크는 내 팬꾹을 만든 뒤 쓸 수 있습니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  // signup INV-U23: 채널은 있고 채널 인증을 마치지 않음(확인 대기 포함) — 프로필 「채널」 탭의 확인 칸으로
  if (item.kind === "channel_verify") {
    // 보안 줄(design-rules 53절) — 연초록 면 + 방패, 제목 + 보조 한 줄(시안 channel-verify-gift-gate-20261204 [3] B안·[4])
    const line = CHANNEL_VERIFY_LINE[item.stage];
    return { id: item.kind, title: line.title, titleKeep: line.keep, description: line.note, status: line.status, tone: "success", href: creatorActionHref(item), security: true };
  }
  // signup INV-U22: 주소가 없음 — 설정의 주소 칸으로
  if (item.kind === "address_register") {
    return { id: item.kind, title: "배송지 등록", description: "선물을 받으려면 주소가 필요합니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  if (item.kind === "signature_link") {
    return { id: item.kind, title: "카카오톡 인증 알림 연결", description: "선물을 받으려면 연결이 필요합니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  return {
    id: `${item.kind}-${item.orderNo}-${"boxId" in item ? item.boxId ?? "" : "shareId" in item ? item.shareId ?? "" : "boxSeq" in item ? item.boxSeq : ""}`,
    title: `${"nickname" in item ? item.nickname : item.creatorName}님`,
    description: "itemKind" in item ? item.itemKind : item.orderNo,
    status: ACTION_LABEL[item.kind],
    tone: "warn",
  };
}
