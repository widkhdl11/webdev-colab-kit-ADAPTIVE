import Link from "next/link";
import type { BoxCard, MyBox, PriceTable } from "@/entities/revgift-box/api/box-reads";
import { BOX_STATUS_NAME, isClosedEmpty } from "@/entities/revgift-box/model/box-status";
import { BoxManagePanel } from "@/features/revgift-box-manage/ui/box-manage-panel";
import { BoxPickPage } from "@/features/revgift-box-manage/ui/box-pick-page";
import { BoxTierPanel } from "@/features/revgift-box-manage/ui/box-tier-panel";
import { BoxInvoiceSection, type PayNotice } from "./box-invoice-section";
import { BoxSendSection } from "./box-send-section";
import type { DeliveryStatusSource } from "@/shared/config/delivery-status";
import s from "./revgift-box.module.css";

// 신청 관리 창 화면(크리에이터, revgift-box INV-GB7). 머리: 선물함 이름 · 상태 · 공개 여부. 본문은 신청 관리 기능.
// 신청 받는 중이면 「보낼 팬 정하기」 페이지 — 제외·다시 넣기·대기 넣기·마감·선물함 취소(UX 명세 「2026-12-08 바꿀 것」, 목록의 모달은 확인만).
// 3부(INV-GB1): 마감 → 2페이지 상자 선택 · 상자 보내 주세요·도착·확인 필요 → 3페이지 안내 · 명세서 뒤 → 명세서. 그 밖(신청 받는 중·취소)은 신청 관리 창.
// 명세서 없이 착불 반송(모두 도착 안 함, Q12)이면 안내 두 줄.
export function BoxManagePage({
  box,
  price,
  cards,
  clientKey,
  notice,
  now,
  deliverySource,
  officeAddress,
  senderName,
  step,
  autoPay = false,
}: {
  box: MyBox;
  /** 「지금 할 일」 명세서 카드의 「결제하기」로 왔음(?pay=1) — 결제 수단 칸을 연 채로(revgift-box INV-GB26) */
  autoPay?: boolean;
  /** 「pick」이면 상자 선택의 「이전 단계」 — 마감한 선물함에서 보낼 팬 정하기를 다시 그린다(INV-GB8b ①) */
  step?: "pick";
  /** DB 가 준 팬꾹 주소(admin-console INV-K19). 6자리를 받은 적 없으면 null */
  officeAddress: string | null;
  /** 송장 예시의 보내는 분 이름 — 크리에이터 닉네임. 없으면 「팬꾹 닉네임」(로그인 아이디를 송장에 적게 하지 않는다) */
  senderName?: string;
  price: PriceTable | null;
  cards: readonly BoxCard[];
  clientKey: string;
  notice: PayNotice;
  /** 화면을 그린 서버 시각 — 명세서 줄의 배송 단계 */
  now: string;
  /** DB 의 단계 설정값(delivery-status INV-DS11) */
  deliverySource: DeliveryStatusSource;
}) {
  // 선물함 마감 두 단계(보낼 팬 고르기 · 상자 고르기)는 아래 고정 줄이 기둥이 아니라 본문 폭 전체라(design-rules 61절 5) 머리 기둥(.col) 밖, <main> 바로 안에 둔다
  const closeStep =
    box.status === "open" ? "pick" : isClosedEmpty(box) ? null : box.status === "closed" && step === "pick" ? "pick" : box.status === "closed" && price ? "tier" : null;
  return (
    <main id="main" className="page-centered v34">
      <div className={s.col}>
        <p>
          <Link className={s.back} href="/creator/revgift-boxes">
            선물함 목록
          </Link>
        </p>
        <header className="page-head">
          <h1 className={`ph-title ${s.title}`}>{box.name}</h1>
          {box.description ? <p className={`ph-desc ${s.title}`}>{box.description}</p> : null}
          <p className={s.headTags}>
            <span className="tag tag--brand">{BOX_STATUS_NAME[box.status]}</span>
            <span className="tag">{box.isPublic ? "공개" : "비공개"}</span>
          </p>
        </header>
        {closeStep ? null : isClosedEmpty(box) ? (
          // 0명 마감(명세 closed_empty) — 「마감」 + 읽기 전용 목록뿐. 상자 고르기·다음 단계·선물함 취소 없음(INV-GB1 · Q21)
          <section className={s.stack} aria-label="마감">
            <p>신청한 팬이 없어 보낼 선물이 없습니다.</p>
            <BoxManagePanel box={box} />
          </section>
        ) : box.status === "awaiting_box" || box.status === "arrived" || box.status === "held" ? (
          <BoxSendSection box={box} cards={cards} officeAddress={officeAddress} senderName={senderName} />
        ) : (box.status === "returning" || box.status === "returned") && !box.invoice ? (
          // 모든 신청이 도착 안 함 — 명세서 없이 착불 반송(revgift-box INV-GB11 · Q12)
          <section className={s.stack} aria-label="착불 반송">
            <p>신청한 팬의 선물이 모두 도착하지 않아 명세서를 만들지 않았습니다.</p>
            <p>{box.status === "returning" ? "팬꾹에 온 물건은 큰 상자를 보낸 주소로 착불 반송합니다." : "팬꾹에 온 물건은 큰 상자를 보낸 주소로 착불 반송했습니다."}</p>
          </section>
        ) : box.invoice ? (
          <BoxInvoiceSection boxId={box.id} boxName={box.name} status={box.status} invoice={box.invoice} clientKey={clientKey} notice={notice} now={now} deliverySource={deliverySource} autoPay={autoPay} />
        ) : (
          <BoxManagePanel key={`${box.status}-${box.applications.length}`} box={box} />
        )}
      </div>
      {/* 신청 받는 중이면 보낼 팬 고르기, 마감이면 상자 고르기(「이전 단계」면 마감한 채 보낼 팬 고르기, INV-GB8b ①).
          다시 읽은 신청은 페이지 안에서 목록만 바꿔 끼운다 — 새로 그리면 거부 문구가 사라진다 */}
      {closeStep === "pick" ? <BoxPickPage box={box} /> : closeStep === "tier" && price ? <BoxTierPanel box={box} price={price} /> : null}
    </main>
  );
}
