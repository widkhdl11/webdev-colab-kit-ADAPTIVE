import { useRef, useState, type ReactNode } from "react";
import type { PriceTable } from "@/entities/revgift-box/api/box-reads";
import {
  CHOSEN_TIERS,
  TIER_NAME,
  TIER_RULE,
} from "@/entities/revgift-box/model/box-tiers";
import { BOX_CAPACITY_MAX, BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { StepDialog } from "@/shared/ui/step-dialog";
import s from "./revgift-box.module.css";

// 팬에게 보내기 설명 (UX 명세 creator-revgifts-new 「설명 내용」 · 시안 fan-send-page-20261127 「A · 단계 그림」, 2026-12-05 사용자 「좋아 A로 승인」).
// 주소 공개 범위 한 줄 → 1–3단계(크리에이터·팬이 사이트에서 하는 일, 화면 그림) → 4–6단계(택배가 오가는 일, 그림) → 비용 참고 안내사항.
// 단계마다 그림·누가·단계 이름·설명이 한 묶음이다. 1–3단계 그림은 사이트 화면이라 누르면 크게 본다.
// design-prompt 적용 규칙 6·8(기능·글자 크기 유지), 2-11·13·14(그림·설명 정렬), 3-1·2(서체·크기) · design-rules 50절(바깥 판 없음).
// 근거: 큰 상자 INV-GB10·GB11 · 실측·한 번 결제 INV-GB12·GB13·GB18 · 닉네임만 INV-GB20 · 단계 INV-GB3·GB4·GB8·GB10·GB12·GB18·GB19.

type Step = {
  who: string;
  title: string;
  text: ReactNode;
  img: string;
  alt: string;
  zoom?: boolean;
};

const PREPARE: readonly Step[] = [
  {
    who: "크리에이터",
    title: "선물함 만들기",
    text: `크리에이터가 선물함 이름, 받을 팬 수(1~${BOX_CAPACITY_MAX}명), 공개 여부를 정합니다. 공개 선물함은 크리에이터 페이지에서, 비공개 선물함은 크리에이터가 보낸 링크로만 신청할 수 있습니다.`,
    img: "/images/fan-send/step-1.webp",
    alt: "팬에게 보내기 페이지 오른쪽 위의 선물함 만들기 버튼",
    zoom: true,
  },
  {
    who: "팬",
    title: "팬이 신청",
    text: "크리에이터를 팔로우한 팬이 선물을 받을 주소를 적어 신청합니다.",
    img: "/images/fan-send/step-2.webp",
    alt: "선물함 페이지 위에 뜬 신청 창에서 받을 주소를 적는 모습",
    zoom: true,
  },
  {
    who: "크리에이터",
    title: "신청 마감 · 상자 크기 고르기",
    text: (
      <>
        크리에이터가 신청을 마감하고, 신청한 팬마다 선물 상자 크기를 고릅니다. 고른 크기로 <strong>예상 금액</strong>이 나오고, 실제 금액은 5단계에서 정해집니다.
      </>
    ),
    img: "/images/fan-send/step-3.webp",
    alt: "마감한 선물함의 상자 선택 화면에서 팬마다 크기를 고르는 모습",
    zoom: true,
  },
];

const SHIPPING: readonly Step[] = [
  {
    who: "크리에이터 → 팬꾹",
    title: "큰 상자 보내기",
    text: "크리에이터가 선물마다 번호 라벨을 붙이거나 받을 팬의 닉네임을 적고, 큰 상자 하나에 담아 팬꾹으로 보냅니다.",
    img: "/images/fan-send/step-4.webp",
    alt: "팬꾹 사무실로 도착하는 큰 상자",
  },
  {
    who: "팬꾹 → 크리에이터",
    title: "명세서 · 결제",
    text: (
      <>
        팬꾹이 선물을 하나씩 재서 명세서를 보냅니다. 명세서를 받은 뒤 <strong>{BOX_PAY_DUE_DAYS}일 안에 결제</strong>해 주세요. {BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 팬꾹이 선물을 크리에이터에게 착불로 돌려보냅니다.
      </>
    ),
    img: "/images/fan-send/step-5.webp",
    alt: "상자와 실측 금액을 계산하는 계산기",
  },
  {
    who: "팬꾹 → 팬",
    title: "팬에게 발송",
    text: "결제가 끝나면 팬꾹이 선물마다 송장을 붙여 각 팬에게 보냅니다. 크리에이터와 팬 모두 배송 단계를 볼 수 있습니다.",
    img: "/images/fan-send/step-6.webp",
    alt: "큰 상자 속 선물을 꺼내 팬마다 따로 보내는 모습",
  },
];

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

type Level = 2 | 3;

function StepList({
  steps,
  start,
  level,
  onZoom,
}: {
  steps: readonly Step[];
  start: number;
  level: Level;
  onZoom: (st: Step, el: HTMLElement) => void;
}) {
  const H = level === 2 ? "h3" : "h4";
  return (
    <ol className={s.esteps} start={start}>
      {steps.map((st, i) => (
        <li key={st.title} className={s.estep}>
          {st.zoom ? (
            <button
              type="button"
              className={`${s.eart} ${s.eshot}`}
              aria-label={`${st.title} 그림 크게 보기`}
              onClick={(e) => onZoom(st, e.currentTarget)}
            >
              <img src={st.img} alt={st.alt} width={640} height={536} />
            </button>
          ) : (
            <div className={s.eart}>
              <img src={st.img} alt={st.alt} />
            </div>
          )}
          <div className={s.ecap}>
            <p className={s.ewho}>
              <span className={s.num} aria-hidden="true">
                {start + i}
              </span>
              {st.who}
            </p>
            <H className={s.stH}>{st.title}</H>
            <p className={s.stP}>{st.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** 주소 공개 범위 한 줄 + 단계 두 묶음(1–3 · 4–6). level = 묶음 제목의 단계(페이지 제목이 h1 이면 2) */
export function BoxStory({ level = 2 }: { level?: Level }) {
  const H = level === 2 ? "h2" : "h3";
  const [zoom, setZoom] = useState<Step | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onZoom = (st: Step, el: HTMLElement) => {
    openerRef.current = el;
    setZoom(st);
  };
  return (
    <div className={s.explain}>
      <p className={s.privacy}>
        <svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </svg>
        팬이 적은 받을 주소는 팬꾹만 봅니다. 크리에이터에게는 팬의 닉네임만
        보입니다.
      </p>
      <section className={s.egroup} aria-labelledby="explain-prepare">
        <div className={s.ehead}>
          <H className={s.eh} id="explain-prepare">
            크리에이터가 선물함을 열고, 팬이 신청합니다
          </H>
          <span>1~3단계</span>
        </div>
        <StepList steps={PREPARE} start={1} level={level} onZoom={onZoom} />
      </section>
      <section className={s.egroup} aria-labelledby="explain-shipping">
        <div className={s.ehead}>
          <H className={s.eh} id="explain-shipping">
            크리에이터가 선물을 팬꾹으로 보내면, 팬꾹이 각 팬의 주소로 보냅니다
          </H>
          <span>4~6단계</span>
        </div>
        <StepList steps={SHIPPING} start={4} level={level} onZoom={onZoom} />
      </section>
      {zoom ? (
        <StepDialog
          open
          title={zoom.title}
          onRequestClose={() => setZoom(null)}
          returnFocusRef={openerRef}
          footer={
            <button type="button" className="btn" onClick={() => setZoom(null)}>
              닫기
            </button>
          }
        >
          <img
            className={s.ezoom}
            src={zoom.img}
            alt={zoom.alt}
            width={640}
            height={536}
          />
        </StepDialog>
      ) : null}
    </div>
  );
}

/** 비용 참고 안내사항 — 사실 3줄 + 상자 크기별 택배비(설정표 값, 읽지 못하면 표를 그리지 않는다) */
export function BoxDetail({
  price,
  level = 2,
}: {
  price: PriceTable | null;
  level?: Level;
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <section className={s.cost} aria-labelledby="explain-cost">
      <H className={s.eh} id="explain-cost">
        비용 참고 안내사항
      </H>
      <div className={s.costBody}>
        <dl className={s.costL}>
          <div>
            <dt>크리에이터 → 팬꾹</dt>
            <dd>
              큰 상자 택배비는 크리에이터가 냅니다. 착불로 보내면 그 금액을
              명세서에 더합니다.
            </dd>
          </div>
          <div>
            <dt>팬꾹 → 팬</dt>
            <dd>
              팬 한 명마다 상자 크기별 택배비와 서비스료가 듭니다. 팬꾹이 잰
              크기로 명세서를 만들고, 크리에이터가 결제합니다.
            </dd>
          </div>
          <div>
            <dt>대형보다 큰 선물</dt>
            <dd>
              우체국으로 따로 보내고, 우체국 실비와 서비스료를 명세서에
              더합니다.
            </dd>
          </div>
        </dl>
        {price ? (
          <table className={s.costT}>
            <caption>상자 크기별 택배비</caption>
            <tbody>
              {CHOSEN_TIERS.map((t) => (
                <tr key={t}>
                  <th scope="row">
                    {TIER_NAME[t]}{" "}
                    <small>{`${TIER_RULE[t].sizeCm}cm · ${TIER_RULE[t].weightKg}kg`}</small>
                  </th>
                  <td>{won(price.fees[t])}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">
                  서비스료 <small>팬마다</small>
                </th>
                <td>{won(price.serviceFeeKrw)}</td>
              </tr>
            </tbody>
          </table>
        ) : null}
      </div>
    </section>
  );
}
