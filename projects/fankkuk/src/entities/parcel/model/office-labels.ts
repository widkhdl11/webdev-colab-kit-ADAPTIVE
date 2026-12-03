import type { HoldReason } from "./office-lists";
import type { NextStep, OfficeTier, ParcelKind, ParcelState } from "./office-parcel";

// 사무실 상자의 화면 문구 (design-rules 8절·8-1, 시안 admin/parcels.html). 상태를 바꾸는 버튼 대신
// 「다음 단계」에 무엇을 스캔하면 되는지만 쓴다(office-workflow INV-W1).

export const KIND_LABEL: Record<ParcelKind, string> = { gift: "팬 선물", revgift: "팬에게 보내기" };

export const TIER_LABEL: Record<OfficeTier, string> = { small: "소형", medium: "중형", large: "대형", oversize: "대형 초과" };

export type StateTone = "plain" | "warn" | "brand" | "ink";

export const STATE_LABEL: Record<ParcelState, { text: string; tone: StateTone }> = {
  no_waybill: { text: "송장 대기", tone: "plain" },
  awaiting: { text: "입고 대기", tone: "plain" },
  received: { text: "라벨 붙이기 대기", tone: "warn" },
  labeled: { text: "검수 대기", tone: "warn" },
  inspected: { text: "검수 완료", tone: "brand" },
  // 추적기 아님 블루투스·RF 상자의 크리에이터 확인 대기(2026-10-12 (2) D3 ②). DB 값은 옛 「보관」 이름 그대로
  held: { text: "크리에이터 확인 대기", tone: "warn" },
  return_waiting: { text: "반송 대기", tone: "warn" },
  return_printed: { text: "반송 송장 출력함", tone: "warn" },
  returned: { text: "반송함", tone: "ink" },
  label_printed: { text: "송장 출력함", tone: "brand" },
  shipped: { text: "출고함", tone: "plain" },
  // 추적기 보관·신고 보관·경찰 인계(office-workflow INV-W14) — 용어집 4절 운영자 열(카드 d102)
  tracker_held: { text: "추적기 보관", tone: "warn" },
  report_held: { text: "신고 보관", tone: "warn" },
  police_handed: { text: "경찰 인계", tone: "ink" },
  // 처분 대상·처분(office-workflow INV-W15) — 용어집 4절 운영자 열(카드 d102)
  dispose_due: { text: "처분 대상", tone: "warn" },
  disposed: { text: "처분", tone: "ink" },
};

/** 목록의 「다음 단계」 칸. 빈 문자열이면 할 일이 없다. */
export const NEXT_STEP_TEXT: Record<NextStep, string> = {
  wait_waybill: "팬이 송장번호를 넣으면 입고할 수 있어요",
  scan_inbound: "원래 송장을 스캔하면 입고돼요",
  confirm_label: "입고 화면에서 라벨 QR 스캔해 붙임 확인",
  inspect: "검수 화면에서 QR 스캔 뒤 검수 기록",
  print_label: "출고 화면에서 QR 스캔",
  wait_approval: "크리에이터 승인을 기다려요",
  wait_difference: "팬의 차액 결제를 기다려요",
  wait_accept: "팬의 받기를 기다려요",
  wait_expiry: "자동 처리 대기(반송 예정)",
  held: "크리에이터가 받기·거절을 고르면 위 목록에서 처리해요(7일이 지나면 고른 쪽대로, 고르지 않았으면 반송 대기)",
  on_hold: "보류 중이라 출고하지 않아요 — 보류 상자 화면에서 확인",
  print_return: "출고 화면에서 QR 스캔하면 반송 송장 출력",
  confirm_return: "출고 화면에서 반송 송장 바코드 스캔",
  enter_waybill: "출고 화면에서 QR 스캔 뒤 운송장 번호 입력(대표)",
  confirm_shipment: "출고 화면에서 출력한 송장 바코드 스캔",
  // 추적기 보관·신고 보관(INV-W14)
  tracker_held: "크리에이터가 신고하기·신고하지 않기를 고르면 위 목록에서 처리해요(7일이 지나면 고른 쪽대로, 고르지 않았으면 반송 대기)",
  report_held: "출고 화면에서 QR 스캔 뒤 경찰 인계 기록",
  // 보낸 사람의 반송 주소 확인 기다림 · 처분 기록(office-workflow INV-W15)
  wait_return_address: "반송 주소 확인 전 — 보낸 사람이 확인하면 반송 송장을 출력할 수 있어요",
  record_disposal: "출고 화면에서 QR 스캔 뒤 처분 기록",
  done: "",
};

/** 보류 사유 (inbound-address-code INV-C5·C7·C8). 운영자 화면에만 쓴다 — 팬·크리에이터 화면에는 보류 목록이 없다(INV-C10). */
export const HOLD_REASON_LABEL: Record<HoldReason, string> = {
  no_code: "팬꾹 주소 6자리 없음",
  unknown_code: "발급되지 않은 6자리",
  void_code: "무효가 된 6자리(거절·반려·취소)",
  used_code: "이미 쓰인 6자리(첫 상자 출고 뒤)",
  code_dispute: "같은 6자리 분쟁",
  barcode_bound: "다른 상자에 묶인 송장",
  waybill_dispute: "같은 송장번호 분쟁",
  not_mine: "주인이 「제가 보낸 게 아니에요」",
  detached: "주문에서 떼어 낸 상자",
};
