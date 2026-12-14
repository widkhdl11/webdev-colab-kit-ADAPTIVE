import { isMustDeliver, isRetiredKind, NOTIFICATION_KINDS } from "@/entities/notification/model/delivery-policy";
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

function input(kind: NotificationBodyInput["kind"], over: Partial<NotificationBodyInput> = {}, nickname = "하루", appOrigin = ORIGIN): NotificationBodyInput {
  const approval = kind === "approval_request" || kind === "approval_reminder";
  return {
    kind,
    round: 1,
    nickname,
    orderNo: "FC-7K3M9",
    appOrigin,
    waitingCount: approval ? 3 : null,
    daysLeft: kind === "approval_reminder" ? 2 : null,
    itemCount: kind === "status_digest" ? 4 : null,
    // 출고(INV-NB6 ③)는 이번 발송 묶음의 상자 수와 결제 전체 상자 수 — 꺼낼 때 DB 가 정한 값
    boxCount: kind === "shipped" ? 2 : null,
    totalBoxCount: kind === "shipped" ? 3 : null,
    recipientIsCreator: false,
    undeliveredReason: kind === "gift_undelivered" ? "declined" : null,
    senderName: kind === "revgift_offer" || kind === "gift_reply" || kind === "gift_approved" ? "모모" : approval ? "별빛" : null,
    senderCount: approval ? 1 : null,
    disposeDueAt: kind === "return_address_reminder" ? "2026-11-16T03:00:00Z" : null,
    amountKrw: kind === "difference_due" ? 12000 : kind === "revgift_box_invoice" ? 48600 : null,
    dueAt: kind === "difference_due" || kind === "payment_done" || kind === "revgift_box_invoice" ? "2026-11-20T03:00:00Z" : null,
    mustDeliver: isMustDeliver(kind),
    ...over,
  };
}

/** 같은 종류에서 문구가 갈리는 경우 — [제목 뒤에 붙일 말, 이름 뒤에 붙일 말, 바꿀 값] */
function variantsOf(kind: NotificationBodyInput["kind"]): [string, string, Partial<NotificationBodyInput>][] {
  if (kind === "approval_request") return [["", "", {}], [" — 보낸 팬 여럿", "-many", { senderCount: 3 }]];
  if (kind === "approval_reminder") return [[" — 3일째", "", {}], [" — 6일째", "-day6", { round: 2 }]];
  if (kind === "gift_undelivered") return [["", "", {}], [" — 7일 반려", "-expired", { undeliveredReason: "expired" }]];
  // 하루 묶음은 2026-12-11 부터 「한 번에 받기」를 켠 크리에이터만 받는다(notification-batching INV-NB5 ②)
  if (kind === "status_digest") return [["", "", { recipientIsCreator: true }]];
  if (kind === "inquiry_reply") return [["", "", {}], [" — 받는 사람이 크리에이터", "-creator", { recipientIsCreator: true }]];
  if (kind === "shipped")
    return [
      ["", "", {}],
      [" — 역조공을 보낸 크리에이터", "-creator", { orderNo: null, recipientIsCreator: true }],
      [" — 발송 묶음 전에 생긴 줄(상자 수 없음)", "-legacy", { boxCount: null, totalBoxCount: null }],
    ];
  return [["", "", {}]];
}

/** 메일 한 통의 보기 — 문서(이 파일)·미리보기(scripts/email-preview.mjs)·시험 발송(scripts/email-layout-send-test.mjs)이 같은 목록을 쓴다 */
export type EmailSample = { key: string; group: "account" | "operator" | "notification"; title: string; subject: string; text: string; html: string };

/** 보기에 담을 칸만 — 메일 함수는 HTML판이 없어도 되는 공용 메일 타입을 돌려주지만, 지금 메일은 모두 HTML판이 있다(없으면 여기서 멈춘다) */
function view(m: { subject: string; text: string; html?: string }): Pick<EmailSample, "subject" | "text" | "html"> {
  if (!m.html) throw new Error(`HTML판이 없는 메일: ${m.subject}`);
  return { subject: m.subject, text: m.text, html: m.html };
}

