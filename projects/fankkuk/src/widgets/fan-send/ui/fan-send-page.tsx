import Link from "next/link";
import { ArrowButton } from "@/shared/ui/arrow-button";
import { SURCHARGE_REGION_NAME } from "@/entities/address/model/surcharge-region";
import { BOX_CAPACITY_MAX, BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { CHOSEN_TIERS, TIER_NAME, TIER_RULE } from "@/entities/revgift-box/model/box-tiers";
import { ScreenApply, ScreenBoxList, ScreenTiers } from "./fan-send-screens";
import s from "./fan-send.module.css";

// 팬에게 보내기 공개 소개(/fan-send) — 검색·공유 링크로만 들어오는 페이지(DECISIONS 2026-12-03 「단독 소개 페이지」).
// 시안 docs/design/mockups/fan-send-editorial-20261204/ 를 옮겼다(2026-12-05 사용자 「시안을 보고 해당 페이지를 만들어달라」).
// 시안과 다른 곳(사실을 지금 운영 규칙에 맞춤 — 화면 문구 규칙 3):
//  - 결제 기한: 시안 「72시간 안에 · 168시간까지 없으면 반송」 → 「명세서를 받은 뒤 7일 안에 · 지나면 착불 반송」(revgift-box INV-GB18, 2026-12-05 운영 반영)
//  - FAQ 「닉네임이 맞지 않으면 발송 전에 확인을 요청합니다」는 스펙에 없는 처리라 뺐다(화면 문구 규칙 9)
//  - 시안의 자체 헤더·하단 대신 사이트 공통 헤더·하단을 쓴다(page.tsx). 시안 하단의 「이전 시안과 비교」·검토용 안내 줄은 옮기지 않았다
// 크기 구간 표는 box-tiers 상수에서, 받을 인원 한도·결제 기한 일수는 box-rules 상수에서 그린다 — 규칙 값을 바꾸면 문구도 같이 바뀐다.
// 구역 주소(#process·#packing·#delivery·#cost·#faq)는 고객센터 답변·다른 글에서 링크할 자리다(UX 명세 fan-send 「적용한 규칙」).

const CREATE_PATH = "/creator/revgift-boxes/new";

// 연결 화살표. 기본은 비스듬히 잇는 곡선(신청·포장 — CSS 가 돌려 놓는다), level 은 같은 높이의 세 단계를 옆으로 잇는 곡선(배송).
// level 은 꼬리와 머리를 같은 높이에 두고 좌우 대칭으로 굽힌다(2026-12-05 사용자 「꼬리와 머리가 향하는 방향이 안 맞다」).
// 화살촉 두 날개는 곡선 끝 방향을 가운데 두고 양쪽 30°씩 벌린다.
const ARROW_PATH = {
  diagonal: "M9 39C25 13 52 13 78 29M66 29L78 29 72 18",
  level: "M8 36C28 20 62 20 82 36M71 34L82 36 78 26",
} as const;

function Arrow({ shape = "diagonal" }: { shape?: keyof typeof ARROW_PATH }) {
  return (
    <svg className={s.arrow} viewBox="0 0 90 60" aria-hidden="true">
      <path d={ARROW_PATH[shape]} />
    </svg>
  );
}

const FAQ: readonly { q: string; a: string }[] = [
  { q: "누가 선물함을 만들 수 있나요?", a: "크리에이터 계정으로 만들 수 있습니다. 팬은 해당 크리에이터를 팔로우한 뒤 신청합니다." },
  {
    q: "팬의 주소를 따로 받아야 하나요?",
    // 크리에이터에게 보이는 예외는 명세서 팬 줄의 할증 구분 하나다(revgift-box INV-GB9·GB17).
    a: `팬이 신청하면서 받을 주소를 직접 입력합니다. 크리에이터에게 팬의 주소·실명·전화번호는 보이지 않습니다. 제주·도서 지역은 추가 요금이 있어 명세서에 「${SURCHARGE_REGION_NAME.jeju}」 또는 「${SURCHARGE_REGION_NAME.island}」만 표시됩니다.`,
  },
  { q: "공개 범위는 어떻게 정하나요?", a: "공개 선물함은 크리에이터 페이지에서, 비공개 선물함은 크리에이터가 보낸 링크로만 신청할 수 있습니다." },
  {
    q: "선물을 보내기 전에 결제하나요?",
    a: `상자를 고를 때는 예상 금액만 확인합니다. 팬꾹에 도착한 선물을 실측한 뒤 명세서가 발행되면 결제합니다. 명세서를 받은 뒤 ${BOX_PAY_DUE_DAYS}일 안에 결제해 주세요. ${BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 선물을 착불로 돌려보냅니다.`,
  },
  {
    q: "번호 라벨 대신 닉네임을 적어도 되나요?",
    a: "네. 번호 라벨을 붙이거나 팬의 닉네임을 손글씨로 적을 수 있습니다. 선물마다 누구에게 보낼 것인지 알아볼 수 있게 표시해 주세요.",
  },
];

export function FanSendPage() {
  return (
    <div className={s.root}>
      <section className={s.hero} aria-labelledby="fan-send-title">
        <div className={s.heroCopy}>
          <h1 id="fan-send-title">
            팬들에게 전할 선물,
            <br />한 상자에 모아 보내세요.
          </h1>
          <p>
            신청은 선물함에서, 배송은 팬꾹에서.
            <br />
            여러 팬의 선물을 모아 보내면
            <br />
            팬꾹이 각 팬의 주소로 나눠 발송합니다.
          </p>
          <div className={s.actions}>
            <ArrowButton href={CREATE_PATH}>선물함 만들기</ArrowButton>
            <a className={s.textLink} href="#process">
              어떻게 보내나요?
            </a>
          </div>
        </div>
        <figure className={s.heroPhoto}>
          <img src="/images/fan-send/hero-packing.webp" width={1200} height={900} alt="작은 선물 여러 개를 큰 택배 상자에 모아 포장한 모습" />
          <figcaption>한 상자로 도착한 선물이, 각 팬에게 전해집니다.</figcaption>
        </figure>
      </section>

      <div className={s.content}>
        <div className={s.journey}>
          <p>선물을 준비한 다음에는</p>
          <p>신청부터 배송까지, 이렇게 이어집니다.</p>
        </div>

        <section className={s.apply} id="process" aria-labelledby="apply-title">
          <div className={s.intro}>
            <h2 id="apply-title">
              선물함 하나로
              <br />
              팬들의 신청을 받습니다.
            </h2>
            <p>
              이름과 받을 인원, 공개 범위를 정해 주세요.
              <br />
              나를 팔로우한 팬이 받을 주소를 입력해 신청합니다.
            </p>
          </div>
          <div className={s.applyFlow}>
            <figure className={s.shot}>
              <ScreenBoxList />
              <figcaption>
                <strong>크리에이터 · 선물함 만들기</strong>
                <span>받을 인원은 1~{BOX_CAPACITY_MAX}명으로 정합니다.</span>
              </figcaption>
            </figure>
            <Arrow />
            <figure className={s.shot}>
              <ScreenApply />
              <figcaption>
                <strong>팬 · 주소 입력 후 신청</strong>
                <span>해당 크리에이터를 팔로우한 팬이 신청합니다.</span>
              </figcaption>
            </figure>
          </div>
          <p className={s.note}>팬이 입력한 주소·실명·전화번호는 크리에이터에게 보이지 않습니다.</p>
        </section>

        <section className={s.packing} id="packing" aria-labelledby="pack-title">
          <div className={s.intro}>
            <h2 id="pack-title">
              누구에게 보낼지 표시하고,
              <br />큰 상자에 담아 주세요.
            </h2>
            <p>
              신청을 마감한 뒤 팬마다 상자 크기를 고릅니다.
              <br />
              화면에서 예상 금액을 먼저 확인할 수 있습니다.
            </p>
          </div>
          <div className={s.packingFlow}>
            <figure className={s.shot}>
              <ScreenTiers />
              <figcaption>
                <strong>크리에이터 · 팬별 상자 선택</strong>
                <span>최종 금액은 팬꾹에서 실측한 뒤 확정됩니다.</span>
              </figcaption>
            </figure>
            <Arrow />
            <figure className={s.parcel}>
              <img src="/images/fan-send/packed-parcels.svg" width={360} height={280} alt="번호 라벨을 붙인 세 개의 선물을 큰 배송 상자에 모아 담은 그림" />
              <figcaption>
                <strong>크리에이터 · 큰 상자로 팬꾹에 발송</strong>
                <span>선물마다 번호 라벨 또는 닉네임을 표시합니다.</span>
              </figcaption>
            </figure>
          </div>
          <p className={s.note}>
            받는 주소 끝에 <strong>선물함 번호 6자리</strong>를 함께 적어 주세요.
          </p>
        </section>

        <section className={s.delivery} id="delivery" aria-labelledby="delivery-title">
          <div className={s.intro}>
            <h2 id="delivery-title">
              팬꾹에 도착한 뒤에는,
              <br />
              팬마다 나눠 보냅니다.
            </h2>
            <p>도착한 선물을 하나씩 재고, 명세서로 금액을 안내합니다.</p>
          </div>
          <div className={s.deliveryFlow}>
            <figure>
              <svg viewBox="0 0 160 140" role="img" aria-label="상자의 크기와 무게 실측">
                <g className={s.ill} strokeWidth="2" strokeLinejoin="round">
                  <rect x="39" y="17" width="82" height="67" rx="3" />
                  <path className={s.tape} d="M70 17H90V41H70Z" />
                  <rect x="26" y="88" width="108" height="12" rx="4" />
                  <path className={s.soft} d="M43 100H117L129 127H31Z" />
                  <rect className={s.tapeLine} x="66" y="108" width="28" height="11" rx="2" />
                </g>
              </svg>
              <figcaption>
                <strong>실측</strong>
                <span>크기와 무게를 확인합니다.</span>
              </figcaption>
            </figure>
            <Arrow shape="level" />
            <figure>
              <svg viewBox="0 0 160 140" role="img" aria-label="명세서 확인 후 결제">
                <g className={s.ill} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M42 12H118V127L109 121 100 127 90 121 80 127 70 121 60 127 51 121 42 127Z" />
                  <path className={s.none} d="M58 36H101M58 53H101M58 70H82M58 87H76" />
                </g>
                <circle className={s.check} cx="115" cy="105" r="23" />
                <path className={s.checkMark} d="M105 105L112 112 125 98" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <figcaption>
                <strong>명세서 확인 · 결제</strong>
                <span>팬별 금액을 확인하고 한 번 결제합니다.</span>
              </figcaption>
            </figure>
            <Arrow shape="level" />
            <figure>
              <svg viewBox="0 0 160 140" role="img" aria-label="팬마다 개별 배송">
                <g className={s.ill} strokeWidth="2">
                  <rect x="54" y="15" width="54" height="44" rx="3" />
                  <rect x="17" y="79" width="54" height="44" rx="3" />
                  <rect x="92" y="79" width="54" height="44" rx="3" />
                </g>
                <path className={s.tape} d="M74 16H89V33H74ZM37 80H52V97H37ZM112 80H127V97H112Z" />
                <g className={s.labels}>
                  <rect x="84" y="44" width="16" height="8" />
                  <rect x="47" y="108" width="16" height="8" />
                  <rect x="122" y="108" width="16" height="8" />
                </g>
              </svg>
              <figcaption>
                <strong>팬마다 개별 배송</strong>
                <span>크리에이터와 팬 모두 배송 단계를 봅니다.</span>
              </figcaption>
            </figure>
          </div>
          <div className={s.deadline}>
            <span className={s.deadlineLabel}>결제 기한 안내</span>
            <p>
              <strong>명세서를 받은 뒤 {BOX_PAY_DUE_DAYS}일 안에 결제해 주세요.</strong>
            </p>
            <p>{BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 선물을 착불로 돌려보냅니다.</p>
          </div>
        </section>

        <section className={s.costs} id="cost" aria-labelledby="cost-title">
          <div className={s.intro}>
            <h2 id="cost-title">비용은 이렇게 정해집니다.</h2>
            <p>팬별 배송 비용과 팬꾹까지 보내는 비용을 나눠 확인해 주세요.</p>
          </div>
          <div className={s.costCols}>
            <div>
              <div className={s.costItem}>
                <h3>받는 팬마다</h3>
                <p className={s.formula}>상자 크기별 택배비 + 서비스료</p>
                <p>제주·도서 지역은 추가 요금이 있습니다.</p>
              </div>
              <div className={s.costItem}>
                <h3>팬꾹으로 보내는 큰 상자</h3>
                <p>
                  택배비는 크리에이터가 부담합니다.
                  <br />
                  착불로 보내면 명세서에 함께 청구됩니다.
                </p>
              </div>
              <Link className={s.textLink} href="/pricing">
                현재 요금 확인하기
              </Link>
            </div>
            <div className={s.sizeTable}>
              <table>
                <caption>팬별 상자 크기 기준</caption>
                <thead>
                  <tr>
                    <th scope="col">구간</th>
                    <th scope="col">세 변의 합</th>
                    <th scope="col">무게</th>
                  </tr>
                </thead>
                <tbody>
                  {CHOSEN_TIERS.map((t) => (
                    <tr key={t}>
                      <th scope="row">{TIER_NAME[t]}</th>
                      <td>{TIER_RULE[t].sizeCm}cm 이하</td>
                      <td>{TIER_RULE[t].weightKg}kg 이하</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                크기와 무게 중 더 큰 구간을 적용합니다.
                <br />
                대형을 넘으면 우체국 실비로 개인접수합니다.
              </p>
            </div>
          </div>
        </section>

        <section className={s.faq} id="faq" aria-labelledby="faq-title">
          <div className={s.intro}>
            <h2 id="faq-title">
              궁금한 점을
              <br />
              먼저 확인하세요.
            </h2>
            <p>자주 묻는 질문을 모았습니다.</p>
          </div>
          <div className={s.questions}>
            {FAQ.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.closing} aria-labelledby="closing-title">
          <h2 id="closing-title">
            팬들에게 전할 선물,
            <br />
            이제 선물함부터 만들어 볼까요?
          </h2>
          <p>이름과 받을 인원, 공개 범위부터 정하면 됩니다.</p>
          <ArrowButton href={CREATE_PATH}>선물함 만들기</ArrowButton>
        </section>
      </div>
    </div>
  );
}
