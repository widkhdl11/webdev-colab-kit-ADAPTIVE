import { renderMailHtml, renderMailText, type MailContent } from "@/shared/api/mail/layout";
import type { OutgoingMail } from "@/shared/api/mail/send";
import { mailFooterLines, type MailAudience } from "@/shared/config/mail-footer";

// 가입 환영 메일(signup INV-U7, 2026-12-03 — 이메일 확인 절차를 없앴다. 적은 이메일은 바로 알림에 쓰인다).
// 본문에는 닉네임만 넣는다 — 휴대폰 번호·주소·선물 내용·로그인 아이디는 넣지 않는다(INV-A8 과 같다).
// 채널을 만들기 전 크리에이터는 닉네임이 없다(INV-U21) — 이름 없이 인사한다.
// 남이 적은 주소로 갈 수 있는 메일이라, 본인이 가입하지 않았으면 회신해 달라는 안내를 둔다(답장 주소는 고객센터).
// 끝 줄: 이메일 알림을 끄는 곳(계정 설정)과 1:1 문의.

/** 사이트의 고양이 그림을 메일용으로 줄인 것(public/images/email/cat-192.png, 80×80 으로 보인다) */
const WELCOME_ILLUSTRATION = { path: "/images/email/cat-192.png", alt: "팬꾹 고양이", width: 80, height: 80 } as const;

export type SignupMailInput = { to: string; nickname: string | null; role: MailAudience; appOrigin: string };

export function buildSignupMail({ to, nickname, role, appOrigin }: SignupMailInput): OutgoingMail {
  // 공통 양식(shared/api/mail/layout — 2026-12-05 사용자 「메일도 해」로 대표 셋 승인, 시안 email-layout-20261203 「가입 환영」). 환영 메일에만 고양이 그림
  const mail: MailContent = {
    preheader: "선물 소식은 카카오톡과 이메일로 안내해 드립니다.",
    greeting: nickname ? `안녕하세요, ${nickname}님.` : "안녕하세요.",
    heading: "팬꾹에 오신 것을 환영해요",
    body: ["팬꾹에 가입해 주셔서 감사합니다.", "선물 소식은 카카오톡과 이메일로 안내해 드립니다."],
    action: { text: "팬꾹 바로가기", href: appOrigin },
    notes: ["본인이 가입하지 않았다면 이 메일에 회신해 주세요."],
    illustration: WELCOME_ILLUSTRATION,
    footer: mailFooterLines(appOrigin, role),
  };
  return { to, subject: "[팬꾹] 가입 완료 안내", text: renderMailText(mail), html: renderMailHtml(mail, { assetOrigin: appOrigin }) };
}
