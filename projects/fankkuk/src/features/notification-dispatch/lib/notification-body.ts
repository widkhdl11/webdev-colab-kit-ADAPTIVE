import { giftDetailHref } from "@/entities/action-item/model/action-items";
import { INQUIRY_PAGE_PATH } from "@/shared/config/inquiry-page";
import { NOTIFICATION_POLICY, type NotificationAudience, type NotificationKind } from "@/entities/notification/model/delivery-policy";
import { CREATOR_ACTION_CENTER_HREF } from "@/entities/action-item/model/creator-action-items";
import { CREATOR_CHANNEL_VERIFY_PATH } from "@/shared/config/creator-paths";
import { CREATOR_CHECK_DAYS } from "@/entities/parcel/model/creator-check";
import { approvalSenderLabel } from "@/entities/notification/model/sender-label";
import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import { formatDeadline, formatMonthDayKo } from "@/shared/lib/format/datetime";
import { mailFooterLines } from "@/shared/config/mail-footer";
import { FACT_VALUE_MAX, renderMailHtml, renderMailText, type MailContent, type MailFact } from "@/shared/api/mail/layout";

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
//   추가 금액과 결제 기한 날짜가 들어간다(2026-12-09 — 꺼낼 때 DB 가 정한 값 amount_krw · due_at). 실측 구간·상자 크기 칸은 없다 — 선물 상세를 열면 보인다.
// payment_done · gift_approved · inquiry_reply · channel_verify (2026-12-09 알림 채널 정리, INV-N23~N26):
//   결제 완료 — 주문번호와 선물 상세 링크뿐(금액·크리에이터 이름 없음). 승인함 — 승인한 크리에이터의 공개 이름(DB 가 꺼낸 줄의 sender_name)과 주문번호.
//   문의 답변 — 문의 제목·내용·답변 내용 없이 고객센터 「내 문의」 링크뿐. 채널 인증 안내 — 받는 크리에이터 닉네임과 채널 인증 화면 링크뿐(메일만).
// revgift_box_invoice: 선물함 명세서가 나오면 주인 크리에이터에게 명세서마다 한 번(INV-N27, 2026-12-14). 주문이 없다.
//   결제 금액(저장된 명세서 금액)과 결제 기한 날짜가 들어간다 — 꺼낼 때 DB 가 정한 값 amount_krw · due_at. 선물함 이름·팬 닉네임·주소 칸은 없다.
// 입고(arrived)·검수 끝(inspected)·상자 도착(box_arrived)·받았다고 확인(gift_received)은 2026-12-09 알림을 껐다 — 새 줄은 생기지 않고,
//   그 전에 생긴 줄을 보내려고 본문은 남긴다(메일 문구 모음에서는 뺀다).
// payment_canceled · difference_canceled: 「확인 필요」 결제를 대표가 전액 취소했을 때 보낸 팬에게 한 번(INV-N19, payment INV-M20, 2026-10-10).
//   첫 결제면 결제 전 주문이라 팬 화면에 없다 — 링크는 선물 등록. 차액이면 선물 상세. 금액 칸이 없다.
// gift_reply · gift_received: 크리에이터가 상자에 「받았어요」를 남길 때 보낸 팬에게 상자마다 한 번(gift-reply INV-G5, 2026-10-11).
//   답장이 있으면 「답장이 왔어요」, 확인만이면 「도착했다고 확인됐어요」. 답장 내용 칸이 없다 — 선물 상세를 열면 보인다.
//   답장(gift_reply)에 한해 답장한 크리에이터의 공개 이름이 들어간다(2026-11-04 카카오 검수 반려 — DB 가 꺼낸 줄의 sender_name). 받았다고 확인됐어요에는 없다.
// box_no_code: 6자리 없이 온 상자가 송장 「보내는 분」으로 그 팬의 닉네임과 맞았고 결제 완료·입고 전 주문이 있으면 상자마다 한 번(INV-N21, 카드 d94).
//   본문은 「6자리 코드가 입력되지 않은 건 … 배송이 일시 보류」 두 줄과 「받는 주소 없이 보냈어요」 화면(선물 상세) 링크뿐 — 송장번호·택배사·도착일·크리에이터 이름·주문번호 줄은 없다.
// revgift_offer: 역조공 몫의 결제가 끝나면 받는 팬에게 한 번, 72시간 뒤 아직 받기 대기면 한 번 더(INV-N20, 2026-10-16). INV-N1 의 예외로 보낸 크리에이터
//   공개 이름 하나가 들어간다(팬이 누가 보냈는지 모르면 받을지 정할 수 없다). 링크는 그 몫 받기 화면.
// approval_request · approval_reminder · creator_check 링크는 크리에이터 처리할 일(2026-10-16, INV-N9). 승인 요청·재알림은 특정 주문이 아니라
//   승인 대기 목록이다 — 여러 건을 묶은 알림이라 주문번호를 붙이지 않는다(notification-batching INV-NB4, 2026-10-30).
// approval_request: 결제(주문)마다 한 통(INV-NB1, 2026-12-11 — 그 전에는 10분 창). approval_reminder: 결제 완료 3일째·6일째(INV-NB2). 둘 다 주문번호·선물 종류·개수가 없고
//   보낸 팬 표기(「별빛님 외 2명」 — 2026-11-04 카카오 검수 반려)와 보내는 순간의 승인 대기 건수(재알림은 가장 이른 자동 반려까지 남은 일수도)가 들어간다(INV-NB3).
//   알림톡 본문은 docs/copy/alimtalk-templates.md 2·3절.
// shipped: 출고 — 발송 묶음마다 한 통(notification-batching INV-NB6, 2026-12-10). 받는 사람은 결제한 사람 — 팬 선물은 보낸 팬, 역조공은 보낸 크리에이터(INV-N3).
//   이번 묶음 상자 수와 그 결제의 전체 상자 수(꺼낼 때 DB 가 정한 값 box_count · total_box_count)가 들어간다 — 뜻은 docs/copy/alimtalk-templates-batch2-20261209.md 3절.
//   역조공 출고 줄은 주문이 없어 주문번호가 비어 온다(묶음이 보내기를 가리킨다) — 그때 크리에이터의 「보낸 역조공」 화면으로 잇는다.
//   묶음 전에 생긴 옛 출고 줄(두 수가 빈 줄)은 개수 없는 옛 문장으로 보낸다 — 팬 선물만 있었다.
// status_digest: 「한 번에 받기」를 켠 크리에이터의 오후 7시 「승인 대기 N건」(INV-NB5 ②, 2026-12-11 — 그 전에는 팬·크리에이터 상태 알림 묶음).
//   받는 크리에이터의 닉네임·보내는 순간의 승인 대기 건수(DB 가 item_count 로 내준다)·처리할 일 링크뿐 — 어느 선물인지·상대방 이름은 없다(INV-NB3).
//   알림톡은 「승인 대기 N건」 템플릿 검수 뒤에 바꾼다(템플릿 9절은 아직 옛 「새 소식」 문장).
// 종류 목록과 꼭 가는 알림 판정은 entities/notification 이 정본이다(INV-N6 표).
export { NOTIFICATION_KINDS, type NotificationKind } from "@/entities/notification/model/delivery-policy";

