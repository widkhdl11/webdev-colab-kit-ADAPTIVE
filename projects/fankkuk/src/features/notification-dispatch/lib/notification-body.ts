import { giftDetailHref } from "@/entities/action-item/model/action-items";
import { NOTIFICATION_POLICY, type NotificationAudience, type NotificationKind } from "@/entities/notification/model/delivery-policy";
import { DECLINED_PHRASE, EXPIRED_TEXT } from "@/entities/order/ui/fan-stage-copy";
import { CREATOR_ACTION_CENTER_HREF } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_CHECK_DAYS } from "@/entities/parcel/model/creator-check";
import { approvalSenderLabel } from "@/entities/notification/model/sender-label";
import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import { formatMonthDayKo } from "@/shared/lib/format/datetime";
import { mailFooterLines } from "@/shared/config/mail-footer";
import { mailHtml, mailText, type MailLine } from "@/shared/api/mail/compose";

// 알림 본문 틀 (notifications INV-N1·N9). 카카오 알림톡과 이메일이 같은 틀을 쓴다(INV-N7) — 카카오 템플릿도 이 문구로 심사받는다.
// 본문은 잠금 화면·메일함·대행사 서버처럼 우리가 지킬 수 없는 곳에 남는다. 그래서 받는 칸을 정해 두어
// 품목·주소·연락처·운송장 번호가 섞일 자리를 만들지 않는다. 무엇을 보냈는지는 링크를 열고 로그인한 뒤에만 보인다.
// 상대방 이름은 역조공 받기·승인 요청·승인 재알림·답장 도착에만 들어간다(INV-N1 — 2026-11-04 카카오 검수 반려로 셋을 더함).
// 링크는 설정의 사이트 주소 + 고정 경로(+주문번호, 할 일이면 고정 조각 #todo — action-center INV-J13)뿐이다. 요청 헤더로 만들지 않고, 링크 자체로는 아무것도 처리하지 않는다(INV-N9).

