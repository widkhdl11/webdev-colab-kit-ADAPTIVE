import { mailHtml, mailText, type MailLine } from "@/shared/api/mail/compose";
import type { OutgoingMail } from "@/shared/api/mail/send";
import { mailFooterLines, type MailAudience } from "@/shared/config/mail-footer";

// 가입 환영 메일(signup INV-U7, 2026-12-03 — 이메일 확인 절차를 없앴다. 적은 이메일은 바로 알림에 쓰인다).
// 본문에는 닉네임만 넣는다 — 휴대폰 번호·주소·선물 내용·로그인 아이디는 넣지 않는다(INV-A8 과 같다).
// 채널을 만들기 전 크리에이터는 닉네임이 없다(INV-U21) — 이름 없이 인사한다.
// 남이 적은 주소로 갈 수 있는 메일이라, 본인이 가입하지 않았으면 회신해 달라는 안내를 둔다(답장 주소는 고객센터).
// 끝 줄: 이메일 알림을 끄는 곳(계정 설정)과 1:1 문의.

export type SignupMailInput = { to: string; nickname: string | null; role: MailAudience; appOrigin: string };

export function buildSignupMail({ to, nickname, role, appOrigin }: SignupMailInput): OutgoingMail {
  const lines: MailLine[] = [
    nickname ? `안녕하세요, ${nickname}님.` : "안녕하세요.",
    "팬꾹에 가입해 주셔서 감사합니다.",
    "",
    "앞으로 선물 소식은 카카오톡과 이 메일로 함께 알려 드립니다.",
    "",
    { text: "팬꾹 바로가기", href: appOrigin },
    "",
    "본인이 가입하지 않았다면 이 메일에 회신해 주세요.",
    "",
    ...mailFooterLines(appOrigin, role),
  ];
  return { to, subject: "[팬꾹] 가입을 환영합니다", text: mailText(lines), html: mailHtml(lines) };
}
