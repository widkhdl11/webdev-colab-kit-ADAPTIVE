import { SITE_INFO } from "@/shared/config/site-info";

// 이용 정지된 계정의 로그인 안내 (member-suspension INV-MS2·MS8). 고객센터 이메일은 사이트 설정값(SITE_INFO.supportEmail)을 읽는다.
// 사유는 비밀번호가 맞았을 때만 넣는다(INV-MS8) — 알림 링크 로그인은 비밀번호가 없으므로 사유 없이 안내한다.

export function suspendedLoginMessage(reason: string | null): string {
  const contact = `고객센터 이메일(${SITE_INFO.supportEmail})로 문의해 주세요.`;
  return reason === null ? `이용이 정지된 계정입니다. ${contact}` : `이용이 정지된 계정입니다. 정지 사유: ${reason} ${contact}`;
}