// box_arrived: 상자 하나가 입고됐다고 그 주문의 주인(보낸 팬 · 역조공이면 보낸 크리에이터)에게 한 번(inbound-address-code INV-C8).
//   본문에 받는 주소 6자리·사무실 주소를 넣지 않는다(INV-C2) — 이 틀에는 그 칸이 아예 없다.
// hold_fan: 상자를 보낸 팬에게 돌려보낼 때 「돌려보낼 상자」(INV-N13) — 추적기 반송(2026-10-12 D2), 크리에이터가 돌려보냄,
//   크리에이터 확인 기한 지남(2026-10-12 (2) D3 ②)이 모두 이 종류·같은 본문이다. 무엇이 나왔는지·누가 돌려보냈는지 쓰는 칸이 없다.
// box_missing: 결제 완료 + 7·14일에 아직 안 온 상자가 있으면 보낸 팬에게 때마다 한 번, 25일에 마감 안내 한 번(INV-N15, 2026-10-21 — 차례 1·2·3).
//   6자리·주소 칸이 없다. 「아직 보내지 않음」·「1:1 문의하기」는 링크로 여는 선물 상세에 있다(본문 틀은 버튼 하나).
// gift_pending_box: 받는 주소를 본 적이 있는 주문이 거절·반려될 때 아직 안 온 상자가 있으면 보낸 팬에게 한 번(INV-N17, 2026-10-10).
//   거절·7일 반려·차단 거절 모두 같은 종류·같은 본문이다(INV-N2). 6자리·주소 칸이 없다.
// gift_undelivered: 받는 주소를 본 적이 없는(상자가 하나도 오지 않은) 주문이 거절·반려될 때 보낸 팬에게 한 번(INV-N17 ②, 2026-10-12 문제집 D11).
//   화면(C2)과 같은 뜻을 전한다(2026-10-12 (2) D11) — 직접·차단 거절은 「선물을 원하지 않아요」, 7일 반려는 「승인 기한이 지나 자동 반려되었습니다」.
//   어느 문구인지는 꺼낸 줄의 undelivered_reason(DB 가 주문 상태로 정한 값)이 정한다. 차단 거절도 declined 라 차단은 드러나지 않는다(decline-block INV-D5).
//   크리에이터 이름은 넣지 않는다(INV-N1) — 화면의 「OO님이」 대신 「크리에이터가」.
// creator_check: 추적기 아님 블루투스·RF 상자를 받을지 크리에이터에게 묻는다(2026-10-12 (2) D3 ②). 보낸 팬·검출 내용 칸이 없다(INV-N1) —
//   무엇이 나왔는지는 승인·받은 선물 화면을 열면 보인다.
// 꼭 가는 알림에는 「꺼 두어도 가요」, 나머지에는 「끌 수 있어요」를 붙인다 — 고르는 값은 꺼낸 줄의 must_deliver(DB 판정, INV-N6)다.
//   연락처를 내줄지도 같은 DB 판정이 정하므로, 앱 목록이 DB 와 어긋나도 본문 안내는 실제 발송과 같다.
//   「끌 수 있어요」는 받는 사람의 설정 자리를 가리킨다 — 팬은 내 팬꾹, 크리에이터는 내 팬꾹의 주소와 설정(design-rules 5절).
// difference_due: 사무실 실측이 신고보다 커서 차액 결제 요청이 생기면 보낸 팬에게 상자마다 한 번(INV-N18, 2026-10-09 카드 d55).
//   금액·실측 구간 칸이 없다 — 선물 상세를 열면 보인다.
// payment_canceled · difference_canceled: 「확인 필요」 결제를 대표가 전액 취소했을 때 보낸 팬에게 한 번(INV-N19, payment INV-M20, 2026-10-10).
//   첫 결제면 결제 전 주문이라 팬 화면에 없다 — 링크는 선물 등록. 차액이면 선물 상세. 금액 칸이 없다.
// gift_reply · gift_received: 크리에이터가 상자에 「받았어요」를 남길 때 보낸 팬에게 상자마다 한 번(gift-reply INV-G5, 2026-10-11).
//   답장이 있으면 「답장이 왔어요」, 확인만이면 「도착했다고 확인됐어요」. 답장 내용 칸이 없다 — 선물 상세를 열면 보인다.
//   답장(gift_reply)에 한해 답장한 크리에이터의 공개 이름이 들어간다(2026-11-04 카카오 검수 반려 — DB 가 꺼낸 줄의 sender_name). 받았다고 확인됐어요에는 없다.
// box_no_code: 6자리 없이 온 상자가 송장 「보내는 분」으로 그 팬의 닉네임과 맞았고 결제 완료·입고 전 주문이 있으면 상자마다 한 번(INV-N21, 카드 d94).
//   본문은 「받는 주소 없이 보낸 상자가 있어요」와 「받는 주소 없이 보냈어요」 화면(선물 상세) 링크뿐 — 송장번호·택배사·도착일·크리에이터 이름·주문번호 줄은 없다.
// revgift_offer: 역조공 몫의 결제가 끝나면 받는 팬에게 한 번, 72시간 뒤 아직 받기 대기면 한 번 더(INV-N20, 2026-10-16). INV-N1 의 예외로 보낸 크리에이터
//   공개 이름 하나가 들어간다(팬이 누가 보냈는지 모르면 받을지 정할 수 없다). 링크는 그 몫 받기 화면.
// approval_request · approval_reminder · creator_check 링크는 크리에이터 처리할 일(2026-10-16, INV-N9). 승인 요청·재알림은 특정 주문이 아니라
//   승인 대기 목록이다 — 여러 건을 묶은 알림이라 주문번호를 붙이지 않는다(notification-batching INV-NB4, 2026-10-30).
// approval_request: 크리에이터마다 10분 창의 첫 통·끝 통(INV-NB1). approval_reminder: 결제 완료 3일째·6일째(INV-NB2). 둘 다 주문번호·선물 종류·개수가 없고
//   보낸 팬 표기(「별빛님 외 2명」 — 2026-11-04 카카오 검수 반려)와 보내는 순간의 승인 대기 건수(재알림은 가장 이른 자동 반려까지 남은 일수도)가 들어간다(INV-NB3).
//   알림톡 본문은 docs/copy/alimtalk-templates.md 2·3절.
// status_digest: 상태 알림 다섯의 하루 묶음(INV-NB5) — 받는 사람의 닉네임·소식 건수·선물 목록 링크(팬 /gifts · 크리에이터 처리할 일)뿐. 템플릿 9절.
// 종류 목록과 꼭 가는 알림 판정은 entities/notification 이 정본이다(INV-N6 표).
export { NOTIFICATION_KINDS, type NotificationKind } from "@/entities/notification/model/delivery-policy";

