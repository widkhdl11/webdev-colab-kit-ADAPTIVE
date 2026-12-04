import { z } from "zod";
import { CREATOR_ADDRESS_REGISTER_PATH, CREATOR_CHANNEL_CREATE_PATH, CREATOR_CHANNEL_VERIFY_PATH, CREATOR_SIGNATURE_LINK_PATH } from "@/shared/config/creator-paths";
import { seoulDaysUntil } from "@/shared/lib/format/datetime";
import type { ActionItem } from "./action-items";

// 크리에이터 처리할 일 (action-center INV-J5~J8). DB 읽기 함수 하나(my_creator_action_items)의 줄을 그대로 쓴다 — 저장된 목록이 아니라
// 읽을 때마다 원천(확인 대기 상자·승인 요청·보낸 몫·보낸 팬 선물)에서 계산한 결과다. 사이드바 숫자·홈 한 줄·처리할 일 화면은
// 모두 이 배열 하나에서 나오고, 숫자는 배열 길이다(J6) — 승인 요청이나 확인 대기 상자만 따로 세는 길을 만들지 않는다.
// 판(board)과 순서도 DB 가 정한다 — 받은 선물(블루투스 → 승인, 기한 짧은 순) · 보낸 선물(보낸 날 이른 순). 화면은 순서를 바꾸지 않는다.

/** 크리에이터 처리할 일 화면 주소 — 승인 요청·확인할 선물 알림 링크도 이곳이다(notifications INV-N9) */
export const CREATOR_ACTION_CENTER_HREF = "/creator/actions";
/** 승인 서명 연결 화면 — 상세 설정의 「승인 서명」 줄이 여는 곳과 같은 주소(shared/config/creator-paths 한 곳에서 가져온다) */
export const CREATOR_SIGNATURE_LINK_HREF = CREATOR_SIGNATURE_LINK_PATH;

export type CreatorCheckChoice = "accept" | "return";
/** 추적 장치 발견 줄의 선택 — report 신고하기 · no_report 신고하지 않기(office-workflow INV-W14) */
export type TrackerReportChoice = "report" | "no_report";

/** 그 팬이 이 크리에이터에게 보낸 지난 주문 수와 그중 검수 통과·반송 수(decline-block INV-D11) — 주문 쪽 PriorGiftHistory 와 같은 꼴 */
export type PriorHistory = { gifts: number; passed: number; returned: number };

/** 블루투스 발견 — 크리에이터 확인 대기 상자 하나(office-workflow INV-W13). choice 가 있으면 「받기 선택」·「거절 선택」과 취소 */
export type BluetoothItem = {
  kind: "bluetooth";
  orderNo: string;
  boxSeq: number;
  boxCount: number;
  nickname: string;
  itemKind: string;
  tier: string;
  bluetooth: boolean;
  rf: boolean;
  choice: CreatorCheckChoice | null;
  sentAt: string;
  receivedAt: string | null;
  dueAt: string;
  priorHistory: PriorHistory;
};

/** 추적 장치 발견 — 추적기 보관 상자 하나(office-workflow INV-W14, action-center INV-J5). 칸은 블루투스 발견과 같고 선택지만 다르다.
 *  주문이 끝나도 운영자 처리 전·기한 전이면 남는다 */
export type TrackerItem = Omit<BluetoothItem, "kind" | "choice"> & { kind: "tracker"; choice: TrackerReportChoice | null };

/** 승인 요청 — 주문 하나(approval-signature). 승인은 카카오톡 서명, 받지 않기는 서명 없이 */
export type ApprovalItem = {
  kind: "approval";
  orderNo: string;
  requestId: string;
  boxCount: number;
  nickname: string;
  itemKind: string;
  hasElectronicsOrMetal: boolean;
  sentAt: string;
  receivedAt: string | null;
  dueAt: string;
  priorHistory: PriorHistory;
};

/** 미확인 상자 — 보낸 역조공 몫이 늦을 때(INV-J7 — 보류 상자가 있는지와 상관없다). 칸은 받는 팬 닉네임·상자 크기·보낸 날뿐 */
export type UnconfirmedItem = { kind: "unconfirmed"; orderNo: string; shareId: string; nickname: string; tier: string; sentAt: string };

