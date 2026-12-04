import { mailHtml, mailText, type MailLine } from "@/shared/api/mail/compose";
import { MailError, type OutgoingMail, type SendMail } from "@/shared/api/mail/send";
import { SITE_INFO } from "@/shared/config/site-info";

// 1:1 문의 접수 알림 — 운영자에게(admin-console INV-K20, 2026-12-05 사용자 초안 확인 「그대로 해」).
// 받는 주소는 사이트 정보의 운영 메일 주소(SITE_INFO.supportEmail) 하나다.
// 본문에는 쓴 사람의 닉네임과 관리자 「1:1 문의」 화면 주소만 — 문의 종류·제목·본문·주문번호·연락처는 넣지 않는다
// (회원이 직접 쓴 글이라 개인정보가 섞일 수 있다. 내용은 관리자 화면에서 본다).
// 운영자가 읽는 메일이라 짧은 사실 문장으로만 쓰고, 회원용 끝 줄(알림 설정·1:1 문의)은 붙이지 않는다 — 채널 인증 요청 메일과 같은 틀.

/** 관리자 「1:1 문의」 화면 — 메뉴(widgets/admin-shell/model/admin-menu.ts)의 주소와 같다 */
export const ADMIN_INQUIRIES_PATH = "/admin/inquiries";

export type InquiryReceivedMailInput = {
  nickname: string;
  appOrigin: string;
  /** 문의 번호 — 같은 문의의 메일이 두 번 가지 않게. 모르면 null */
  inquiryId: string | null;
};

/** 메일 제목·본문 한 줄에 줄바꿈이 끼지 않게 */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " ").trim();

export function buildInquiryReceivedMail({ nickname, appOrigin, inquiryId }: InquiryReceivedMailInput): OutgoingMail {
  const name = oneLine(nickname) || "닉네임 없음";
  const lines: MailLine[] = ["1:1 문의가 접수되었습니다.", "", `닉네임: ${name}`, "", { text: "1:1 문의 열기", href: `${appOrigin}${ADMIN_INQUIRIES_PATH}` }];
  return {
    to: SITE_INFO.supportEmail,
    subject: `[팬꾹 운영] 1:1 문의 접수 — ${name}`,
    text: mailText(lines),
    html: mailHtml(lines),
    ...(inquiryId ? { idempotencyKey: `inquiry-received-${inquiryId}` } : {}),
  };
}

export type InquiryMailDeps = { getMailer: () => { send: SendMail; appOrigin: string } };

/**
 * 문의 접수 메일을 보낸다 — 실패(설정 없음·발송 실패)는 삼키고 로그 한 줄만 남긴다. 문의 등록은 이미 끝났다(INV-K20).
 * 로그에는 오류 종류만 — 닉네임·문의 번호는 남기지 않는다.
 */
export async function notifyInquiryReceived(deps: InquiryMailDeps, input: { nickname: string; inquiryId: string | null }): Promise<void> {
  try {
    const mailer = deps.getMailer();
    await mailer.send(buildInquiryReceivedMail({ nickname: input.nickname, appOrigin: mailer.appOrigin, inquiryId: input.inquiryId }));
  } catch (e) {
    console.error(`1:1 문의 접수 운영자 메일을 보내지 못했다: ${e instanceof MailError ? e.code : "config_or_unknown"}`);
  }
}