export type NotificationBodyInput = {
  kind: NotificationKind;
  /** 차례(재알림·창 끝 통). 차례가 없는 종류는 1. */
  round: 1 | 2 | 3;
  /** 받는 사람 자신의 닉네임 */
  nickname: string;
  /** 주문번호 — 묶음 알림(승인 요청·재알림·하루 묶음)은 쓰지 않는다(INV-NB3). 그 밖의 종류는 꼭 있어야 한다 */
  orderNo: string | null;
  /** 승인 요청·재알림만 — 보내는 순간 그 크리에이터의 승인 대기 건수(DB 가 센 값, INV-NB1) */
  waitingCount: number | null;
  /** 재알림만 — 가장 빨리 자동 반려될 건까지 남은 날, 하루 단위 올림·최소 1(DB 가 센 값, INV-NB2) */
  daysLeft: number | null;
  /** 하루 묶음만 — 묶인 소식 건수(INV-NB5) */
  itemCount: number | null;
  /** 받는 사람이 크리에이터인가 — 하루 묶음의 링크를 고른다(INV-NB5 ②) */
  recipientIsCreator: boolean;
  /** 거절 알림(gift_undelivered)만 — 직접·차단 거절 declined · 7일 반려 expired. DB 가 정한 값이다 */
  undeliveredReason: "declined" | "expired" | null;
  /**
   * 보낸 사람 이름 — DB 가 꺼낸 줄에 넣은 값이고, 아래 종류 말고는 본문에 쓰지 않는다(INV-N1).
   * 역조공 받기(revgift_offer): 보낸 크리에이터의 공개 이름(INV-N20 · reverse-gift INV-R12) ·
   * 승인 요청·재알림: 맨 앞 팬의 닉네임(notification-batching INV-NB3, 2026-11-04) · 답장 도착(gift_reply): 답장한 크리에이터의 공개 이름(2026-11-04)
   */
  senderName: string | null;
  /** 승인 요청·재알림만 — 그 통의 요청을 보낸 서로 다른 팬의 수(DB 가 센 값). 「별빛님 외 2명」을 만든다 */
  senderCount: number | null;
  /** 반송 주소 재알림(return_address_reminder)만 — 처분 예정 시각(반송 대기 + 720시간, INV-N22). DB 가 꺼낸 줄에 넣은 값이고, 다른 종류는 본문에 쓰지 않는다 */
  disposeDueAt: string | null;
  /** 꺼낸 줄의 꼭 가는 알림 표시(DB 판정, INV-N6) */
  mustDeliver: boolean;
  /** 설정의 사이트 주소(APP_ORIGIN) */
  appOrigin: string;
};

/** 주문번호를 쓰지 않는 묶음 알림 — 건수만 들어간다(notification-batching INV-NB3) */
export const ORDERLESS_KINDS = ["approval_request", "approval_reminder", "status_digest"] as const satisfies readonly NotificationKind[];

function isOrderless(kind: NotificationKind): boolean {
  return (ORDERLESS_KINDS as readonly NotificationKind[]).includes(kind);
}