/** 지금 코드가 보내는 메일을 예시 값으로 전부 만든다. 닉네임·사이트 주소만 바꿀 수 있다(시험 발송은 받는 사람이 알아볼 닉네임으로) */
export function emailSamples(opts: { nickname?: string; appOrigin?: string } = {}): EmailSample[] {
  const nickname = opts.nickname ?? "하루";
  const appOrigin = opts.appOrigin ?? ORIGIN;
  const out: EmailSample[] = [
    { key: "welcome", group: "account", title: "가입 환영 메일 — 팬", ...view(buildSignupMail({ to: SAMPLE_TO, nickname, role: "fan", appOrigin })) },
    {
      key: "welcome-creator",
      group: "account",
      title: "가입 환영 메일 — 크리에이터(채널 만들기 전이라 닉네임 없음)",
      ...view(buildSignupMail({ to: SAMPLE_TO, nickname: null, role: "creator", appOrigin })),
    },
    { key: "email-changed", group: "account", title: "이메일 변경 안내 — 예전 주소로", ...view(buildEmailChangedMail({ to: SAMPLE_TO, nickname, appOrigin })) },
    {
      key: "verification-request",
      group: "operator",
      title: "채널 인증 요청 알림 — 운영자에게",
      ...view(buildVerificationRequestMail({ nickname, appOrigin, applicationId: "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f" })),
    },
    {
      key: "inquiry-received",
      group: "operator",
      title: "1:1 문의 접수 알림 — 운영자에게",
      ...view(buildInquiryReceivedMail({ nickname: "별빛", appOrigin, inquiryId: "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f" })),
    },
  ];
  for (const kind of NOTIFICATION_KINDS) {
    if (kind === "in_transit" || kind === "delivered") continue;
    // 2026-12-09 알림을 끈 종류 — 새 줄이 생기지 않는다(notifications INV-N3·N14). 그 전에 생긴 줄을 보내려고 본문은 코드에 남아 있다
    if (isRetiredKind(kind)) continue;
    for (const [suffix, keySuffix, over] of variantsOf(kind)) {
      const m = buildNotificationBody(input(kind, over, nickname, appOrigin));
      const title = `${kindLabel(kind, 1).replace(/ \(.*\)$/, "")} \`${kind}\`${suffix}${isMustDeliver(kind) ? " (꼭 가는 알림)" : ""}`;
      out.push({ key: `${kind}${keySuffix}`, group: "notification", title, subject: m.subject, text: m.text, html: m.html });
    }
  }
  return out;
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
> 메일은 텍스트판과 HTML판을 함께 보낸다. 회원에게 가는 메일(계정 메일·알림 메일)은 공통 양식(\`src/shared/api/mail/layout.ts\`, design-rules 52절)이다 — 인사 · 큰 제목 · 설명 · 정보 줄(주문번호·승인 대기 건수) · 버튼 · 작은 안내 · 끝 줄 순서이고, HTML판에서는 버튼과 링크 이름(「계정 설정」「1:1 문의」)이 눌리는 링크가 되고 그 아래 주소 줄이 빠진다. 받은편지함 미리보기 한 줄은 HTML판에만 있다(\`node scripts/email-preview.mjs\` 로 만드는 미리보기 화면에 나온다). 운영자 메일은 짧은 사실 문장 그대로다(\`src/shared/api/mail/compose.ts\`). 이 문서는 텍스트판이다. 보내는 사람·답장 주소는 \`src/shared/api/mail/config.ts\`.
> 예시 값: 받는 사람 닉네임 하루 · 주문번호 FC-7K3M9 · 보낸 팬 별빛 · 보낸(승인한) 크리에이터 모모 · 승인 대기 3건 · 남은 날 2 · 하루 묶음 4건 · 추가 금액 12,000원 · 결제 기한 11월 20일.
> 배송 중(\`in_transit\`)·수령(\`delivered\`) 알림은 아직 보내는 경로가 없어 본문이 없다.
> 입고(\`arrived\`)·검수 끝(\`inspected\`)·상자 도착(\`box_arrived\`)·받았다고 확인(\`gift_received\`) 알림은 2026-12-09 껐다(notifications INV-N3·N14) — 새로 나가지 않아 이 문서에서 뺐다.

## 계정 메일

`;

export function renderEmailTemplatesDoc(): string {
  const samples = emailSamples();
  const of = (group: EmailSample["group"]) => samples.filter((m) => m.group === group).map((m) => block(m.title, m));
  const [account, operator, notifications] = [of("account"), of("operator"), of("notification")];
  return `${HEAD}${account.join("\n")}\n## 운영자 메일\n\n${operator.join("\n")}\n## 알림 메일\n\n「꼭 가는 알림」은 회원이 알림 설정으로 막을 수 없는 종류다 — 끌 수 없는 알림과 항상 가는 알림(notification-preferences INV-NP2, 2026-12-11). 받는 방법이 이메일 알림이거나, 그 종류의 알림톡 템플릿이 아직 없으면 메일로 간다. 메일 문구는 같다.\n\n${notifications.join("\n")}`;
}
