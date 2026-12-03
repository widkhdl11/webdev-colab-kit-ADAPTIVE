// 메일 공통 양식의 대표 시안 셋 — 미리보기(email-preview.mjs)와 시험 발송(email-layout-send-test.mjs)이 같이 쓴다.
// 문장은 지금 운영 코드의 문장(signup-mail · notification-body)을 그대로 옮겼고, 새로 쓴 것은 큰 제목·미리보기 한 줄뿐이다.
// 확인이 끝나 각 메일 코드로 옮기면 이 파일은 지운다.

import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { mailFooterLines } = await jiti.import("../src/shared/config/mail-footer.ts");
const { APPROVAL_DEADLINE_DAYS } = await jiti.import("../src/entities/order/config/approval-deadline.ts");

const NO_DETAIL = ["선물의 자세한 내용은 메일에 포함하지 않습니다.", "로그인 후 위 링크에서 확인해 주세요."];

export function drafts(nick, ORIGIN = "https://fankkuk.com") {
  const hello = `안녕하세요, ${nick}님.`;
  return {
    welcome: {
      title: "가입 환영 — 팬",
      subject: "[팬꾹] 가입 완료 안내",
      content: {
        preheader: "선물 소식은 카카오톡과 이메일로 안내해 드립니다.",
        greeting: hello,
        heading: "팬꾹에 오신 것을 환영해요",
        body: ["팬꾹에 가입해 주셔서 감사합니다.", "선물 소식은 카카오톡과 이메일로 안내해 드립니다."],
        action: { text: "팬꾹 바로가기", href: ORIGIN },
        notes: ["본인이 가입하지 않았다면 이 메일에 회신해 주세요."],
        illustration: { path: "/images/email/cat-192.png", alt: "팬꾹 고양이", width: 80, height: 80 },
        footer: mailFooterLines(ORIGIN, "fan"),
      },
    },
    approval: {
      title: "승인 요청 — 크리에이터",
      subject: "[팬꾹] 선물 승인 요청 안내",
      content: {
        preheader: `승인 대기 총 3건 · ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않으면 자동으로 반려됩니다.`,
        greeting: hello,
        heading: "승인을 기다리는 선물이 있습니다",
        body: [
          "별빛님 외 2명이 선물을 보내기 위해 승인을 요청했습니다.",
          "선물 내용을 확인한 뒤 승인하거나 거절해 주세요.",
          `${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않은 요청은 자동으로 반려됩니다.`,
        ],
        facts: [
          { label: "승인 대기", value: "총 3건" },
        ],
        action: { text: "승인 화면 열기", href: `${ORIGIN}/creator/actions` },
        notes: NO_DETAIL,
        footer: mailFooterLines(ORIGIN, "creator"),
      },
    },
    difference: {
      title: "추가 결제 요청 — 팬",
      subject: "[팬꾹] 상자 크기에 따른 추가 결제 안내",
      content: {
        preheader: "추가 결제를 완료하면 크리에이터에게 발송합니다.",
        greeting: hello,
        heading: "추가 결제를 진행해 주세요",
        body: [
          "보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.",
          "추가 결제를 완료하면 크리에이터에게 발송합니다.",
          "7일 안에 결제하지 않으면 보내신 주소로 반송됩니다.",
        ],
        facts: [
          { label: "주문번호", value: "FC-7K3M9" },
        ],
        action: { text: "추가 결제하기", href: `${ORIGIN}/gifts/FC-7K3M9` },
        notes: NO_DETAIL,
        footer: mailFooterLines(ORIGIN, "fan"),
      },
    },
  };
}