export type NotificationBodyInput = {
  kind: NotificationKind;
  /** 차례(재알림, 2026-12-11 전에 생긴 옛 창 끝 통). 차례가 없는 종류는 1. */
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
  /** 출고만 — 이번 발송 묶음의 상자 수(DB 가 묶음을 닫을 때 센 값, notification-batching INV-NB6 ③) */
  boxCount: number | null;
  /** 출고만 — 그 결제(팬 선물은 주문, 역조공은 보내기)의 전체 상자 수(같은 때 센 값) */
  totalBoxCount: number | null;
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
  /** 추가 결제 요청(difference_due)·선물함 결제 요청(revgift_box_invoice)만 — 추가 금액·명세서 금액(원). 꺼낼 때 DB 가 정한 값(INV-N18 · INV-N27) */
  amountKrw: number | null;
  /** 추가 결제 요청(difference_due)만 — 결제 기한 시각(검수 완료 + 결제 기한). 꺼낼 때 DB 가 정한 값이고, 검수 완료 전이면 비어 있다.
   *  선물함 결제 요청(revgift_box_invoice)은 명세서 발행 + 결제 기한(INV-N27). 결제 완료(payment_done)는 상자 보낼 기한 */
  dueAt: string | null;
  /** 꺼낸 줄의 꼭 가는 알림 표시(DB 판정, INV-N6) */
  mustDeliver: boolean;
  /** 설정의 사이트 주소(APP_ORIGIN) */
  appOrigin: string;
};

/** 주문번호를 쓰지 않는 알림 — 묶음 알림 셋은 건수만 들어간다(notification-batching INV-NB3). 문의 답변·채널 인증 안내·선물함 결제 요청은 주문이 없다(INV-N25·N26·N27) */
export const ORDERLESS_KINDS = ["approval_request", "approval_reminder", "status_digest", "inquiry_reply", "channel_verify", "revgift_box_invoice"] as const satisfies readonly NotificationKind[];

function isOrderless(kind: NotificationKind): boolean {
  return (ORDERLESS_KINDS as readonly NotificationKind[]).includes(kind);
}

/** 역조공 출고 — 출고 줄인데 주문번호가 비어 있다(DB 의 역조공 출고 줄은 주문이 없고 묶음이 보내기를 가리킨다, INV-NB6) */
export function isRevgiftShipped({ kind, orderNo }: Pick<NotificationBodyInput, "kind" | "orderNo">): boolean {
  return kind === "shipped" && orderNo === null;
}