/** 건수 칸 — 1 이상의 정수만. 아니면 만들지 않는다(대기 0건·소식 0건 통을 보내지 않는다) */
export function positiveCount(n: number | null): number | null {
  return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
}

/** text·html 은 메일 두 판(같은 내용), buttonLabel·link 는 알림톡 버튼과 메일의 링크 이름·주소 */
export type NotificationBody = { subject: string; text: string; html: string; buttonLabel: string; link: string };

const ORDER_NO = /^[A-Z0-9][A-Z0-9-]{0,39}$/;

/** 메일 끝 — 선물 내용을 적지 않는 이유 한 줄(INV-N1). 그 뒤에 알림 설정·1:1 문의 링크(shared/config/mail-footer, 2026-12-03). */
const NO_DETAIL = "선물 내용은 메일에 적지 않습니다. 로그인한 뒤 위 링크에서 확인해 주세요.";

/** 팬이 보낸 선물의 단계 알림 — 제목과 첫 문장 */
const FAN_STEP = {
  arrived: ["[팬꾹] 선물 도착 완료", "보내신 선물이 팬꾹에 도착했습니다."],
  inspected: ["[팬꾹] 선물 검수 완료", "보내신 선물의 검수가 완료되었습니다."],
  shipped: ["[팬꾹] 선물 출고 완료", "보내신 선물이 팬꾹에서 출고 처리되었습니다. 택배사 인계 후 배송이 진행됩니다."],
} as const;

/** 역조공 주문번호(RG-…)인가 — 역조공 상자 도착 알림은 보낸 크리에이터의 「보낸 역조공」 화면으로 잇는다 */
const REVGIFT_ORDER_NO = /^RG-/;

type Draft = { subject: string; lines: string[]; buttonLabel: string; path: string };

/** 알림 링크에 쓸 사이트 주소 — 경로 없는 http(s) 주소만(INV-N9). 아니면 던진다. */
export function siteOrigin(appOrigin: string): string {
  let url: URL;
  try {
    url = new URL(appOrigin);
  } catch {
    throw new Error("알림 링크의 사이트 주소가 주소가 아니다");
  }
  if (!/^https?:$/.test(url.protocol) || url.origin !== appOrigin.replace(/\/$/, "")) {
    throw new Error("알림 링크의 사이트 주소는 경로 없는 http(s) 주소여야 한다");
  }
  return url.origin;
}

