"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import { DIFFERENCE_DEADLINE_DAYS } from "@/entities/payment/config/difference-deadline";
import { PARCEL_TIER_GUIDE, personalIntakeNotice } from "@/entities/parcel/model/size-tier";
import { PRICED_TIERS, type PublicPriceTable } from "@/entities/payment/model/price-table";
import { INQUIRY_PAGE_PATH } from "@/shared/config/inquiry-page";
import { PROMISE } from "@/shared/config/site-copy";
import { SITE_INFO } from "@/shared/config/site-info";
import s from "./support.module.css";

// 고객센터. 시안: docs/design/mockups/part7-v4-20261101/index.html 「문의」 바꾼 뒤(design-rules 36절) · 그 전 배치 part7-2026-10-22/support.html(28절, UX 명세 docs/ux/pages/support.md)
// 머리 → 자주 묻는 질문(탭 줄 880, 펼친 답 680) → 1:1 문의(화면 폭 하늘 띠 안 680 한 기둥) → 연락처 사실 한 줄.
// 1:1 문의: 2026-12-13 양식·「내 문의」를 문의 전용 화면 /support/inquiry 로 옮겼다(UX 명세 support-inquiry, req-fankkuk-20261213-1).
// 이 띠에는 제목·안내 한 줄·「1:1 문의하기」 버튼 하나만 남는다(로그인 전·후·제한 모두 같다).
// 옛 위치(#inquiry-title·#mine-title — 이미 나간 메일, 검수받은 알림톡 버튼)로 열리면 문의 화면으로 바꿔치기한다.
// 요금 답변의 숫자는 결제와 같은 DB 요금표(서버 page 가 읽어 넘긴다)를, 구간 기준은 size-tier 를 읽는다.

type Faq = { q: string; a: string };

type Category = { id: string; label: string; faqs: readonly Faq[] };

function feeAnswer(prices: PublicPriceTable): string {
  return `상자별 요금 · 크리에이터에게 보내는 배송비·검수비·서비스료 포함\n${PRICED_TIERS.map(
    (t) => `• ${PARCEL_TIER_GUIDE[t].name}: ${prices[t].priceKrw.toLocaleString("ko-KR")}원 · ${PARCEL_TIER_GUIDE[t].rule}`,
  ).join("\n")}`;
}