/** 보낸 팬 선물 — 크리에이터 계정이 보낸 선물의 추가 결제·도착하지 않은 상자(팬 처리할 일과 같은 판정, INV-J3) */
export type SentGiftItem =
  | { kind: "difference"; orderNo: string; boxId: string; boxLabel: string; boxSeq: number; creatorName: string; declaredTier: string; measuredTier: string; amountKrw: number; dueAt: string; sentAt: string }
  | { kind: "missing_box"; orderNo: string; boxId: string; boxLabel: string; boxSeq: number; creatorName: string; declaredTier: string; dueAt: string; sentAt: string }
  // 결제 대기(payment INV-M22 ⑤) — 크리에이터 계정이 보낸 결제 대기 주문 하나. 금액 = 처음 저장한 금액, 기한 = 처음 결제 대기 + 24시간, sentAt = 주문을 만든 때
  | { kind: "unpaid"; orderNo: string; creatorName: string; amountKrw: number; dueAt: string; sentAt: string };

/** 보낸 선물의 반송 주소 확인(office-workflow INV-W15, action-center INV-J5·J3) — 보낸 역조공 몫(shareId) 또는 보낸 팬 선물의 상자(boxId) 하나.
 *  nickname 은 몫이면 받는 팬, 팬 선물이면 받는 크리에이터. 기한 = 반송 대기 + 30일 */
export type ReturnAddressItem = {
  kind: "return_address";
  orderNo: string;
  shareId: string | null;
  boxId: string | null;
  boxSeq: number | null;
  boxLabel: string | null;
  nickname: string;
  tier: string;
  dueAt: string;
  sentAt: string;
};

/**
 * 승인 서명 연결(signup INV-U20 「크리에이터 홈 할 일」 · approval-signature INV-S16) — 연결되지 않은 크리에이터에게 하나. 주문과 상관없다.
 * 장애 대비 길로 가입했거나 번호를 바꿔 연결이 풀린 크리에이터(signup INV-U12 정함). 연결하면 다음 읽기에서 없다.
 */
export type SignatureLinkItem = { kind: "signature_link" };

/**
 * 채널 만들기(signup INV-U21) — 닉네임이 없는(채널을 만들지 않은) 크리에이터에게 하나, 맨 위. 주문과 상관없다.
 * 채널을 만들면 다음 읽기에서 없다.
 */
export type ChannelCreateItem = { kind: "channel_create" };

/**
 * 배송지 등록(signup INV-U22) — 주소가 없는 크리에이터에게 하나. 가입 4단계에서 나갔거나 그 단계가 생기기 전에 가입한 크리에이터.
 * 주소를 등록하면 다음 읽기에서 없다.
 */
export type AddressRegisterItem = { kind: "address_register" };

/**
 * 채널 인증 보안 줄(signup INV-U23) — 채널을 만들었지만 채널 인증을 마치지 않은 크리에이터에게 하나. 주문과 상관없다.
 * stage: idle = 요청 전(팬꾹 링크 전 포함) · rejected = 지난 요청이 반려됨 · waiting = 요청을 보내 확인 대기(2026-12-04 오후 — 기다리는 동안에도 선물을 받지 못하므로 줄을 남긴다).
 * 확인되면 다음 읽기에서 없다.
 */
export type ChannelVerifyStage = "idle" | "rejected" | "waiting";
export type ChannelVerifyItem = { kind: "channel_verify"; stage: ChannelVerifyStage };

/**
 * 채널 인증 보안 줄의 문장(signup INV-U23, 시안 channel-verify-gift-gate-20261204 [3] B안·[4]) — 홈 한 줄과 처리할 일 화면이 같은 문장을 쓴다.
 * 인증 전에는 선물을 받을 수 없다(creator-verification INV-V22, 2026-12-04 오후) — 보조 줄이 그 사실을 말한다.
 * 2026-12-04 밤 사용자: 제목 「사칭 방지를 위해 채널 인증을 해 주세요」·보조 「인증을 마치면 팬의 선물을 받을 수 있어요.」로 바꿈(반려 보조 줄·확인 중 줄은 그대로).
 * title = 제목, note = 보조 한 줄(반려는 반려 안내), status = 상태 뱃지 글자, keep = 좁은 화면에서도 한 줄로 묶을 제목 끝 구절(2026-12-05 — 390 폭에서 「해 주세요」만 떨어졌다).
 */
export const CHANNEL_VERIFY_LINE: Record<ChannelVerifyStage, { title: string; note: string; status: string; keep?: string }> = {
  idle: { title: "사칭 방지를 위해 채널 인증을 해 주세요", note: "인증을 마치면 팬의 선물을 받을 수 있어요.", status: "채널 인증 전", keep: "채널 인증을 해 주세요" },
  rejected: { title: "사칭 방지를 위해 채널 인증을 해 주세요", note: "지난 요청이 반려됐습니다. 사유를 확인하고 다시 요청해 주세요", status: "반려", keep: "채널 인증을 해 주세요" },
  waiting: { title: "본인 채널 인증 확인 중", note: "확인이 끝나면 선물을 받을 수 있습니다", status: "확인 중" },
};