/** 출고의 두 수 — 둘 다 1 이상이고 이번 묶음이 전체를 넘지 않을 때만. 아니면 null */
function shippedCounts(boxCount: number | null, totalBoxCount: number | null): { boxes: number; total: number } | null {
  const boxes = positiveCount(boxCount);
  const total = positiveCount(totalBoxCount);
  return boxes !== null && total !== null && boxes <= total ? { boxes, total } : null;
}

/** 건수 칸 — 1 이상의 정수만. 아니면 만들지 않는다(대기 0건·소식 0건 통을 보내지 않는다) */
export function positiveCount(n: number | null): number | null {
  return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
}

/** text·html 은 메일 두 판(같은 내용), buttonLabel·link 는 알림톡 버튼과 메일의 링크 이름·주소 */
export type NotificationBody = { subject: string; text: string; html: string; buttonLabel: string; link: string };

/** 경로에 넣을 수 있는 주문번호 꼴. 길이는 메일 정보 줄 한도와 같다 — 이 검사를 지난 번호가 정보 줄에서 던지는 일이 없게(던지면 그 알림은 알림톡까지 빠진다). 실제 번호는 FC- 최대 16자 · RG- 최대 15자 */
const ORDER_NO = new RegExp(`^[A-Z0-9][A-Z0-9-]{0,${FACT_VALUE_MAX - 1}}$`);

/** 메일 끝 — 선물 내용을 적지 않는다는 안내(INV-N1). 링크가 그 선물을 가리키지 않는 종류(결제 취소 → 새로 등록)는 둘째 줄을 뺀다. 그 뒤에 알림 설정·1:1 문의 링크(shared/config/mail-footer). */
const NO_DETAIL = "선물의 자세한 내용은 메일에 포함하지 않습니다.";
const SEE_LINK = "로그인 후 위 링크에서 확인해 주세요.";

/** 역조공 주문번호(RG-…)인가 — 역조공 상자 도착 알림은 보낸 크리에이터의 「보낸 역조공」 화면으로 잇는다 */
const REVGIFT_ORDER_NO = /^RG-/;

/** 1:1 문의 화면 — 답변은 그 화면의 「내 문의」에서 보인다(INV-N25). 2026-12-13 고객센터 안 칸에서 옮김 */
const MY_INQUIRIES_PATH = INQUIRY_PAGE_PATH;

/** 금액 — 「12,000원」 */
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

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

/**
 * 메일 한 통의 칸 — 공통 양식(shared/api/mail/layout, design-rules 52절)의 큰 제목 · 미리보기 · 설명 · 정보 줄.
 * 인사(「안녕하세요, 닉네임님.」)·버튼·작은 안내·끝 줄은 buildNotificationBody 가 붙인다.
 * 큰 제목·미리보기(2026-12-05 사용자 「메일도 해」로 대표 셋 승인 뒤 종류마다 새로 씀)에도 본문과 같은 칸만 쓴다(INV-N1) — 품목·주소·연락처·운송장 번호 자리가 없다.
 * 큰 제목은 설명을 되풀이하지 않는다(화면 문구 규칙 5) — 설명 한 줄을 거의 그대로 옮긴 제목이 되면 그 소식 문장을 제목으로 올리고 설명에는 나머지만 둔다.
 * 설명 문장은 2026-12-03 다듬은 문장 그대로다(제목으로 올린 문장은 마침표만 뺐다).
 * 미리보기는 받은편지함에서 제목 다음에 보이는 한 줄이라 사람 이름을 넣지 않는다(보낸 팬·크리에이터 이름은 본문에만).
 */
type Draft = { subject: string; heading: string; preheader: string; body: string[]; facts?: MailFact[]; buttonLabel: string; path: string };