const categoriesFor = (prices: PublicPriceTable): readonly Category[] => [
  {
    id: "gift",
    label: "선물 보내기",
    faqs: [
      {
        q: "선물은 어떻게 보내나요?",
        a: "크리에이터를 선택하고 ‘선물 보내기’에서 상자 크기를 골라 결제해 주세요.\n결제 후 상자별 팬꾹 주소가 발급됩니다. 승인 후 주소를 확인할 수 있으며, 승인 전에는 ‘먼저 보내기’로 주소를 확인해 상자를 보낼 수 있습니다.",
      },
      {
        q: "크리에이터가 받지 않으면 어떻게 되나요?",
        a: `크리에이터가 거절하거나 결제 후 ${APPROVAL_DEADLINE_DAYS}일 이내에 승인하지 않은 선물은 배송하지 않습니다. 거절 사유는 공개하지 않습니다.\n• 사무실 도착 전·팬꾹 주소 미확인: 전액 환불\n• 사무실 도착 전·팬꾹 주소 확인: 반송 택배비를 제외한 금액 우선 환불. 이후 도착한 상자는 반송하며, 결제 후 30일 이내에 도착하지 않으면 보류한 택배비도 환불\n• 사무실 도착 후: 확인한 반송 주소로 반송하고, 반송 택배비를 제외한 금액 환불\n• 검수 불합격 상자: 환불 금액 없음`,
      },
      {
        q: "여러 상자를 한 번에 보낼 수 있나요?",
        a: "네. 한 건에 상자를 여러 개 등록할 수 있습니다. 요금은 상자별 크기·무게에 따라 적용됩니다.",
      },
    ],
  },
  {
    id: "fee",
    label: "요금",
    faqs: [
      { q: "요금은 얼마인가요?", a: feeAnswer(prices) },
      {
        q: "크기와 무게가 서로 다른 구간이면 어떻게 정해지나요?",
        a: "크기·무게 중 더 높은 요금 구간을 적용합니다. 예를 들어 세 변의 합이 80cm이고 무게가 7kg이면 중형 요금입니다.",
      },
      {
        q: "실제 상자 크기가 등록한 크기보다 크면 어떻게 되나요?",
        a: `크기·무게 실측 요금 구간이 선택한 구간보다 높으면 차액을 결제해야 합니다. ${personalIntakeNotice(DIFFERENCE_DEADLINE_DAYS)}`,
      },
    ],
  },
  {
    id: "ship",
    label: "배송",
    faqs: [
      {
        q: "선물의 배송 상황은 어디에서 확인하나요?",
        a: "‘보낸 선물’에서 선물을 선택하면 진행 상황을 확인할 수 있습니다.\n등록 → 입고 → 검수 → 출고 → 배송 중 → 수령\n크리에이터 승인 여부는 검수와 출고 사이에 별도로 표시됩니다.",
      },
      {
        q: "크리에이터에게 보낸 상자의 송장번호를 볼 수 있나요?",
        a: "크리에이터에게 보낸 상자의 송장번호는 팬에게 공개하지 않습니다. 팬이 선물 상세에 입력하는 송장번호는 팬꾹 사무실로 보내는 상자의 송장번호입니다.",
      },
      {
        q: "검수는 어떻게 진행되나요?",
        a: `팬이 보낸 상자는 원래 송장을 제거하고 겉면·추적 장치를 검사합니다. ${PROMISE.inspectionOpen}\n보낼 수 없는 물품이 있는 상자는 반송합니다. 단, 추적 장치가 확인된 상자는 보관 후 크리에이터의 신고 선택에 따라 수사기관에 인계하거나 반송합니다.\n이 경우 검수비·서비스료·반송 택배비가 차감되어 환불 금액이 없습니다.`,
      },
    ],
  },
  {
    id: "creator",
    label: "크리에이터",
    faqs: [
      {
        q: "크리에이터는 어떻게 가입하나요?",
        a: "가입 시 ‘크리에이터’를 선택하고, 마지막 단계에서 내 팬꾹을 만들면 ‘크리에이터 찾기’에 표시됩니다.\n선물을 받으려면 본인 채널 인증을 마쳐야 합니다. 가입 후 ‘지금 할 일’이나 ‘내 팬꾹 설정 > 채널 인증’에서 팬꾹 링크를 채널 소개에 올리고 인증을 요청해 주세요. 운영자가 확인하면 선물을 받을 수 있고 이름 옆에 인증 표시가 붙습니다.",
      },
      { q: "선물은 어떻게 승인하나요?", a: "승인 요청이 오면 선물마다 카카오톡으로 승인해 주세요. 한꺼번에 승인하는 기능은 없습니다." },
      { q: "특정 팬의 선물을 차단할 수 있나요?", a: "네. 승인 요청에서 팬을 차단하면 해당 팬은 새 선물을 등록할 수 없습니다. 차단 사실과 거절 사유는 팬에게 알리지 않습니다." },
    ],
  },
  {
    id: "account",
    label: "계정",
    faqs: [
      {
        q: "비밀번호를 잊었어요. 어떻게 재설정하나요?",
        a: "로그인 화면에서 「비밀번호를 잊으셨나요?」를 누르고 가입한 휴대폰 번호를 입력해 주세요. 받은 인증번호를 입력하면 그 화면에서 바로 새 비밀번호로 바꿀 수 있습니다.",
      },
      { q: "아이디를 바꿀 수 있나요?", a: "아이디는 바꿀 수 없습니다. 닉네임은 「프로필 수정」(크리에이터는 「내 팬꾹 설정」)에서, 이메일은 「계정 설정」에서 바꿀 수 있습니다." },
      { q: "휴대폰 번호는 어떻게 변경하나요?", a: "「계정 설정」의 휴대폰 번호에서 바꿀 수 있습니다. 새 번호로 받은 인증번호를 입력하고 지금 비밀번호를 입력해 주세요." },
    ],
  },
];