/** 선물이 아닌 계정 줄 — 처리할 일 화면의 「계정 설정」 묶음 */
export type AccountItem = ChannelCreateItem | ChannelVerifyItem | AddressRegisterItem | SignatureLinkItem;

/** 계정 줄인지 — 주문과 상관없는 줄(키·묶음 나누기에 쓴다) */
export function isAccountItem(item: CreatorActionItem): item is AccountItem {
  return item.kind === "channel_create" || item.kind === "channel_verify" || item.kind === "address_register" || item.kind === "signature_link";
}

export type CreatorActionItem = ChannelCreateItem | ChannelVerifyItem | AddressRegisterItem | SignatureLinkItem | TrackerItem | BluetoothItem | ApprovalItem | UnconfirmedItem | SentGiftItem | ReturnAddressItem;

/** 승인 서명 연결 여부로 줄 목록을 마저 채운다 — 연결 전이면 맨 앞에 연결 줄 하나(받은 선물 판의 맨 위). 줄 수가 곧 숫자다(INV-J6) */
export function withSignatureLinkItem(items: readonly CreatorActionItem[], linked: boolean): CreatorActionItem[] {
  return linked ? [...items] : [{ kind: "signature_link" }, ...items];
}

/** 채널이 있는지로 줄 목록을 마저 채운다 — 채널이 없으면 맨 앞에 채널 만들기 줄 하나(승인 서명 연결 줄보다 위, 배송지 등록 줄보다 아래). 줄 수가 곧 숫자다(INV-J6) */
export function withChannelCreateItem(items: readonly CreatorActionItem[], hasChannel: boolean): CreatorActionItem[] {
  return hasChannel ? [...items] : [{ kind: "channel_create" }, ...items];
}

/** 채널 인증이 끝나지 않았으면(need) 맨 앞에 줄 하나 — 보안 줄이라 계정 줄 가운데 맨 위(2026-12-04, 배송지 등록보다도 위). 채널 만들기 줄과는 함께 뜨지 않는다. 줄 수가 곧 숫자다(INV-J6) */
export function withChannelVerifyItem(items: readonly CreatorActionItem[], need: { stage: ChannelVerifyStage } | null): CreatorActionItem[] {
  return need ? [{ kind: "channel_verify", stage: need.stage }, ...items] : [...items];
}

/** 주소 등록 여부로 줄 목록을 마저 채운다 — 주소가 없으면 맨 앞에 배송지 등록 줄 하나(채널 만들기 줄보다도 위 — 가입 4단계가 5단계보다 먼저, signup INV-U22). 줄 수가 곧 숫자다(INV-J6) */
export function withAddressRegisterItem(items: readonly CreatorActionItem[], registered: boolean): CreatorActionItem[] {
  return registered ? [...items] : [{ kind: "address_register" }, ...items];
}

/** 줄을 누르면 갈 곳 — 채널 만들기 줄은 가입 단계 화면, 배송지 등록 줄은 설정의 주소 칸, 승인 서명 연결 줄은 연결 화면, 나머지는 처리할 일 화면 */
export function creatorActionHref(item: CreatorActionItem): string {
  if (item.kind === "channel_create") return CREATOR_CHANNEL_CREATE_PATH;
  if (item.kind === "address_register") return CREATOR_ADDRESS_REGISTER_PATH;
  if (item.kind === "channel_verify") return CREATOR_CHANNEL_VERIFY_PATH;
  return item.kind === "signature_link" ? CREATOR_SIGNATURE_LINK_HREF : CREATOR_ACTION_CENTER_HREF;
}

