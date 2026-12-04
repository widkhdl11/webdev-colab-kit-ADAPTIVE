import { mailHtml, mailText, type MailLine } from "@/shared/api/mail/compose";
import type { OutgoingMail } from "@/shared/api/mail/send";
import { SITE_INFO } from "@/shared/config/site-info";

// 채널 인증 요청 알림 — 운영자에게(creator-verification INV-V25, 2026-12-04).
// 받는 주소는 사이트 정보의 운영 메일 주소(SITE_INFO.supportEmail) 하나다.
// 본문에는 닉네임·관리자 「크리에이터 확인」 화면 주소만 — 플랫폼·채널 주소·휴대폰·이메일·실명은 넣지 않는다(2026-12-05 플랫폼 줄 뺌, 사용자 「닉네임과 관리자 화면 링크만」)
// (INV-V11 의 운영자 목록보다 좁게. 채널 주소는 관리자 화면에서 본다).
// 운영자가 읽는 메일이라 짧은 사실 문장으로만 쓰고, 회원용 끝 줄(알림 설정·1:1 문의)은 붙이지 않는다.

/** 관리자 「크리에이터 확인」 화면 — 메뉴(widgets/admin-shell/model/admin-menu.ts)의 주소와 같다 */
export const ADMIN_CREATORS_PATH = "/admin/creators";

export type VerificationRequestMailInput = {
  nickname: string;
  appOrigin: string;
  /** 요청 식별값 — 같은 요청의 메일이 두 번 가지 않게 */
  applicationId: string | null;
};

/** 메일 제목·본문 한 줄에 줄바꿈이 끼지 않게 */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " ").trim();

export function buildVerificationRequestMail({ nickname, appOrigin, applicationId }: VerificationRequestMailInput): OutgoingMail {
  const name = oneLine(nickname) || "닉네임 없음";
  const lines: MailLine[] = [
    "채널 인증 요청이 접수되었습니다.",
    "",
    `닉네임: ${name}`,
    "",
    { text: "크리에이터 확인 열기", href: `${appOrigin}${ADMIN_CREATORS_PATH}` },
  ];
  return {
    to: SITE_INFO.supportEmail,
    subject: `[팬꾹 운영] 채널 인증 요청 — ${name}`,
    text: mailText(lines),
    html: mailHtml(lines),
    ...(applicationId ? { idempotencyKey: `creator-verification-request-${applicationId}` } : {}),
  };
}
