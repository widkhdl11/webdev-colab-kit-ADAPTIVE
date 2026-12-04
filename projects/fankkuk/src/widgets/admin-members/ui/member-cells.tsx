import { NO_CHANNEL_NAME } from "@/entities/creator/model/admin-creator";
import { giftLinkText } from "@/entities/creator/model/gift-link-match";
import type { MemberCreatorFacts, MemberRole } from "@/entities/member/model/admin-member";
import { formatDotDate, formatStamp } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";

// 회원 목록·상세가 같이 쓰는 칸 (member-admin INV-MA1). 이름은 용어집을 따른다 — 「팬꾹 링크」「승인 서명 연결」.

export const ROLE_LABEL: Record<MemberRole, string> = { fan: "팬", creator: "크리에이터" };

/** 채널을 아직 만들지 않은 크리에이터는 닉네임이 없다(signup INV-U21) — 1:1 문의 화면과 같은 표시 */
export const NO_NICKNAME = NO_CHANNEL_NAME;

/** "2026.12.03 14:05" (서울) */
export function formatDayTime(iso: string): string {
  return `${formatDotDate(iso)} ${formatStamp(iso).split(" ")[1] ?? ""}`.trim();
}

/** 계정 상태 — 글자로 전한다(색만으로 전하지 않는다, design-prompt 4-2) */
export function StatusTag({ status }: { status: "active" | "suspended" }) {
  return status === "suspended" ? <span className={`${a.tag} ${a.tagWarn}`}>이용 정지</span> : <span className={a.tag}>정상</span>;
}

export function VerificationTag({ facts }: { facts: MemberCreatorFacts }) {
  if (facts.verificationWaiting) return <span className={`${a.tag} ${a.tagWarn}`}>확인 대기</span>;
  if (facts.verified) return <span className={`${a.tag} ${a.tagBrand}`}>승인 완료</span>;
  return <span className={a.tag}>채널 인증 전</span>;
}

export function SignatureTag({ facts }: { facts: MemberCreatorFacts }) {
  return facts.signatureLinked ? <span className={`${a.tag} ${a.tagBrand}`}>연결됨</span> : <span className={a.tag}>연결 전</span>;
}

export function LinkText({ facts }: { facts: MemberCreatorFacts }) {
  return facts.linkHandle ? <span className={a.mono}>{giftLinkText(facts.linkHandle)}</span> : <span className={a.faint}>—</span>;
}
