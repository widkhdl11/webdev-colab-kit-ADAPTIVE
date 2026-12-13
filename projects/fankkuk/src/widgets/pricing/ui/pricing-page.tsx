import Link from "next/link";
import { ArrowButton } from "@/shared/ui/arrow-button";
import type { ReactNode } from "react";
import { classifyParcel, PARCEL_TIER_GUIDE, PARCEL_TIER_LIMIT, OVERSIZE_CONDITION_TEXT, tierName } from "@/entities/parcel/model/size-tier";
import { DIFFERENCE_DEADLINE_DAYS } from "@/entities/payment/config/difference-deadline";
import { PRICED_TIERS, type PublicPriceTable } from "@/entities/payment/model/price-table";
import type { PublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { CHOSEN_TIERS, estimateKrw, TIER_NAME, TIER_RULE } from "@/entities/revgift-box/model/box-tiers";
import { formatWon } from "@/shared/lib/format/won";
import { INQUIRY_PAGE_PATH } from "@/shared/config/inquiry-page";
import { SERVICE_PERIOD } from "@/shared/config/site-copy";
import { PricingFold } from "./pricing-fold";
import s from "./pricing.module.css";

// 요금 안내(/pricing) — 시안 docs/design/mockups/pricing-editorial-20261205/ 를 옮겼다(2026-12-05 사용자 「요금 안내 페이지 시안을 참고하여 만들어봐라」).
// 기본 화면은 크리에이터에게 보내는 팬 요금, 「크리에이터 요금 안내」를 누른 사람에게만 팬에게 보내기 요금을 펼친다(시안 사용자 지시).
// 금액은 모두 page 가 DB 에서 읽어 넘긴 값이다 — 시안의 숫자를 옮겨 적지 않는다(payment INV-M1 · admin-console INV-K4 · revgift-box INV-GB13~GB17).
// 시안과 다른 곳: 주요 버튼은 시안의 새 하늘색 버튼(ArrowButton — 공개 소개 두 페이지만), 보조 버튼은 사이트 알약, 글자는 토큰 단계(최소 14),
// 상단바·하단은 공개 소개 페이지 공통(page.tsx), 시안 하단의 「공개 요금 기준일」·검토용 안내 줄은 옮기지 않았다(금액이 DB 에서 바로 온다).

const CREATE_PATH = "/creator/revgift-boxes/new";
const CREATOR_GUIDE = "/guide/creator#revgift";

// 크기와 무게 중 높은 구간을 쓴다는 예시 — 구간은 판정 함수가 정한다(경계가 바뀌어도 예시 결과가 맞다)
const EXAMPLE = { sumOfSidesCm: 95, weightKg: 7 } as const;

const PARCEL_CLASS = { small: s.parcelSmall, medium: s.parcelMedium, large: s.parcelLarge } as const;

function FanPrices({ prices }: { prices: PublicPriceTable }) {
  return (
    <>
      <div className={s.priceGrid}>
        {PRICED_TIERS.map((t) => (
          <article key={t} className={s.priceItem}>
            <div className={s.parcelStage}>
              <img className={PARCEL_CLASS[t]} src="/images/pricing/parcel.svg" alt="" width={220} height={170} />
            </div>
            <h3>{PARCEL_TIER_GUIDE[t].name}</h3>
            <p className={s.price}>
              {prices[t].priceKrw.toLocaleString("ko-KR")}
              <span>원</span>
            </p>
            <p className={s.limits}>
              세 변의 합 <strong>{PARCEL_TIER_LIMIT[t].sizeCm}cm 이하</strong>
              <br />
              무게 <strong>{PARCEL_TIER_LIMIT[t].weightKg}kg 이하</strong>
            </p>
          </article>
        ))}
      </div>
      <div className={s.included}>
        <svg data-icon="line" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="m5 12 4 4 10-10" />
        </svg>
        <p>
          크리에이터에게 보내는 <strong>배송비 · 검수비 · 서비스료 포함</strong>
        </p>
      </div>
      <div className={s.footnotes}>
        <p>
          팬꾹 사무실로 보내는 택배비는 별도입니다.
          <br />
          받는 크리에이터는 비용을 부담하지 않습니다.
        </p>
        <a className={s.textLink} href="#measure">
          상자 크기 재는 방법 <span aria-hidden="true">↓</span>
        </a>
      </div>
      <noscript>
        <p className={s.noscript}>
          크리에이터 요금은 <Link href={CREATOR_GUIDE}>크리에이터 이용 안내</Link>에서 확인할 수 있습니다.
        </p>
      </noscript>
    </>
  );
}

function CreatorPrices({ send }: { send: PublicSendPrices }) {
  return (
    <>
      <div className={s.formula}>
        <span>팬 1명마다</span>
        <p>
          상자별 택배비 <span className={s.plus}>+</span> 서비스료 <strong>{formatWon(send.serviceFeeKrw)}</strong>
        </p>
      </div>
      <div className={s.tableWrap}>
        <table className={s.creatorTable}>
          <caption>팬에게 보내기 · 기본 서비스료를 적용한 팬 1명 기준 요금</caption>
          <thead>
            <tr>
              <th scope="col">상자</th>
              <th scope="col">크기 · 무게 기준</th>
              <th scope="col">택배비</th>
              <th scope="col">서비스료 포함</th>
            </tr>
          </thead>
          <tbody>
            {CHOSEN_TIERS.map((t) => (
              <tr key={t}>
                <th scope="row">{TIER_NAME[t]}</th>
                <td>
                  {TIER_RULE[t].sizeCm}cm 이하<span>{TIER_RULE[t].weightKg}kg 이하</span>
                </td>
                <td>{formatWon(send.fees[t])}</td>
                {/* 팬 1명 기준 — 초기 혜택 없이 기본 서비스료(표 제목 그대로) */}
                <td>{formatWon(estimateKrw([t], { ...send, earlyLeft: 0 }))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.tableNote}>크기는 세 변의 합입니다. 위 합계에는 지역 할증과 팬꾹까지 보내는 택배비가 포함되지 않습니다.</p>

      {/* 초기 서비스료는 정가와 같게도 설정할 수 있다(revgift-box INV-GB15 — 「같은 값은 받는다」). 같으면 혜택이 없으니 블록을 보이지 않는다 */}
      {send.earlyFeeKrw < send.serviceFeeKrw && (
        <div className={s.early}>
          <div>
            <span className={s.label}>초기 크리에이터 혜택</span>
            <h3>
              서비스료 <s>{formatWon(send.serviceFeeKrw)}</s> <strong>{formatWon(send.earlyFeeKrw)}</strong>
            </h3>
          </div>
          <p>
            채널 인증을 마친 순서로 {send.earlyMaxRank}명,
            <br />한 달 {send.earlyMonthlyLines}건까지 적용됩니다.
            <small>혜택 금액은 바뀔 수 있으며 정가보다 높아지지 않습니다.</small>
          </p>
        </div>
      )}

      <div className={s.notes}>
        <div>
          <h3>추가되는 비용</h3>
          <dl>
            <div>
              <dt>제주 배송</dt>
              <dd>+{formatWon(send.surcharge.jeju)}</dd>
            </div>
            <div>
              <dt>도서 지역 배송</dt>
              <dd>+{formatWon(send.surcharge.island)}</dd>
            </div>
          </dl>
          <p>큰 상자를 팬꾹으로 보내는 택배비는 크리에이터가 냅니다. 착불로 보내면 그 금액을 명세서에 더합니다.</p>
          <p>대형을 넘는 선물은 개인접수로 바꿔 우체국 실비로 청구합니다.</p>
        </div>
        <div>
          <h3>실측 후, 한 번에 결제</h3>
          <p>상자 크기를 고를 때는 예상 금액만 확인합니다. 팬꾹이 선물을 하나씩 잰 뒤 명세서를 발행합니다.</p>
          <p className={s.payDue}>
            명세서를 받은 뒤 <strong>{BOX_PAY_DUE_DAYS}일 안에 결제</strong>해 주세요. {BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 착불로 돌려보냅니다.
          </p>
          <p>금액은 명세서를 만들 때의 요금으로 계산합니다. 결제 후 출고 전에 보낼 수 없게 된 선물은 그 금액을 환불합니다.</p>
        </div>
      </div>

      <div className={s.creatorActions}>
        <ArrowButton href={CREATE_PATH}>선물함 만들기</ArrowButton>
        <Link className={s.textLink} href={CREATOR_GUIDE}>
          크리에이터 이용 안내
        </Link>
      </div>
    </>
  );
}

const FAQ: readonly { q: string; a: ReactNode }[] = [
  { q: "받는 크리에이터도 비용을 내나요?", a: "아니요. 받는 크리에이터에게는 비용을 청구하지 않습니다." },
  {
    q: "요금은 언제 결제하나요?",
    a: (
      <>
        선물을 등록할 때 상자 수와 크기를 선택한 뒤 결제합니다.
        <br />
        {SERVICE_PERIOD}
      </>
    ),
  },
  {
    q: "취소하면 얼마나 환불되나요?",
    a: (
      <>
        팬꾹 주소 공개 여부, 상자의 도착 여부와 검수 결과에 따라 달라집니다. 진행 상태별 금액은 <Link href="/refund">취소·환불 규정</Link>에서
        확인해 주세요.
      </>
    ),
  },
  {
    q: "결제한 뒤 요금이 바뀌면 어떻게 되나요?",
    a: "이미 결제한 선물에는 결제 당시 요금을 적용합니다. 변경된 요금은 변경 후 등록한 선물부터 적용합니다.",
  },
];

export function PricingPage({ prices, send }: { prices: PublicPriceTable; send: PublicSendPrices }) {
  const exampleTier = classifyParcel(EXAMPLE);
  const examplePrice = exampleTier === "oversize" ? null : prices[exampleTier].priceKrw;
  return (
    <div className={s.root}>
      <PricingFold
        opening={
          <div className={s.opening}>
            <p className={s.eyebrow}>요금 안내</p>
            <h1 id="pricing-title">
              선물 크기에 맞춰,
              <br className={s.mobileBreak} /> 요금은 간단하게.
            </h1>
            <p>
              크리에이터에게 보내는 선물,
              <br className={s.mobileBreak} /> 상자별 요금을 확인하세요.
            </p>
          </div>
        }
        fanBody={<FanPrices prices={prices} />}
        creatorBody={<CreatorPrices send={send} />}
      />

      <section className={s.measure} id="measure" aria-labelledby="measure-title">
        <figure className={s.measureFigure}>
          <img src="/images/pricing/measure.svg" width={480} height={350} alt="상자의 가로와 세로, 높이를 각각 재는 방법" />
          <figcaption>
            가로 + 세로 + 높이 = <strong>세 변의 합</strong>
          </figcaption>
        </figure>
        <div className={s.measureCopy}>
          <p className={s.eyebrow}>상자 크기 확인</p>
          <h2 id="measure-title">
            크기와 무게,
            <br />둘 다 확인해 주세요.
          </h2>
          <p>두 기준 중 더 높은 요금 구간을 적용합니다.</p>
          {examplePrice !== null && (
            <div className={s.example}>
              <p className={s.label}>크리에이터에게 보내는 선물 · 예시</p>
              <div>
                <span>
                  세 변의 합 <b>{EXAMPLE.sumOfSidesCm}cm</b>
                </span>
                <span>
                  무게 <b>{EXAMPLE.weightKg}kg</b>
                </span>
                <span className={s.exampleResult}>
                  {tierName(exampleTier)} <b>{formatWon(examplePrice)}</b>
                </span>
              </div>
            </div>
          )}
          <h3>선택한 구간보다 크면 차액을 결제합니다.</h3>
          <p>
            검수가 끝난 때부터 {DIFFERENCE_DEADLINE_DAYS}일 안에 차액을 결제해 주세요.
            <br />
            기한 안에 결제하지 않으면 상자를 반송하며 환불 금액은 없습니다. 실측 구간이 더 낮아도 차액은 환불하지 않습니다.
          </p>
          <Link className={s.textLink} href={INQUIRY_PAGE_PATH}>
            {OVERSIZE_CONDITION_TEXT} 상자 문의
          </Link>
        </div>
      </section>

      <section className={s.questionsSection} id="questions" aria-labelledby="questions-title">
        <div className={s.questionsLayout}>
          <div>
            <p className={s.eyebrow}>요금과 결제</p>
            <h2 id="questions-title">
              결제 전에 <br />
              궁금한 점
            </h2>
            <p>
              크리에이터에게 선물을 보내기 전,
              <br />
              요금과 환불 기준을 확인해 주세요.
            </p>
          </div>
          <div className={s.questions}>
            {FAQ.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
            <div className={s.helpLinks}>
              <Link className={s.textLink} href="/refund">
                취소·환불 규정
              </Link>
              <Link className={s.textLink} href={INQUIRY_PAGE_PATH}>
                1:1 문의
              </Link>
            </div>
          </div>
        </div>
        <div className={s.closing}>
          <h2>보낼 선물을 준비하셨나요?</h2>
          <p>마음을 전할 크리에이터를 찾아보세요.</p>
          <ArrowButton href="/creators">크리에이터 찾기</ArrowButton>
        </div>
      </section>
    </div>
  );
}
