// 메일 끝 안내(2026-12-03 사용자 지시) — 가입 환영·이메일 변경 안내·알림 메일이 모두 이 줄들로 끝난다.
// 이메일은 보조 수단이라 끄는 길을 늘 적는다 — 계정 설정 페이지로 보낸다(로그인 없이 바로 끄는 링크는 쓰지 않기로 했다).
// 마지막은 1:1 문의 링크. 주소의 정본은 화면 쪽 상수(FAN_ACCOUNT_SETTINGS · CREATOR_ACCOUNT)이고, 같은 값인지는 시험이 본다
// (shared 는 entities 를 불러올 수 없어 값을 여기 다시 적는다).
// 줄은 링크 조각으로 돌려준다 — HTML판에서는 「계정 설정」「1:1 문의」가 눌리는 링크, 텍스트판에서는 그 줄 아래 주소(shared/api/mail/compose).

import type { MailLine } from "@/shared/api/mail/compose";
import { INQUIRY_PAGE_PATH } from "@/shared/config/inquiry-page";

export type MailAudience = "fan" | "creator";

/** 이메일 알림을 켜고 끄는 곳 — 팬은 계정 설정, 크리에이터는 알림 설정 */
export const MAIL_NOTIFY_SETTINGS_PATH: Readonly<Record<MailAudience, string>> = { fan: "/me", creator: "/creator/account" };
/** 1:1 문의 화면(2026-12-13 고객센터 안 칸에서 옮김) */
export const MAIL_INQUIRY_PATH = INQUIRY_PAGE_PATH;

/** 텍스트판으로 읽었을 때의 문장 — 시험·문서 대조용 */
export const MAIL_SETTINGS_LINE = "이메일 알림은 계정 설정에서 변경할 수 있습니다.";
export const MAIL_INQUIRY_LINE = "궁금한 점은 1:1 문의로 남겨 주세요.";

/** 메일 끝 줄들. settings: false 면 알림 설정 줄을 뺀다(예전 주소로 보내는 이메일 변경 안내처럼 앞으로 메일이 가지 않는 주소). */
export function mailFooterLines(origin: string, audience: MailAudience, opts: { settings?: boolean } = {}): MailLine[] {
  const settings: MailLine[] =
    opts.settings === false ? [] : [["이메일 알림은 ", { text: "계정 설정", href: `${origin}${MAIL_NOTIFY_SETTINGS_PATH[audience]}` }, "에서 변경할 수 있습니다."], ""];
  return [...settings, ["궁금한 점은 ", { text: "1:1 문의", href: `${origin}${MAIL_INQUIRY_PATH}` }, "로 남겨 주세요."]];
}