function draftOf(
  { kind, round, nickname, waitingCount, daysLeft, itemCount, boxCount, totalBoxCount, undeliveredReason, senderName, senderCount, disposeDueAt, amountKrw, dueAt }: NotificationBodyInput,
  orderNo: string,
): Draft {
  // 2026-12-03 문구 다듬기(사용자가 GPT 로 다듬은 안을 반영) — 사실(기한·조건·환불 범위)은 그대로, 메일 문장만. 알림톡 문장(검수본)은 따로 그대로다.
  // 주문번호는 설명이 아니라 정보 줄(라벨 왼쪽 · 값 오른쪽)로 — 묶음 알림 셋에는 없다(INV-NB3).
  const orderFact: MailFact[] = [{ label: "주문번호", value: orderNo }];
  switch (kind) {
    case "approval_request": {
      const waiting = positiveCount(waitingCount);
      if (waiting === null) throw new Error("승인 요청 알림에 승인 대기 건수가 없다");
      const sender = approvalSenderLabel(senderName, senderCount);
      return {
        subject: "[팬꾹] 선물 승인 요청 안내",
        heading: "승인을 기다리는 선물이 있습니다",
        preheader: `승인 대기 총 ${waiting}건 · ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않으면 자동으로 반려됩니다.`,
        body: [
          sender ? `${sender}이 선물을 보내기 위해 승인을 요청했습니다.` : "팬이 선물을 보내기 위해 승인을 요청했습니다.",
          "선물 내용을 확인한 뒤 승인하거나 거절해 주세요.",
          `${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않은 요청은 자동으로 반려됩니다.`,
        ],
        facts: [{ label: "승인 대기", value: `총 ${waiting}건` }],
        buttonLabel: "승인 화면 열기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "approval_reminder": {
      const waiting = positiveCount(waitingCount);
      const days = positiveCount(daysLeft);
      if (waiting === null || days === null) throw new Error("승인 재알림에 승인 대기 건수·남은 일수가 없다");
      const sender = approvalSenderLabel(senderName, senderCount);
      return {
        subject: "[팬꾹] 선물 승인 기한 안내",
        heading: "승인 기한이 다가오고 있습니다",
        preheader: `승인 대기 총 ${waiting}건 · ${days}일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.`,
        body: [
          sender ? `${sender}의 선물 요청이 아직 승인 대기 중입니다.` : "팬의 선물 요청이 아직 승인 대기 중입니다.",
          `${days}일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.`,
          "선물 내용을 확인한 뒤 승인하거나 거절해 주세요.",
        ],
        facts: [{ label: "승인 대기", value: `총 ${waiting}건` }],
        buttonLabel: "승인 화면 열기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "status_digest": {
      const waiting = positiveCount(itemCount);
      if (waiting === null) throw new Error("하루 묶음에 승인 대기 건수가 없다");
      return {
        subject: "[팬꾹] 오늘의 승인 대기 안내",
        heading: `승인을 기다리는 선물이 ${waiting}건 있습니다`,
        preheader: `승인 대기 총 ${waiting}건 · ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않으면 자동으로 반려됩니다.`,
        body: ["선물 내용을 확인한 뒤 승인하거나 거절해 주세요.", `${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않은 요청은 자동으로 반려됩니다.`],
        facts: [{ label: "승인 대기", value: `총 ${waiting}건` }],
        buttonLabel: "승인 화면 열기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "arrived":
      return {
        subject: "[팬꾹] 선물 입고 안내",
        heading: "보내신 선물이 팬꾹에 도착했습니다",
        preheader: "보내신 선물이 팬꾹에 도착했습니다.",
        body: [],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "inspected":
      return {
        subject: "[팬꾹] 선물 검수 결과 안내",
        heading: "보내신 선물의 검수를 마쳤습니다",
        preheader: "보내신 선물의 검수를 마쳤습니다.",
        body: [],
        facts: orderFact,
        buttonLabel: "검수 결과 확인하기",
        path: `/gifts/${orderNo}`,
      };
    case "shipped": {
      const counts = shippedCounts(boxCount, totalBoxCount);
      const revgift = orderNo === "";
      if (counts === null) {
        // 묶음 전에 생긴 옛 줄(팬 선물만) — 개수 없는 옛 문장. 역조공 출고는 묶음으로만 생겨 두 수가 늘 있다
        if (revgift) throw new Error("크리에이터가 보낸 선물의 출고 알림에 상자 수가 없다");
        return {
          subject: "[팬꾹] 선물 출고 안내",
          heading: "보내신 선물의 출고 처리가 완료되었습니다",
          preheader: "택배사에 인계한 뒤 배송이 시작됩니다.",
          body: ["택배사에 인계한 뒤 배송이 시작됩니다."],
          facts: orderFact,
          buttonLabel: "선물 보기",
          path: `/gifts/${orderNo}`,
        };
      }
      return {
        subject: "[팬꾹] 선물 출고 안내",
        heading: `보내신 선물 ${counts.total}상자 중 ${counts.boxes}상자가 출고되었습니다`,
        preheader: "택배사에 인계되면 배송이 시작됩니다.",
        body: ["택배사에 인계되면 배송이 시작됩니다."],
        ...(revgift ? {} : { facts: orderFact }),
        buttonLabel: "진행 상황 보기",
        path: revgift ? "/creator/revgifts" : `/gifts/${orderNo}`,
      };
    }
    case "box_arrived":
      return {
        subject: "[팬꾹] 상자 입고 안내",
        heading: "보내신 상자 하나가 팬꾹에 도착했습니다",
        preheader: "보내신 상자 하나가 팬꾹에 도착했습니다.",
        body: [],
        facts: orderFact,
        buttonLabel: "상자 확인하기",
        path: REVGIFT_ORDER_NO.test(orderNo) ? "/creator/revgifts" : `/gifts/${orderNo}`,
      };
    case "hold":
      return {
        subject: "[팬꾹] 추적 장치 발견 및 신고 여부 확인",
        heading: "검수 중 추적 장치가 발견되었습니다",
        preheader: `검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송됩니다.`,
        body: ["신고 여부를 선택해 주세요.", `검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송됩니다.`],
        facts: orderFact,
        buttonLabel: "신고 여부 선택하기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    case "hold_fan":
      return {
        subject: "[팬꾹] 검수 미통과 상자 반송 안내",
        heading: "검수를 통과하지 못한 상자가 있습니다",
        preheader: "상자를 돌려받을 주소를 확인해 주세요.",
        body: ["상자를 돌려받을 주소를 확인해 주세요."],
        facts: orderFact,
        buttonLabel: "반송 주소 확인하기",
        path: `/gifts/${orderNo}`,
      };
    case "payment_canceled":
    case "difference_canceled": {
      const first = kind === "payment_canceled";
      return {
        subject: first ? "[팬꾹] 결제 취소 및 선물 재등록 안내" : "[팬꾹] 추가 결제 취소 및 재결제 안내",
        heading: first ? "결제가 취소되었습니다" : "추가 결제가 취소되었습니다",
        preheader: "카드사에 따라 환불까지 며칠이 걸릴 수 있습니다.",
        body: [
          "결제 금액을 확인하지 못해 결제를 전액 취소했습니다.",
          "카드사에 따라 환불까지 며칠이 걸릴 수 있습니다.",
          first ? "선물을 보내려면 다시 등록해 주세요." : "추가 결제를 다시 진행해 주세요.",
        ],
        facts: orderFact,
        buttonLabel: first ? "선물 다시 등록하기" : "추가 결제하기",
        path: first ? "/gifts/new" : `/gifts/${orderNo}`,
      };
    }
    case "box_missing": {
      // 3차(취소 5일 전)는 첫 문장과 제목만 다르다
      const last = round === 3;
      return {
        subject: last ? "[팬꾹] 미도착 선물 자동 취소 예정 안내" : "[팬꾹] 미도착 상자 처리 안내",
        heading: last ? "5일 뒤 선물이 자동으로 취소되고 환불됩니다" : "아직 선물이 팬꾹에 도착하지 않았습니다",
        preheader: "결제 후 30일이 지나도 도착하지 않은 상자는 접수가 종료됩니다.",
        body: [
          "결제 후 30일이 지나도 도착하지 않은 상자는 접수가 종료됩니다.",
          "해당 상자의 결제 금액은 환불됩니다.",
          "상자가 하나도 도착하지 않았다면 선물이 취소됩니다.",
          "이 경우 결제 금액 전액이 환불됩니다.",
        ],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "gift_pending_box":
      return {
        subject: "[팬꾹] 미도착 상자의 환불·반송 안내",
        heading: "아직 팬꾹에 도착하지 않은 상자가 있습니다",
        preheader: "택배비를 제외한 금액을 먼저 환불해 드립니다.",
        body: [
          "택배비를 제외한 금액을 먼저 환불해 드립니다.",
          "이미 보내신 상자는 도착하는 대로 반송해 드립니다.",
          "결제 후 30일 안에 도착하지 않으면 택배비도 환불해 드립니다.",
        ],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "gift_undelivered": {
      // 거절·차단과 7일 반려 두 갈래뿐 — 차단은 드러내지 않는다(INV-N2). 화면 문구 상수(fan-stage-copy)는 화면 쪽 그대로 둔다
      // 큰 제목은 두 갈래가 같다 — 어느 갈래인지는 설명 첫 문장이 말한다
      if (!undeliveredReason) throw new Error("거절 알림에 문구 갈래가 없다");
      const expired = undeliveredReason === "expired";
      return {
        subject: expired ? "[팬꾹] 선물 승인 기한 만료 안내" : "[팬꾹] 선물 수령 거절 안내",
        heading: "선물이 전달되지 않았습니다",
        preheader: "결제 금액은 환불해 드립니다.",
        body: [expired ? "승인 기한이 지나 보내신 선물이 자동으로 반려되었습니다." : "크리에이터가 선물 수령을 거절했습니다.", "결제 금액은 환불해 드립니다."],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "creator_check":
      return {
        subject: "[팬꾹] 상자 수령 여부 선택 안내",
        heading: "받을지 선택해야 하는 상자가 있습니다",
        preheader: `검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송됩니다.`,
        body: [
          "상자 내용을 확인한 뒤 수령 여부를 선택해 주세요.",
          `검수 완료 후 ${CREATOR_CHECK_DAYS}일 이내에 선택하지 않으면 반송됩니다.`,
        ],
        facts: orderFact,
        buttonLabel: "수령 여부 선택하기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    case "revgift_offer": {
      const name = senderName?.trim();
      if (!name) throw new Error("팬에게 보내기 받기 알림에 보낸 크리에이터 이름이 없다");
      // 2차는 받을지 정해 달라는 재알림. 보낸 크리에이터 이름은 제목·본문에만(INV-N20) — 미리보기에는 넣지 않는다
      return {
        subject: round === 1 ? `[팬꾹] ${name}님이 보낸 선물 안내` : `[팬꾹] ${name}님이 보낸 선물 수령 여부 확인`,
        heading: round === 1 ? `${name}님이 선물을 보냈습니다` : `${name}님이 보낸 선물을 받을지 선택해 주세요`,
        preheader: "선물을 받을지 선택해 주세요.",
        body: [],
        buttonLabel: "선물 받기",
        path: giftDetailHref(orderNo, true),
      };
    }
    case "box_no_code":
      return {
        // 2026-12-05 사용자 문구(「받는 분」만 INV-N1 표기 「받는 사람」으로) — 끝 6자리만 빠진 것을 「주소 누락」으로 오해하지 않게(용어집 no_code), 배송이 멈춘 것을 먼저
        // 송장번호·택배사·도착일·크리에이터 이름·주문번호 줄은 없다(INV-N21) — 그래서 정보 줄도 없다
        subject: "[팬꾹] 배송 지연 안내 (주소 내 6자리 코드 누락)",
        heading: "배송이 일시 보류되었습니다",
        preheader: "신속한 처리를 위해 발송 정보를 확인해 주세요.",
        body: [
          "팬꾹으로 발송된 상자 중 받는 사람 주소에 6자리 코드가 입력되지 않은 건이 확인되어 배송이 일시 보류되었습니다.",
          "신속한 처리를 위해 발송 정보를 확인해 주세요.",
        ],
        buttonLabel: REVGIFT_ORDER_NO.test(orderNo) ? "내 상자 찾기" : "상자 확인하기",
        path: REVGIFT_ORDER_NO.test(orderNo) ? "/creator/revgifts" : giftDetailHref(orderNo, true),
      };
    case "difference_due": {
      // 추가 금액과 기한은 꺼낼 때 DB 가 정한 값이다(INV-N18, 2026-12-09). 금액이 없으면 만들지 않는다 — 금액 없는 추가 결제 안내를 보내지 않는다.
      // 기한은 검수 완료 스캔 뒤에만 정해진다(payment INV-M13) — 그 전이면 날짜 대신 「7일 안에」로 쓴다
      if (amountKrw === null || !Number.isInteger(amountKrw) || amountKrw <= 0) throw new Error("추가 결제 요청에 추가 금액이 없다");
      const facts: MailFact[] = [{ label: "추가 금액", value: won(amountKrw) }];
      // 결제 기한은 시각까지 쓴다 — 기한이 그날 중 어느 시각이라 날짜만 쓰면 그날 저녁엔 이미 늦다(2026-12-14 사용자 「추천으로」, INV-N1)
      if (dueAt) facts.push({ label: "결제 기한", value: formatDeadline(dueAt) });
      return {
        subject: "[팬꾹] 상자 크기에 따른 추가 결제 안내",
        heading: "추가 결제를 진행해 주세요",
        preheader: "추가 결제를 완료하면 크리에이터에게 발송합니다.",
        body: [
          "보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.",
          "추가 결제를 완료하면 크리에이터에게 발송합니다.",
          dueAt ? "결제 기한까지 결제하지 않으면 보내신 주소로 반송됩니다." : "7일 안에 결제하지 않으면 보내신 주소로 반송됩니다.",
        ],
        facts: [...facts, ...orderFact],
        buttonLabel: "추가 결제하기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "revgift_box_invoice": {
      // 선물함 결제 요청(INV-N27, 2026-12-14). 금액·기한은 꺼낼 때 DB 가 정한 값이다 — 둘 중 하나라도 없으면 만들지 않는다(금액·기한 없는 결제 요청을 보내지 않는다).
      // 「도착해 실측을 마쳤다」는 소식을 큰 제목으로 올리고(화면 문구 규칙 5) 설명에는 기한과 기한을 넘겼을 때의 결과만 둔다. 선물함 이름·팬 수는 링크로 여는 지금 할 일 카드에서 본다
      if (amountKrw === null || !Number.isInteger(amountKrw) || amountKrw <= 0) throw new Error("선물함 결제 요청에 결제 금액이 없다");
      if (!dueAt) throw new Error("선물함 결제 요청에 결제 기한이 없다");
      // 결제 기한은 시각까지(2026-12-14 사용자 「추천으로」 — 날짜만 쓰면 그날 저녁엔 이미 늦다)
      const due = formatDeadline(dueAt);
      return {
        subject: "[팬꾹] 선물함 결제 요청",
        heading: "선물함 선물이 팬꾹에 도착해 실측을 마쳤습니다",
        preheader: `${due}까지 결제해 주세요.`,
        body: [`${due}까지 결제해 주세요.`, "기한까지 결제하지 않으면 선물을 착불로 돌려보냅니다."],
        // 기한은 설명 문장에 한 번만 둔다(정보 줄에 또 쓰지 않는다 — 화면 문구 규칙 5)
        facts: [{ label: "결제 금액", value: won(amountKrw) }],
        buttonLabel: "지금 할 일 보기",
        path: CREATOR_ACTION_CENTER_HREF,
      };
    }
    case "payment_done":
      // 결제 완료 — 상자 보내는 방법 안내(INV-N23, 2026-12-11 req-fankkuk-20261211-1). 금액·크리에이터 이름은 쓰지 않는다.
      // 상자 보낼 기한(결제 완료 + 30일)은 꺼낼 때 DB 가 정한 값(due_at). 옛 줄처럼 비어 있으면 날짜 대신 「결제 후 30일」로 쓴다.
      // 받는 주소(사무실 주소 + 상자별 6자리)는 본문에 넣지 않는다 — 알림 본문에 6자리가 나오지 않고(inbound-address-code INV-C2),
      // 승인 전 주문은 「먼저 보내기」를 눌러야 주소가 나온다(approval-signature INV-S9). 주소는 링크로 여는 선물 상세에서 본다
      return {
        subject: "[팬꾹] 결제 완료 및 상자 보내는 방법 안내",
        heading: "선물 보내기 결제가 완료되었습니다",
        preheader: "이제 선물 상자를 팬꾹 사무실로 보내 주세요.",
        body: [
          "이제 선물 상자를 팬꾹 사무실로 보내 주세요.",
          "받는 주소와 상자마다 다른 6자리 코드는 아래 버튼을 눌러 선물 상세에서 확인할 수 있습니다.",
          dueAt
            ? "상자 보낼 기한까지 팬꾹에 도착하지 않은 상자는 접수가 종료되고, 그 상자의 결제 금액은 환불됩니다."
            : "결제 후 30일이 지나도 팬꾹에 도착하지 않은 상자는 접수가 종료되고, 그 상자의 결제 금액은 환불됩니다.",
        ],
        facts: dueAt ? [{ label: "상자 보낼 기한", value: formatMonthDayKo(dueAt) }, ...orderFact] : orderFact,
        buttonLabel: "받는 주소 확인하기",
        path: `/gifts/${orderNo}`,
      };
    case "gift_approved": {
      // 승인함(INV-N24) — 승인한 크리에이터의 공개 이름(DB 가 꺼낸 줄의 값). 없으면 만들지 않는다 — 누가 승인했는지가 이 알림의 내용이다
      const creator = senderName?.trim();
      if (!creator) throw new Error("승인 알림에 승인한 크리에이터 이름이 없다");
      return {
        subject: "[팬꾹] 선물 승인 안내",
        heading: `${creator}님이 선물을 승인했습니다`,
        preheader: "아직 보내지 않은 상자가 있다면 받는 주소를 확인해 보내 주세요.",
        body: ["아직 보내지 않은 상자가 있다면 선물 상세에서 받는 주소를 확인해 보내 주세요."],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "inquiry_reply":
      // 문의 답변(INV-N25) — 문의 제목·내용·답변 내용을 쓰지 않는다
      return {
        subject: "[팬꾹] 문의 답변 안내",
        heading: "1:1 문의에 답변이 등록되었습니다",
        preheader: "답변은 로그인 후 확인해 주세요.",
        body: ["답변은 로그인 후 확인해 주세요."],
        buttonLabel: "답변 보기",
        path: MY_INQUIRIES_PATH,
      };
    case "channel_verify":
      // 채널 인증 안내(INV-N26) — 메일만. 받는 크리에이터의 닉네임(인사)과 채널 인증 화면 링크뿐
      return {
        subject: "[팬꾹] 채널 인증 안내",
        heading: "본인 채널 인증을 마쳐 주세요",
        preheader: "본인 채널 인증을 마쳐야 팬의 선물을 받을 수 있습니다.",
        body: ["본인 채널 인증을 마쳐야 팬의 선물을 받을 수 있습니다.", "채널 소개에 팬꾹 링크를 올린 뒤 아래 버튼에서 인증을 요청해 주세요."],
        buttonLabel: "채널 인증하기",
        path: CREATOR_CHANNEL_VERIFY_PATH,
      };
    case "gift_reply": {
      const creator = senderName?.trim();
      return {
        subject: "[팬꾹] 선물 답장 안내",
        heading: creator ? `${creator}님이 ${nickname}님의 선물에 답장을 보냈습니다` : "보내신 선물에 답장이 도착했습니다",
        preheader: "답장은 로그인 후 확인할 수 있습니다.",
        body: [],
        facts: orderFact,
        buttonLabel: "답장 보기",
        path: `/gifts/${orderNo}`,
      };
    }
    case "gift_received":
      return {
        subject: "[팬꾹] 선물 수령 확인 안내",
        heading: "크리에이터가 선물을 받았다고 확인했습니다",
        preheader: "크리에이터가 선물을 받았다고 확인했습니다.",
        body: [],
        facts: orderFact,
        buttonLabel: "선물 보기",
        path: `/gifts/${orderNo}`,
      };
    case "return_address":
    case "return_address_reminder": {
      const path = REVGIFT_ORDER_NO.test(orderNo) ? CREATOR_ACTION_CENTER_HREF : `/gifts/${orderNo}`;
      if (kind === "return_address") {
        return {
          subject: "[팬꾹] 반송 주소 확인 요청",
          heading: "반송할 상자가 있습니다",
          preheader: "30일 안에 확인하지 않으면 상자가 처분됩니다.",
          body: ["상자를 돌려받을 주소를 확인해 주세요.", "30일 안에 확인하지 않으면 상자가 처분됩니다."],
          facts: orderFact,
          buttonLabel: "반송 주소 확인하기",
          path,
        };
      }
      if (!disposeDueAt) throw new Error("반송 주소 재알림에 처분 예정 시각이 없다");
      const last = round === 3;
      const due = `${formatMonthDayKo(disposeDueAt)}까지 확인하지 않으면 상자가 처분됩니다.`;
      return {
        subject: last ? "[팬꾹] 상자 처분 예정 안내" : "[팬꾹] 반송 주소 확인 기한 안내",
        heading: last ? "5일 뒤 상자가 처분됩니다" : "상자를 돌려받을 주소가 아직 확인되지 않았습니다",
        preheader: due,
        body: ["반송 주소를 확인해 주세요.", due],
        facts: orderFact,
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
  if (kind === "shipped" && orderNo === "") return "creator";
  if (kind === "status_digest" || kind === "inquiry_reply") return recipientIsCreator ? "creator" : "fan";
  return NOTIFICATION_POLICY[kind].audience;
}

export function buildNotificationBody(input: NotificationBodyInput): NotificationBody {
  // 묶음 알림은 주문번호를 쓰지 않는다 — 넘어와도 본문·링크에 넣지 않는다(INV-NB3). 역조공 출고는 주문번호가 없다(INV-NB6)
  const orderless = isOrderless(input.kind) || isRevgiftShipped(input);
  const orderNo = orderless ? "" : (input.orderNo ?? "");
  if (!orderless && !ORDER_NO.test(orderNo)) throw new Error("알림 링크에 넣을 주문번호 형식이 아니다");
  const origin = siteOrigin(input.appOrigin);
  const d = draftOf(input, orderNo);
  const link = `${origin}${d.path}`;
  // 메일은 공통 양식(shared/api/mail/layout — design-rules 52절, 2026-12-05 사용자 「메일도 해」): 인사 · 큰 제목 · 설명 · 정보 줄 · 버튼 · 작은 안내 · 끝 줄.
  // 꼭 가는 알림이라는 안내는 두지 않는다 — 이메일을 끈 사람에게는 꼭 가는 알림도 메일로 가지 않는다(INV-N6, 2026-12-03)
  // 텍스트판은 링크 이름 아래 주소, HTML판은 버튼·링크 이름이 눌리는 링크다
  const mail: MailContent = {
    preheader: d.preheader,
    greeting: `안녕하세요, ${input.nickname}님.`,
    heading: d.heading,
    body: d.body,
    ...(d.facts ? { facts: d.facts } : {}),
    action: { text: d.buttonLabel, href: link },
    // 결제 취소는 링크가 그 선물을 가리키지 않고, 문의 답변·채널 인증 안내는 선물 이야기가 아니다
    notes: input.kind === "payment_canceled" ? [NO_DETAIL] : input.kind === "inquiry_reply" || input.kind === "channel_verify" ? [] : [NO_DETAIL, SEE_LINK],
    footer: mailFooterLines(origin, audienceOf(input, orderNo)),
  };
  return {
    subject: d.subject,
    text: renderMailText(mail),
    html: renderMailHtml(mail, { assetOrigin: origin }),
    buttonLabel: d.buttonLabel,
    link,
  };
}

/** 받는 사람별 경로가 정해진 종류인가 — 배송중·수령은 택배사 연결 때 정한다(INV-N12) */
export function kindHasPath(kind: NotificationKind): boolean {
  return kind !== "in_transit" && kind !== "delivered";
}
