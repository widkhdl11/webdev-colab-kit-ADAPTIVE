// 선물 보내기 화면의 크리에이터 고르기 — 화면 표시용이다(등록 판정은 서버·DB 가 다시 한다, creator-verification INV-V22·V24).
// 고르기 목록은 sendList(sender-rule) 그대로다 — 채널 인증 전 크리에이터(INV-V22)도 빼지 않고, 고르기 칸이 회색 카드 + 「준비 중」으로 그린다(stopReason "unverified").

/**
 * 주소(?creator=)로 고른 사람을 미리 골라 둘 ID — 목록에 있고 인증 완료일 때만. 아니면 빈 값(""):
 * 인증 전이면 목록에 있어도 미리 고르지 않고 보낼 수 없다는 안내(pickedOutsideList → unverifiedPick)로 간다(INV-V22).
 */
export function initialPickId<T extends { id: string; verified: boolean }>(list: readonly T[], preselectedId: string | null): string {
  if (!preselectedId) return "";
  return list.some((c) => c.id === preselectedId && c.verified) ? preselectedId : "";
}

/**
 * 주소(?creator=)로 고른 사람을 미리 고르지 못했을 때 무엇을 보일지. 인증 전이면 팔로우 여부와 상관없이 보낼 수 없다는 안내(unverifiedPick) —
 * 「팔로우하고 선물 보내기」로 보내지 않는다. 인증 완료면 아직 팔로우하지 않은 사람이라 「팔로우하고 선물 보내기」(followFirst).
 */
export function pickedOutsideList<T extends { verified: boolean }>(picked: T | undefined): { unverifiedPick: T | null; followFirst: T | null } {
  if (!picked) return { unverifiedPick: null, followFirst: null };
  return picked.verified ? { unverifiedPick: null, followFirst: picked } : { unverifiedPick: picked, followFirst: null };
}
