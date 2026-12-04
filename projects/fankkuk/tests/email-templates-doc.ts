import { isMustDeliver, NOTIFICATION_KINDS } from "@/entities/notification/model/delivery-policy";
import { kindLabel } from "@/entities/notification/api/read-notification-failures";
import { buildEmailChangedMail } from "@/features/account-edit/lib/email-changed-mail";
import { buildVerificationRequestMail } from "@/features/creator-verify/lib/verification-request-mail";
import { buildInquiryReceivedMail } from "@/features/inquiry-submit/lib/inquiry-received-mail";
import { buildNotificationBody, type NotificationBodyInput } from "@/features/notification-dispatch/lib/notification-body";
import { buildSignupMail } from "@/features/signup/lib/signup-mail";

// 이메일 문구 모음(docs/copy/email-templates.md)을 앱 코드로 만든다 — 메일 문구의 정본은 코드이고, 문서는 코드를 실제로 돌린 결과의 사본이다.
// 쓰는 곳 둘: 문서 다시 뽑기(scripts/email-templates-doc.mjs, npm run copy:emails) · 문서가 코드와 같은지 보는 시험(email-templates-doc.test.ts).
// 알림톡은 거꾸로 문서가 정본이고 alimtalk-body.test.ts 가 같은 일을 한다(알림톡은 검수받은 본문과 글자까지 같아야 나가서).

export const EMAIL_TEMPLATES_DOC_PATH = "docs/copy/email-templates.md";

const ORIGIN = "https://fankkuk.com";
const SAMPLE_TO = "member@example.com";

function input(kind: NotificationBodyInput["kind"], over: Partial<NotificationBodyInput> = {}): NotificationBodyInput {
  const approval = kind === "approval_request" || kind === "approval_reminder";
  return {
    kind,
    round: 1,
    nickname: "하루",
    orderNo: "FC-7K3M9",
    appOrigin: ORIGIN,
    waitingCount: approval ? 3 : null,
    daysLeft: kind === "approval_reminder" ? 2 : null,
    itemCount: kind === "status_digest" ? 4 : null,
    recipientIsCreator: false,
    undeliveredReason: kind === "gift_undelivered" ? "declined" : null,
    senderName: kind === "revgift_offer" || kind === "gift_reply" ? "모모" : approval ? "별빛" : null,
    senderCount: approval ? 1 : null,
    disposeDueAt: kind === "return_address_reminder" ? "2026-11-16T03:00:00Z" : null,
    mustDeliver: isMustDeliver(kind),
    ...over,
  };
}

/** 같은 종류에서 문구가 갈리는 경우 — [제목 뒤에 붙일 말, 바꿀 값] */
function variantsOf(kind: NotificationBodyInput["kind"]): [string, Partial<NotificationBodyInput>][] {
  if (kind === "approval_request") return [["", {}], [" — 보낸 팬 여럿", { senderCount: 3 }]];
  if (kind === "approval_reminder") return [[" — 3일째", {}], [" — 6일째", { round: 2 }]];
  if (kind === "gift_undelivered") return [["", {}], [" — 7일 반려", { undeliveredReason: "expired" }]];
  if (kind === "status_digest") return [["", {}], [" — 받는 사람이 크리에이터", { recipientIsCreator: true }]];
  return [["", {}]];
}

const block = (title: string, m: { subject: string; text: string }) => `### ${title}\n\n- 제목: ${m.subject}\n\n\`\`\`\n${m.text}\n\`\`\`\n`;

