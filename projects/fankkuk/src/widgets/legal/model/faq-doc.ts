import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import { DIFFERENCE_DEADLINE_DAYS } from "@/entities/payment/config/difference-deadline";
import { INTAKE_LIMIT_TEXT, PARCEL_TIER_GUIDE } from "@/entities/parcel/model/size-tier";
import { PRICED_TIERS, type PublicPriceTable } from "@/entities/payment/model/price-table";
import type { PublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { CHOSEN_TIERS, TIER_NAME } from "@/entities/revgift-box/model/box-tiers";
import { PROMISE } from "@/shared/config/site-copy";
import { orBlank, SITE_INFO } from "@/shared/config/site-info";
import { blocksText } from "./doc-nav";
import type { LegalBlock } from "./legal-doc";

// 자주 묻는 질문(/faq). 답의 사실은 terms-doc·privacy-doc 과 같은 근거(specs payment·decline-block·reverse-gift·inbound-address-code)를 따른다.
// 요금 숫자는 page 가 읽어 넘긴 공개 요금표. 설계 문서에 없는 기간이 생기면 toCheck 로 둔다.
// 답의 모양(요금 카드 · 경우 | 결과 줄 · 주의 판)은 시안 faq-20261112(2026-11-12 사용자 「지금 판」)대로 — 글자는 그대로 두고 모양만 나눴다.

export type FaqItem = {
  /** 질문 고정 주소(#id, 원칙 ⑤) — 질문 문장이 바뀌어도 주소가 그대로이게 문장에서 만들지 않고 직접 적는다 */
  id: string;
  q: string;
  /** 답 글자 — 검색이 읽는다. blocks 가 있는 답은 blocks 에서 만든다(둘이 갈라지지 않게) */
  a: string;
  /** 모양이 있는 답(요금 카드 · 경우 줄 · 주의 판). 없으면 a 를 줄마다 문단으로 */
  blocks?: readonly LegalBlock[];
  /** 굵게 강조할 말(design-prompt 3-8) */
  strong?: readonly string[];
  /** 분류 칩 이름(원칙 ②) */
  tags?: readonly string[];
  /** 「주요」 배지(원칙 ③) */
  frequent?: true;
};

export type FaqDoc = {
  summary: readonly [string, string, string];
  items: readonly FaqItem[];
  /** 요약 줄마다 이어지는 질문 id — summary 와 같은 길이 */
  summaryLinks?: readonly string[];
  /** 분류 칩 순서 — 없으면 질문에 처음 나온 차례 */
  tagOrder?: readonly string[];
  /** 최종 수정일 「YYYY-MM-DD」 */
  updated?: string;
};

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

/** 모양이 있는 답 — 검색 글자(a)는 blocks 에서 만든다 */
const shaped = (blocks: readonly LegalBlock[]) => ({ a: blocksText(blocks), blocks });

// send: 「팬에게 보내기」 공개 요금(설정값) — 이용약관 제12조·크리에이터 이용 안내와 같은 값
export function faqDoc(prices: PublicPriceTable, send: PublicSendPrices): FaqDoc {
  const sendFees = CHOSEN_TIERS.map((t) => `${TIER_NAME[t]} ${won(send.fees[t])}`).join(", ");
  return {
    summary: [
      "상자별 요금 적용 · 크리에이터에게 보내는 배송비·검수비·서비스료 포함",
      PROMISE.approval,
      "더 궁금한 점이 있다면 고객센터에 1:1 문의를 남겨 주세요.",
    ],
    // 요약 → 요금 · 받지 않으면 · 문의(시안 faq-20261112)
    summaryLinks: ["fee", "decline", "contact"],
    items: [
      {
        id: "fee",
        q: "요금은 얼마인가요?",
        ...shaped([
          { kind: "text", text: "상자별 요금 · 크리에이터에게 보내는 배송비·검수비·서비스료 포함" },
          {
            kind: "tiers",
            items: PRICED_TIERS.map((t) => ({ name: PARCEL_TIER_GUIDE[t].name, rule: PARCEL_TIER_GUIDE[t].rule, price: won(prices[t].priceKrw) })),
          },
          { kind: "text", text: `크기·무게 중 더 높은 요금 구간을 적용합니다. 접수 한도는 ${INTAKE_LIMIT_TEXT}입니다.` },
        ]),
      },
      {
        id: "delivery-time",
        q: "크리에이터에게 도착하기까지 얼마나 걸리나요?",
        a: `크리에이터의 승인과 검수가 모두 끝난 상자만 출고합니다. 승인과 검수가 모두 끝난 날부터 3영업일 안에 출고하고, 출고 뒤 도착까지는 보통 1~2일 걸립니다. 진행 상황은 선물 상세에서 볼 수 있습니다.`,
      },
      {
        id: "decline",
        q: "크리에이터가 받지 않으면 어떻게 되나요?",
        ...shaped([
          {
            kind: "text",
            text: `크리에이터가 거절하거나 결제 후 ${APPROVAL_DEADLINE_DAYS}일 이내에 승인하지 않으면 선물은 배송하지 않습니다. 거절 사유는 공개하지 않습니다.`,
          },
          {
            kind: "cases",
            items: [
              ["사무실 도착 전·팬꾹 주소 미표시", "전액 환불", "full"],
              ["사무실 도착 전·팬꾹 주소 표시", "반송 택배비를 제외한 금액 우선 환불. 결제 후 30일 이내 도착하면 반송하며 추가 환불은 없음. 30일이 지나도 도착하지 않으면 보류한 택배비까지 환불"],
              ["사무실 도착 후", "확인한 반송 주소로 보내고, 상자별 결제 금액에서 반송 택배비를 제외해 환불"],
              ["검수 불합격 상자", "환불 금액 없음", "none"],
            ],
          },
        ]),
      },
      {
        id: "creator-waybill",
        q: "크리에이터에게 보낸 상자의 송장번호를 볼 수 있나요?",
        a: "크리에이터에게 배송하는 상자의 송장번호는 공개하지 않습니다. 배송 조회 시 크리에이터 배송지 일부가 노출될 수 있기 때문입니다.\n팬이 선물 상세에 입력하는 번호는 팬꾹으로 보내는 상자의 송장번호입니다.",
      },
      {
        id: "address-per-box",
        q: "팬꾹 주소가 상자마다 다른 이유는 무엇인가요?",
        a: "팬꾹 사무실 주소 끝에 상자별 6자리를 붙여 각 상자를 구분하기 때문입니다. 팬꾹은 이 6자리로 선물과 상자를 확인합니다. 상자마다 안내된 주소를 끝 6자리까지 모두 입력해 주세요.",
      },
      {
        id: "sent-without-address",
        q: "팬꾹 주소 끝 6자리를 빠뜨렸어요. 어떻게 하나요?",
        strong: ["착불 반송"],
        ...shaped([
          { kind: "text", text: "송장에 팬꾹 닉네임을 적었는지에 따라 확인 방법이 다릅니다." },
          {
            kind: "cases",
            items: [
              ["닉네임 있음", "선물 상세의 ‘주소 끝 6자리 없이 보낸 상자 찾기’에 택배사와 송장번호 입력"],
              ["닉네임 없음", "‘물품 보관소 > 내 물품 확인’에서 송장번호와 택배사로 확인 요청. 팬꾹에서 확인 후 해당 선물에 연결"],
              ["송장번호를 모름", "1:1 문의로 보낸 사람의 이름·주소·전화번호와 내용물 전달. 팬꾹에서 전화번호 뒤 4자리로 상자를 찾고 원래 송장과 대조한 뒤 연결"],
            ],
          },
          { kind: "warn", text: "사무실 도착 후 30일 이내에 선물과 연결되지 않은 상자는 원래 송장의 보낸 사람 주소로 착불 반송합니다." },
        ]),
      },
      {
        id: "creator-approve",
        q: "크리에이터는 선물을 어떻게 승인하나요?",
        a: `승인 요청이 오면 선물마다 카카오톡 인증서로 서명해 승인해 주세요. 한꺼번에 승인하는 기능은 없습니다. 결제가 끝난 때부터 ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않으면 기한이 지나 받지 않은 선물로 처리됩니다.`,
      },
      {
        id: "size-difference",
        q: "실제 상자 크기가 등록한 크기보다 크면 어떻게 되나요?",
        a: `실측 요금 구간이 선택한 구간을 초과하면 차액을 결제해야 합니다. 차액을 결제하기 전에는 출고하지 않습니다. 검수가 끝난 때부터 ${DIFFERENCE_DEADLINE_DAYS}일 안에 결제하지 않으면 상자를 돌려보내며, 이때는 검수 기준에 맞지 않는 상자와 마찬가지로 환불 금액이 없습니다.`,
      },
      {
        id: "revgift-fee",
        q: "팬에게 보내기 요금은 얼마인가요?",
        a: [
          "크리에이터가 결제합니다. 팬꾹이 도착한 선물을 하나씩 잰 뒤 명세서를 만들면, 그 금액을 한 번 결제합니다. 받는 팬은 결제하지 않습니다.",
          `팬마다 상자 크기별 택배비(${sendFees})와 서비스료 ${won(send.serviceFeeKrw)}이 붙습니다.`,
          `받을 주소가 제주면 ${won(send.surcharge.jeju)}, 도서 지역이면 ${won(send.surcharge.island)}을 더합니다. 대형을 넘는 선물은 개인접수로 우체국 실비를 청구합니다.`,
        ].join("\n"),
      },
      {
        id: "refund-timing",
        q: "환불은 언제 처리되나요?",
        a: `환불 금액은 진행 상태에 따라 산정하며 ‘선물 상세 > 결제 내역’에서 확인할 수 있습니다.\n결제 수단별 환불 반영 기간: 신용·체크카드는 카드사에 따라 영업일 기준 3~7일, 계좌이체는 보통 취소한 날, 간편결제는 연결한 카드·계좌의 기준을 따릅니다.\n출고 후에는 환불 금액이 없습니다.`,
      },
      {
        id: "contact",
        q: "문의는 어디에 남기면 되나요?",
        a: `고객센터에 1:1 문의를 남겨 주세요. 이메일(${orBlank(SITE_INFO.supportEmail)})로도 문의할 수 있습니다.`,
      },
    ],
  };
}