const iso = z.string().min(1).transform((v) => new Date(v).toISOString());
const count = z.number().int().nonnegative();
const prior = { prior_gift_count: count, prior_passed_count: count, prior_returned_count: count };
// 줄마다 오는 칸 전체 — 그 종류가 쓰지 않는 칸은 비어 있다. 모르는 칸이 섞이면 거부한다(strict — 칸이 늘면 시험과 이 꼴을 같이 고친다, INV-J7)
const common = {
  order_no: z.string().min(1),
  request_id: z.string().nullable(),
  share_id: z.string().nullable(),
  box_id: z.string().nullable(),
  box_seq: z.number().int().nullable(),
  box_count: z.number().int().nullable(),
  box_label: z.string().nullable(),
  nickname: z.string(),
  item_kind: z.string().nullable(),
  tier: z.string().nullable(),
  measured_tier: z.string().nullable(),
  amount_krw: z.number().int().nullable(),
  has_electronics_or_metal: z.boolean().nullable(),
  bluetooth: z.boolean().nullable(),
  rf: z.boolean().nullable(),
  choice: z.enum(["accept", "return", "report", "no_report"]).nullable(),
  sent_at: iso,
  received_at: iso.nullable(),
  due_at: iso.nullable(),
  prior_gift_count: count.nullable(),
  prior_passed_count: count.nullable(),
  prior_returned_count: count.nullable(),
};
const rowShape = z.object({ ...common, kind: z.enum(["tracker", "bluetooth", "approval", "unconfirmed", "difference", "missing_box", "return_address", "unpaid"]), board: z.enum(["received", "sent"]) }).strict();
type Row = z.infer<typeof rowShape>;

const need = <T>(v: T | null, what: string): T => {
  if (v === null) throw new Error(`처리할 일 줄에 ${what} 칸이 없다`);
  return v;
};
const priorOf = (r: Row): PriorHistory => {
  const h = z.object(prior).parse(r);
  return { gifts: h.prior_gift_count, passed: h.prior_passed_count, returned: h.prior_returned_count };
};

/** 종류와 판이 맞지 않거나 필요한 칸이 빈 줄이 하나라도 있으면 예외 — 숫자와 목록이 서로 다른 줄 수를 말하지 않게 일부만 버리지 않는다(INV-J6) */
export function parseCreatorActionItems(data: unknown): CreatorActionItem[] {
  return z
    .array(rowShape)
    .parse(data ?? [])
    .map((r): CreatorActionItem => {
      const board = r.kind === "tracker" || r.kind === "bluetooth" || r.kind === "approval" ? "received" : "sent";
      if (r.board !== board) throw new Error(`처리할 일 줄의 판이 종류와 다르다: ${r.kind}`);
      if (r.kind === "tracker" || r.kind === "bluetooth") {
        const box = {
          orderNo: r.order_no,
          boxSeq: need(r.box_seq, "상자 순번"),
          boxCount: need(r.box_count, "상자 수"),
          nickname: r.nickname,
          itemKind: need(r.item_kind, "물품"),
          tier: need(r.tier, "상자 크기"),
          bluetooth: need(r.bluetooth, "블루투스"),
          rf: need(r.rf, "RF"),
          sentAt: r.sent_at,
          receivedAt: r.received_at,
          dueAt: need(r.due_at, "기한"),
          priorHistory: priorOf(r),
        };
        // 선택지는 종류의 짝 안에서만 — 다른 종류의 선택이 오면 꼴이 다른 줄이다
        if (r.kind === "tracker") {
          if (r.choice !== null && r.choice !== "report" && r.choice !== "no_report") throw new Error("추적 장치 줄의 선택이 신고하기·신고하지 않기가 아니다");
          return { kind: "tracker", ...box, choice: r.choice };
        }
        if (r.choice !== null && r.choice !== "accept" && r.choice !== "return") throw new Error("블루투스 줄의 선택이 받기·거절이 아니다");
        return { kind: "bluetooth", ...box, choice: r.choice };
      }
      if (r.kind === "approval") {
        return {
          kind: r.kind,
          orderNo: r.order_no,
          requestId: need(r.request_id, "승인 요청"),
          boxCount: need(r.box_count, "상자 수"),
          nickname: r.nickname,
          itemKind: need(r.item_kind, "물품"),
          hasElectronicsOrMetal: need(r.has_electronics_or_metal, "전자기기·금속"),
          sentAt: r.sent_at,
          receivedAt: r.received_at,
          dueAt: need(r.due_at, "기한"),
          priorHistory: priorOf(r),
        };
      }
      if (r.kind === "unconfirmed") {
        return { kind: r.kind, orderNo: r.order_no, shareId: need(r.share_id, "팬별 선물"), nickname: r.nickname, tier: need(r.tier, "상자 크기"), sentAt: r.sent_at };
      }
      if (r.kind === "return_address") {
        // 몫이거나 상자이거나 하나만 — 둘 다·둘 다 없음은 꼴이 다른 줄이다
        if ((r.share_id === null) === (r.box_id === null)) throw new Error("반송 주소 줄은 팬별 선물과 상자 중 하나만 가리킨다");
        return {
          kind: r.kind,
          orderNo: r.order_no,
          shareId: r.share_id,
          boxId: r.box_id,
          boxSeq: r.box_id === null ? null : need(r.box_seq, "상자 순번"),
          boxLabel: r.box_id === null ? null : need(r.box_label, "상자 이름"),
          nickname: r.nickname,
          tier: need(r.tier, "상자 크기"),
          dueAt: need(r.due_at, "기한"),
          sentAt: r.sent_at,
        };
      }
      if (r.kind === "unpaid") {
        return { kind: r.kind, orderNo: r.order_no, creatorName: r.nickname, amountKrw: need(r.amount_krw, "금액"), dueAt: need(r.due_at, "기한"), sentAt: r.sent_at };
      }
      const box = {
        orderNo: r.order_no,
        boxId: need(r.box_id, "상자"),
        boxLabel: need(r.box_label, "상자 이름"),
        boxSeq: need(r.box_seq, "상자 순번"),
        creatorName: r.nickname,
        declaredTier: need(r.tier, "상자 크기"),
        dueAt: need(r.due_at, "기한"),
        sentAt: r.sent_at,
      };
      if (r.kind === "difference") {
        return { kind: r.kind, ...box, measuredTier: need(r.measured_tier, "실측 크기"), amountKrw: need(r.amount_krw, "금액") };
      }
      return { kind: r.kind, ...box };
    });
}

