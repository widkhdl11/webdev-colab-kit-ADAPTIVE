import { renderMailHtml, renderMailText, type MailContent } from "@/shared/api/mail/layout";
import type { OutgoingMail } from "@/shared/api/mail/send";
import { mailFooterLines } from "@/shared/config/mail-footer";

// 이메일 변경 안내(my-account INV-A7, 2026-12-03 — 확인 절차를 없애 새 주소는 저장하면 바로 쓰인다).
// 예전 주소로 한 통 보내 본인이 바꾸지 않았으면 알아채게 한다. 새 주소는 적지 않는다 — 예전 주소의 주인이 다른 사람일 수 있다.
// 본문에는 닉네임만 — 휴대폰 번호·주소·선물 내용은 넣지 않는다(INV-A8). 이 주소로는 앞으로 메일이 가지 않으니 알림 설정 줄은 뺀다.
// 이메일을 바꾸는 화면은 팬 계정 설정뿐이다(크리에이터 설정에는 이메일 칸이 없다).

export type EmailChangedMailInput = { to: string; nickname: string; appOrigin: string };

export function buildEmailChangedMail({ to, nickname, appOrigin }: EmailChangedMailInput): OutgoingMail {
  // 공통 양식(shared/api/mail/layout — 2026-12-05 사용자 「메일도 해」). 누를 곳이 없는 안내라 버튼이 없다 — 회신하라는 작은 안내뿐
  const mail: MailContent = {
    preheader: "본인이 변경하지 않았다면 이 메일에 회신해 주세요.",
    greeting: `안녕하세요, ${nickname}님.`,
    heading: "계정에 등록된 이메일 주소가 변경되었습니다",
    body: ["앞으로 팬꾹에서 보내는 메일은 새 이메일 주소로 발송됩니다."],
    notes: ["본인이 변경하지 않았다면 이 메일에 회신해 주세요."],
    footer: mailFooterLines(appOrigin, "fan", { settings: false }),
  };
  return { to, subject: "[팬꾹] 계정 이메일 변경 안내", text: renderMailText(mail), html: renderMailHtml(mail, { assetOrigin: appOrigin }) };
}