const HEAD = `# 이메일 문구 모음

> **이 문서는 코드에서 뽑은 사본이다 — 손으로 고치지 않는다.** 실제로 나가는 문구의 정본은 아래 코드이고, 이 문서는 한눈에 보고 고칠 곳을 고르기 위한 것이다.
> 메일 문구를 고친 뒤 \`npm run copy:emails\` 로 이 문서를 다시 뽑는다. 문서와 코드가 다르면 시험(\`tests/email-templates-doc.test.ts\`)이 실패한다.
>
> - 가입 환영 메일: \`src/features/signup/lib/signup-mail.ts\`
> - 이메일 변경 안내(예전 주소로): \`src/features/account-edit/lib/email-changed-mail.ts\`
> - 메일 끝 안내(알림 설정·1:1 문의 링크): \`src/shared/config/mail-footer.ts\`
> - 채널 인증 요청 알림(운영자에게): \`src/features/creator-verify/lib/verification-request-mail.ts\` (creator-verification INV-V25 — 받는 주소는 사이트 정보의 고객센터 이메일)
> - 1:1 문의 접수 알림(운영자에게): \`src/features/inquiry-submit/lib/inquiry-received-mail.ts\` (admin-console INV-K20 — 닉네임·관리자 화면 주소만, 문의 내용은 넣지 않는다)
> - 알림 메일 전부: \`src/features/notification-dispatch/lib/notification-body.ts\` (알림톡과 같은 틀 — notifications INV-N1, 알림톡 문구는 \`alimtalk-templates.md\`)
>
> 메일은 텍스트판과 HTML판을 함께 보낸다(\`src/shared/api/mail/compose.ts\`). 이 문서는 텍스트판이고, HTML판은 같은 내용에서 링크 이름(「선물 보기」「계정 설정」「1:1 문의」 등)이 눌리는 링크가 되고 그 아래 주소 줄이 빠진다. 보내는 사람·답장 주소는 \`src/shared/api/mail/config.ts\`.
> 예시 값: 받는 사람 닉네임 하루 · 주문번호 FC-7K3M9 · 보낸 팬 별빛 · 보낸 크리에이터 모모 · 승인 대기 3건 · 남은 날 2 · 하루 묶음 4건.
> 배송 중(\`in_transit\`)·수령(\`delivered\`) 알림은 아직 보내는 경로가 없어 본문이 없다.

## 계정 메일

`;

export function renderEmailTemplatesDoc(): string {
  const account = [
    block("가입 환영 메일 — 팬", buildSignupMail({ to: SAMPLE_TO, nickname: "하루", role: "fan", appOrigin: ORIGIN })),
    block("가입 환영 메일 — 크리에이터(채널 만들기 전이라 닉네임 없음)", buildSignupMail({ to: SAMPLE_TO, nickname: null, role: "creator", appOrigin: ORIGIN })),
    block("이메일 변경 안내 — 예전 주소로", buildEmailChangedMail({ to: SAMPLE_TO, nickname: "하루", appOrigin: ORIGIN })),
  ];
  const operator = [
    block(
      "채널 인증 요청 알림 — 운영자에게",
      buildVerificationRequestMail({ nickname: "하루", appOrigin: ORIGIN, applicationId: "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f" }),
    ),
    block("1:1 문의 접수 알림 — 운영자에게", buildInquiryReceivedMail({ nickname: "별빛", appOrigin: ORIGIN, inquiryId: "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f" })),
  ];
  const notifications: string[] = [];
  for (const kind of NOTIFICATION_KINDS) {
    if (kind === "in_transit" || kind === "delivered") continue;
    for (const [suffix, over] of variantsOf(kind)) {
      const m = buildNotificationBody(input(kind, over));
      notifications.push(block(`${kindLabel(kind, 1).replace(/ \(.*\)$/, "")} \`${kind}\`${suffix}${isMustDeliver(kind) ? " (꼭 가는 알림)" : ""}`, m));
    }
  }
  return `${HEAD}${account.join("\n")}\n## 운영자 메일\n\n${operator.join("\n")}\n## 알림 메일\n\n「꼭 가는 알림」은 받는 사람이 알림을 꺼도 가는 종류다 — 다만 이메일을 끈 사람에게는 메일로 가지 않는다(notifications INV-N6, 2026-12-03). 메일 문구는 같다.\n\n${notifications.join("\n")}`;
}