/** 받은 선물 판(배송지 등록 · 채널 만들기 · 승인 서명 연결 · 추적 장치 발견 · 블루투스 발견 · 승인 요청)과 보낸 선물 판(미확인 상자 · 보낸 팬 선물 · 반송 주소) — 읽기가 정한 순서 그대로 나눈다(INV-J5) */
export function splitBoards(items: readonly CreatorActionItem[]): {
  received: (AccountItem | TrackerItem | BluetoothItem | ApprovalItem)[];
  sent: (UnconfirmedItem | SentGiftItem | ReturnAddressItem)[];
} {
  const received: (AccountItem | TrackerItem | BluetoothItem | ApprovalItem)[] = [];
  const sent: (UnconfirmedItem | SentGiftItem | ReturnAddressItem)[] = [];
  for (const it of items) {
    if (isAccountItem(it) || it.kind === "tracker" || it.kind === "bluetooth" || it.kind === "approval") received.push(it);
    else sent.push(it);
  }
  return { received, sent };
}

/** 남은 날 — 서울 날짜로 센다(줄·창에 보이는 기한은 서울 시간, INV-J5). 3일 이하는 강조색(design-rules 13절) */
export function daysLeftOf(dueAt: string, now: string): { text: string; soon: boolean } {
  const days = seoulDaysUntil(dueAt, now);
  return { text: days > 0 ? `${days}일 남음` : "오늘까지", soon: days <= 3 };
}

/** 승인 요청 줄에 남은 날을 보이는가 — 반려가 가까운 2일 이하만(INV-J5, 카드 fankkuk-20261030-1-d1). 기한 날짜는 늘 보인다 */
export const APPROVAL_DAYS_LEFT_SHOWN = 2;
export function approvalShowsDaysLeft(dueAt: string, now: string): boolean {
  return seoulDaysUntil(dueAt, now) <= APPROVAL_DAYS_LEFT_SHOWN;
}

/**
 * 크리에이터 계정이 보낸 선물 상세의 맨 위 「지금 할 일」 칸(action-center INV-J13 · payment INV-M22 ⑤) — 크리에이터 지금 할 일 읽기 결과(사이드바 숫자와 같은 결과, INV-J6)에서
 * 그 주문의 보낸 선물 줄(결제 대기·추가 결제·상자 찾기)을 모두 팬 칸과 같은 꼴로 옮긴다 — 같은 주문의 일이 여럿이면 모두(INV-J13).
 * 상세가 따로 「할 일이 있는가」를 계산하지 않는다. 팬 칸에 없는 sentAt 만 뗀다.
 */
export function sentGiftTodoOf(items: readonly CreatorActionItem[], orderNo: string): ActionItem[] {
  return items.flatMap((it): ActionItem[] => {
    if (!("orderNo" in it) || it.orderNo !== orderNo) return [];
    if (it.kind === "unpaid" || it.kind === "difference" || it.kind === "missing_box") {
      const { sentAt: _sentAt, ...todo } = it;
      return [todo];
    }
    return [];
  });
}