function draftOf(
  { kind, round, nickname, waitingCount, daysLeft, itemCount, recipientIsCreator, undeliveredReason, senderName, senderCount, disposeDueAt }: NotificationBodyInput,
  orderNo: string,
): Draft {
  const greet = `${nickname}님,`;
  const order = `주문번호 ${orderNo}`;
  switch (kind) {
    case "approval_request": {
      // 창 첫 통(1)과 끝 통(2)은 같은 본문 — 보낸 팬은 그 통에 새로 묶인 요청, 건수는 그때의 대기 전체(INV-NB1·NB3). 승인은 처리할 일의 승인 대기 목록에서 한 건씩(INV-NB4).
      // 문장은 알림톡 템플릿 2절과 같다(INV-N7). 보낸 팬 이름이 비면(꺼내는 함수가 옛 정의일 때) 이메일은 이름 없는 문장으로 간다 —
      // 꼭 가는 알림이라 이메일까지 막으면 크리에이터가 요청을 모른 채 자동 반려된다. 알림톡은 이름이 비면 가지 않는다(alimtalk-body)
      const waiting = positiveCount(waitingCount);
      if (waiting === null) throw new Error("승인 요청 알림에 승인 대기 건수가 없다");
      const sender = approvalSenderLabel(senderName, senderCount);
      return {
        subject: "[팬꾹] 새 선물 승인 요청",
        lines: [
          greet,
          sender ? `${sender}이 선물을 보내려고 승인을 요청했습니다.` : "팬이 선물을 보내려고 승인을 요청했습니다.",
          `승인 대기: 총 ${waiting}건`,
          `승인 화면에서 선물 내용을 확인하고 승인 또는 거절해 주세요. ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않은 요청은 자동으로 반려됩니다.`,
        ],
        buttonLabel: "승인 화면 열기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "approval_reminder": {
      // 3일째·6일째 같은 본문(INV-NB2) — 일수는 가장 빨리 자동 반려될 건 기준, 보낸 팬은 지금 대기 중인 요청(그 건의 팬이 앞). 문장은 템플릿 3절과 같다
      const waiting = positiveCount(waitingCount);
      const days = positiveCount(daysLeft);
      if (waiting === null || days === null) throw new Error("승인 재알림에 승인 대기 건수·남은 일수가 없다");
      const sender = approvalSenderLabel(senderName, senderCount);
      return {
        subject: "[팬꾹] 선물 승인 기한 안내",
        lines: [
          greet,
          sender ? `${sender}이 요청한 선물 승인이 아직 대기 중입니다.` : "팬이 요청한 선물 승인이 아직 대기 중입니다.",
          `승인 대기: 총 ${waiting}건`,
          `${days}일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.`,
        ],
        buttonLabel: "승인 화면 열기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "status_digest": {
      // 어느 선물의 무슨 소식인지는 넣지 않는다 — 건수만(INV-NB3)
      const items = positiveCount(itemCount);
      if (items === null) throw new Error("하루 묶음에 소식 건수가 없다");
      return {
        subject: "[팬꾹] 새 선물 소식",
        lines: [greet, `새 선물 소식 ${items}건이 있습니다.`, "선물 진행 상황은 로그인 후 확인해 주세요."],
        buttonLabel: "선물 보기",
        path: recipientIsCreator ? CREATOR_ACTION_CENTER_HREF : "/gifts",
      };
    }
    case "arrived":
    case "inspected":
    case "shipped": {
      const [subject, first] = FAN_STEP[kind];
      return { subject, lines: [greet, first, order], buttonLabel: "선물 보기", path: `/gifts/${orderNo}` };
    }
    case "box_arrived":
      // 상자 하나가 사무실에 도착해 입고됐다.
      return {
        subject: "[팬꾹] 상자 도착 완료",
        lines: [greet, "보내신 상자 하나가 팬꾹에 도착했습니다.", order],
        buttonLabel: "상자 확인하기",
        path: REVGIFT_ORDER_NO.test(orderNo) ? "/creator/revgifts" : `/gifts/${orderNo}`,
      };
    case "hold":
      // 추적 장치 발견 — 추적기 보관 상자의 신고 선택을 크리에이터에게 묻는다(INV-N13, office-workflow INV-W14, 2026-10-17 카드 d100).
      // 보낸 팬의 닉네임은 쓰지 않는다(INV-N1) — 들어간 처리할 일 화면에서 로그인한 크리에이터에게만 보인다.
      // 스펙 문장의 「보낸 분」은 용어집 2절에서 쓰지 않는 말이라 「보낸 사람」으로 쓴다. 기한은 블루투스 발견과 같은 7일(검수 완료 + 168시간)
      return {
        subject: "[팬꾹] 추적 장치 발견 안내",
        lines: [greet, "검수 중 추적 장치가 발견되었습니다.", `신고 여부를 선택해 주세요. 검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송 처리됩니다.`, order],
        buttonLabel: "확인하기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    case "hold_fan":
      // 무엇이 나왔는지·크리에이터가 알았다는 사실·신고 선택은 쓰지 않는다(INV-N13). 반송 주소를 확인해 달라는 말이 들어 있어
      // 같은 처리에서 반송 주소 알림(return_address)은 따로 가지 않는다(INV-N22)
      return {
        subject: "[팬꾹] 돌려보낼 상자가 있어요",
        lines: [greet, "검수를 통과하지 못한 상자가 있어요.", "돌려받을 주소를 확인해 주세요.", order],
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "payment_canceled":
    case "difference_canceled": {
      const first = kind === "payment_canceled";
      return {
        subject: "[팬꾹] 결제를 취소했어요",
        lines: [
          greet,
          "결제 금액을 확인하지 못해 결제를 모두 취소했어요.",
          "카드사에 따라 돌려받기까지 며칠 걸릴 수 있어요.",
          first ? "선물을 보내시려면 다시 등록해 주세요." : "추가 결제를 다시 해 주세요.",
          order,
        ],
        buttonLabel: first ? "선물 다시 등록하기" : "선물 보기",
        path: first ? "/gifts/new" : `/gifts/${orderNo}`,
      };
    }
    case "box_missing": {
      // 30일(720시간)이 지나면 자동 처리가 그 상자를 닫는다(office-workflow INV-W10 · payment INV-M8). 25일 차례(3)는 마감 안내
      const first = round === 3 ? "5일 뒤 자동으로 취소되고 환불돼요" : "아직 선물이 팬꾹에 도착하지 않았어요";
      return {
        subject: `[팬꾹] ${first}`,
        lines: [
          greet,
          `${first}.`,
          "결제하고 30일이 지나도 도착하지 않으면 그 상자는 닫히고 그 상자 금액을 돌려드려요.",
          "상자가 하나도 도착하지 않았다면 선물이 취소되고 결제 금액을 모두 돌려드려요.",
          order,
        ],
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "gift_pending_box":
      // 거절의 종류는 쓰지 않는다(INV-N2). 상자 금액 − 배송비를 먼저 돌려주고, 늦게 오면 반송, 결제하고 30일 안에 안 오면 배송비도(payment INV-M18 ③, 2026-10-21)
      return {
        subject: "[팬꾹] 아직 도착하지 않은 상자가 있어요",
        lines: [
          greet,
          "아직 도착하지 않은 상자가 있어요.",
          "택배비를 뺀 금액을 먼저 돌려드려요.",
          "이미 보내셨다면 도착하는 대로 돌려보내 드려요. 결제하고 30일 안에 도착하지 않으면 택배비도 돌려드려요.",
          order,
        ],
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "gift_undelivered": {
      // 거절했다는 뜻은 전하고(화면 C2 와 같은 말) 차단·크리에이터 이름은 쓰지 않는다(INV-N1·N2). 받는 주소를 본 적이 없는 주문이라 결제 금액 전부가 돌아간다(payment INV-M8)
      if (!undeliveredReason) throw new Error("거절 알림에 문구 갈래가 없다");
      const first = undeliveredReason === "expired" ? `보내신 선물의 ${EXPIRED_TEXT}` : `크리에이터가 ${DECLINED_PHRASE}`;
      return {
        subject: undeliveredReason === "expired" ? `[팬꾹] 보낸 선물의 ${EXPIRED_TEXT}` : `[팬꾹] 크리에이터가 ${DECLINED_PHRASE}`,
        lines: [greet, `${first}.`, "결제 금액은 돌려드려요.", order],
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "creator_check":
      // 받을지 정해 달라는 말과 기한뿐 — 보낸 팬·무엇이 나왔는지는 쓰지 않는다(INV-N1). 화면은 크리에이터 처리할 일의 블루투스 발견 줄(INV-N9·N13)
      return {
        subject: "[팬꾹] 선물 수령 여부 확인 요청",
        lines: [greet, "수령 여부를 확인할 상자가 있습니다.", `검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송 처리됩니다.`, order],
        buttonLabel: "확인하기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    case "revgift_offer": {
      // 보낸 크리에이터 이름과 그 몫의 선물 상세 링크뿐(INV-N20 · reverse-gift INV-R12) — 선물 내용·상자 크기·금액·주소·6자리 칸이 없다. 이름이 없으면 보내지 않는다
      // 링크는 「지금 할 일」 칸이 펼쳐진 상세(고정 조각 #todo — action-center INV-J12·J13, INV-N9). 여는 것만으로는 아무것도 처리하지 않는다
      const name = senderName?.trim();
      if (!name) throw new Error("팬에게 보내기 받기 알림에 보낸 크리에이터 이름이 없다");
      return {
        subject: round === 1 ? `[팬꾹] ${name}님이 선물을 보냈어요` : `[팬꾹] ${name}님이 보낸 선물을 받을지 정해 주세요`,
        lines: [greet, round === 1 ? `${name}님이 선물을 보냈어요.` : `${name}님이 보낸 선물을 받을지 정해 주세요.`],
        buttonLabel: "선물 받기",
        path: giftDetailHref(orderNo, true),
      };
    }
    case "box_no_code":
      // 링크는 DB 가 고른 줄이 정한다(INV-N21, 카드 d96 ③): 팬 선물 주문이면 선물 상세의 「지금 할 일」 칸(#todo — 송장번호 입력, action-center INV-J13),
      // 역조공 몫(RG-)이면 보낸 역조공 화면(줄마다 「내 상자 찾기」). 몫 번호는 본문에 쓰지 않는다
      return {
        subject: "[팬꾹] 팬꾹 주소 없이 보낸 상자가 있어요",
        lines: [greet, "팬꾹 주소 없이 보낸 상자가 있어요."],
        buttonLabel: REVGIFT_ORDER_NO.test(orderNo) ? "내 상자 찾기" : "팬꾹 주소 없이 보냈어요",
        path: REVGIFT_ORDER_NO.test(orderNo) ? "/creator/revgifts" : giftDetailHref(orderNo, true),
      };
    case "difference_due":
      // 결제가 끝나야 송장이 나가고(payment INV-M12), 168시간 미납이면 반송 대상이다(INV-M13)
      return {
        subject: "[팬꾹] 추가 결제가 필요한 상자가 있어요",
        lines: [
          greet,
          "보내신 상자가 신청하신 크기보다 커서 추가 결제가 필요해요.",
          "추가 결제가 끝나면 크리에이터에게 보내 드려요.",
          "7일 안에 결제하지 않으면 보내신 주소로 돌려보내요.",
          order,
        ],
        buttonLabel: "추가 결제하기",
        path: `/gifts/${orderNo}`,
      };
    case "gift_reply": {
      // 답장한 크리에이터의 공개 이름(2026-11-04, 템플릿 8절과 같은 문장). 이름이 비면 이름 없는 문장 — 답장 내용은 쓰지 않는다
      const creator = senderName?.trim();
      return {
        subject: "[팬꾹] 선물 답장 도착",
        lines: [greet, creator ? `${creator}님이 ${nickname}님이 보낸 선물에 답장을 보냈습니다.` : "보내신 선물에 답장이 도착했습니다.", order],
        buttonLabel: "답장 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "gift_received":
      return {
        subject: "[팬꾹] 크리에이터 수령 확인",
        lines: [greet, "크리에이터가 선물 수령을 확인했습니다.", order],
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "return_address":
    case "return_address_reminder": {
      // 반송 주소 확인(INV-N22) — 반송 이유·주소·크리에이터 이름 칸이 없다(INV-N1). 문구는 용어집 return_address · dispose_due 행.
      // 링크는 팬 선물이면 선물 상세, 역조공 몫(RG-)이면 크리에이터 처리할 일(「보낸 역조공 반송 주소」 줄 — action-center INV-J5).
      // 재알림만 처분 예정 날짜(반송 대기 + 30일, 서울 날짜)를 적는다 — 날짜가 없으면 만들지 않는다
      const path = REVGIFT_ORDER_NO.test(orderNo) ? CREATOR_ACTION_CENTER_HREF : `/gifts/${orderNo}`;
      if (kind === "return_address") {
        return {
          subject: "[팬꾹] 돌려보낼 상자가 있어요",
          lines: [greet, "돌려보낼 상자가 있어요.", "돌려받을 주소를 확인해 주세요. 30일 안에 확인하지 않으면 상자를 처분해요.", order],
          buttonLabel: "반송 주소 확인하기",
          path,
        };
      }
      if (!disposeDueAt) throw new Error("반송 주소 재알림에 처분 예정 시각이 없다");
      // 7·14일(차례 1·2)은 같은 본문, 25일(차례 3)은 마감 안내(INV-N22, 2026-10-21)
      if (round === 3) {
        return {
          subject: "[팬꾹] 5일 뒤 상자를 처분해요",
          lines: [greet, "5일 뒤 상자를 처분해요.", `${formatMonthDayKo(disposeDueAt)}까지 확인하지 않으면 상자를 처분해요.`, order],
          buttonLabel: "반송 주소 확인하기",
          path,
        };
      }
      return {
        subject: "[팬꾹] 돌려받을 주소를 아직 확인하지 않았어요",
        lines: [greet, "돌려받을 주소를 아직 확인하지 않았어요.", `${formatMonthDayKo(disposeDueAt)}까지 확인하지 않으면 상자를 처분해요.`, order],
        buttonLabel: "반송 주소 확인하기",
        path,
      };
    }
    case "in_transit":
    case "delivered":
      // 팬과 크리에이터 둘 다 받는 종류인데 화면이 달라 받는 사람별 경로가 필요하다. 택배사 연결(INV-N12) 때 정한다.
      throw new Error("배송중·수령 알림은 아직 받는 사람별 경로가 없다");
  }
}

/** 받는 사람 — 종류별 표의 받는 쪽. 역조공 상자 도착은 보낸 크리에이터가 받는다 */
function audienceOf({ kind, recipientIsCreator }: NotificationBodyInput, orderNo: string): NotificationAudience {
  if ((kind === "box_arrived" || kind === "box_no_code" || kind === "return_address" || kind === "return_address_reminder") && REVGIFT_ORDER_NO.test(orderNo)) return "creator";
  if (kind === "status_digest") return recipientIsCreator ? "creator" : "fan";
  return NOTIFICATION_POLICY[kind].audience;
}

export function buildNotificationBody(input: NotificationBodyInput): NotificationBody {
  // 묶음 알림은 주문번호를 쓰지 않는다 — 넘어와도 본문·링크에 넣지 않는다(INV-NB3)
  const orderNo = isOrderless(input.kind) ? "" : (input.orderNo ?? "");
  if (!isOrderless(input.kind) && !ORDER_NO.test(orderNo)) throw new Error("알림 링크에 넣을 주문번호 형식이 아니다");
  const origin = siteOrigin(input.appOrigin);
  const d = draftOf(input, orderNo);
  const link = `${origin}${d.path}`;
  // 메일만의 틀(2026-12-03): 인사 · 빈 줄 · 본문(알림톡과 같은 문장, INV-N7) · 버튼 이름 링크 · 끝 안내.
  // 꼭 가는 알림이라는 안내는 두지 않는다 — 이메일을 끈 사람에게는 꼭 가는 알림도 메일로 가지 않는다(INV-N6, 2026-12-03)
  // 텍스트판은 링크 이름 아래 주소, HTML판은 링크 이름이 눌리는 링크(shared/api/mail/compose)
  const mail: MailLine[] = [
    `안녕하세요, ${input.nickname}님.`,
    "",
    ...d.lines.slice(1),
    "",
    { text: d.buttonLabel, href: link },
    "",
    NO_DETAIL,
    "",
    ...mailFooterLines(origin, audienceOf(input, orderNo)),
  ];
  return {
    subject: d.subject,
    text: mailText(mail),
    html: mailHtml(mail),
    buttonLabel: d.buttonLabel,
    link,
  };
}

/** 받는 사람별 경로가 정해진 종류인가 — 배송중·수령은 택배사 연결 때 정한다(INV-N12) */
export function kindHasPath(kind: NotificationKind): boolean {
  return kind !== "in_transit" && kind !== "delivered";
}