// 연락처는 사이트 하단과 같은 설정값(shared/config/site-info)을 읽는다. 값이 빈 칸은 그리지 않는다(design-rules 28절) —
// 점심 시간은 설정값이 없어 줄에서 뺐다.
const CONTACT: readonly (readonly [string, string])[] = (
  [
    ["운영 시간", SITE_INFO.supportHours],
    ["전화", SITE_INFO.supportPhone],
    ["이메일", SITE_INFO.supportEmail],
  ] as const
).filter(([, v]) => v.trim() !== "");

function Chevron() {
  return (
    <svg data-icon="line" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m4 7.5 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 옛 위치 조각 — 문의 칸이 이 화면에 있던 때의 주소(2026-12-13 전) */
const LEGACY_INQUIRY_HASHES: readonly string[] = ["#inquiry-title", "#mine-title"];

export function SupportPage({
  prices,
  navigate = (path) => window.location.replace(path),
}: {
  prices: PublicPriceTable;
  /** 옛 위치에서 문의 화면으로 보낼 때 — 뒤로 가기에 고객센터가 끼지 않게 바꿔치기(시험은 가짜를 넣는다) */
  navigate?: (path: string) => void;
}) {
  const categories = categoriesFor(prices);
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // 주소의 # 뒤는 서버에 오지 않으므로 브라우저에서 본다
  useEffect(() => {
    if (LEGACY_INQUIRY_HASHES.includes(window.location.hash)) navigate(INQUIRY_PAGE_PATH);
  }, [navigate]);

  // 화살표로 옆 탭을 고르고 포커스도 옮긴다(시안 site.js 와 같은 동작).
  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = (i + step + categories.length) % categories.length;
    setSelected(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <main id="main" className={s.page}>
      <section className={s.head} aria-labelledby="page-title">
        <div className="pub-inner">
          <header className="page-head">
            <div className="ph-row">
              <h1 className="ph-title" id="page-title">
                고객센터
              </h1>
            </div>
            <p className="ph-desc">자주 묻는 질문에서 궁금한 내용을 확인해 보세요. 원하는 답변을 찾지 못했다면 1:1 문의를 남겨 주세요.</p>
          </header>
        </div>
      </section>

      <section className={s.sec} aria-labelledby="faq-title">
        <div className="pub-inner">
          <div className="sec-head">
            <h2 id="faq-title">자주 묻는 질문</h2>
          </div>
          <div className={`tabs ${s.tabs}`} role="tablist" aria-label="질문 분류">
            {categories.map((c, i) => (
              <button
                key={c.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                className="tab"
                type="button"
                role="tab"
                id={`t-${c.id}`}
                aria-controls={`p-${c.id}`}
                aria-selected={i === selected}
                tabIndex={i === selected ? 0 : -1}
                onClick={() => setSelected(i)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
              >
                {c.label}
              </button>
            ))}
          </div>
          {categories.map((c, i) => (
            <div
              key={c.id}
              className="acc"
              role="tabpanel"
              id={`p-${c.id}`}
              aria-labelledby={`t-${c.id}`}
              hidden={i !== selected}
            >
              {c.faqs.map((f, j) => (
                <details key={f.q} name={`support-faq-${c.id}`} open={j === 0} data-start-open={j === 0 ? "" : undefined}>
                  <summary>
                    <span className="q">
                      <b>{f.q}</b>
                    </span>
                    <Chevron />
                  </summary>
                  <div className="ans">
                    <p style={{ whiteSpace: "pre-line" }}>{f.a}</p>
                  </div>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* id 는 옛 위치(inquiry-title)와 다르게 — 옛 주소는 이 띠가 아니라 문의 화면으로 간다 */}
      <section className={s.band} aria-labelledby="support-inquiry-title">
        <div className="pub-inner">
          <div className={s.col}>
            <div className="sec-head">
              <h2 id="support-inquiry-title">1:1 문의</h2>
              <p className="t-lead t-desc">문의는 접수 순서대로 답변합니다.</p>
            </div>
            <Link className="btn btn--block" href={INQUIRY_PAGE_PATH}>
              1:1 문의하기
            </Link>
          </div>
        </div>
      </section>

      <section className={s.sec} aria-labelledby="contact-title">
        <div className="pub-inner">
          <div className="sec-head">
            <h2 id="contact-title">운영 시간 및 연락처</h2>
          </div>
          <dl className={s.fact}>
            {CONTACT.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
