import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NOTIFICATION_KINDS, type NotificationKind } from "../model/delivery-policy";

// 운영자 실패 목록 읽기 (notifications INV-N10). 로그인한 운영자의 세션 클라이언트로 부른다 — 운영자가 아니면 DB 가 거부한다.
// 보이는 것은 종류·주문번호·차례·통로·상태·시도 횟수·오류 코드·끝난 시각뿐이다. 받는 사람·연락처·본문은 DB 가 돌려주지 않고,
// 응답에 다른 칸이 섞여 와도 여기서 꺼내지 않는다. 꼴이 다른 답은 오류로 던진다(빈 목록으로 보이게 하지 않는다).

const row = z.object({
  // 모르는 종류(새로 더한 알림)가 와도 화면 전체를 오류로 만들지 않는다 — 종류 코드를 그대로 보여 준다
  kind: z.string().regex(/^[a-z_]{1,40}$/),
  // 하루 묶음(notification-batching INV-NB5)은 주문을 가리키지 않아 비어 있다
  order_no: z.string().nullable(),
  round: z.number().int(),
  channel: z.enum(["email", "kakao"]),
  status: z.enum(["failed", "skipped"]),
  attempts: z.number().int(),
  error_code: z.string().nullable(),
  finished_at: z.string(),
});

export type NotificationFailure = {
  kind: string;
  orderNo: string | null;
  round: number;
  channel: "email" | "kakao";
  status: "failed" | "skipped";
  attempts: number;
  errorCode: string | null;
  finishedAt: string;
};

export async function readNotificationFailures(client: Pick<SupabaseClient, "rpc">): Promise<NotificationFailure[]> {
  const { data, error } = await client.rpc("notification_failures");
  if (error) throw new Error(`보내지 못한 알림 목록을 읽지 못했다: ${error.code}`);
  const parsed = z.array(row).safeParse(data);
  if (!parsed.success) throw new Error("보내지 못한 알림 목록의 형식이 다르다");
  return parsed.data.map((r) => ({
    kind: r.kind,
    orderNo: r.order_no,
    round: r.round,
    channel: r.channel,
    status: r.status,
    attempts: r.attempts,
    errorCode: r.error_code,
    finishedAt: r.finished_at,
  }));
}

const KIND_LABEL: Record<NotificationKind, string> = {
  approval_request: "승인 요청",
  approval_reminder: "승인 재알림",
  arrived: "입고",
  inspected: "검수",
  shipped: "출고",
  in_transit: "배송 중",
  delivered: "수령",
  // 추적기 보관 상자의 신고 선택을 크리에이터에게 묻는 알림(INV-N13, 2026-10-17) — 운영자 화면 표기(용어집 tracker_hold 행)
  hold: "추적기 보관",
  box_arrived: "상자 도착",
  hold_fan: "돌려보낼 상자",
  box_missing: "도착하지 않은 상자",
  gift_pending_box: "거절 뒤 남은 상자",
  gift_undelivered: "선물이 전해지지 못함",
  difference_due: "추가 결제 요청",
  payment_canceled: "결제 취소",
  difference_canceled: "추가 결제 취소",
  gift_reply: "답장",
  gift_received: "받았어요 확인",
  creator_check: "크리에이터 확인",
  box_no_code: "6자리 없는 상자",
  revgift_offer: "팬에게 보낸 선물 받기",
  // 반송 주소 확인·재알림(INV-N22) — 운영자 화면 표기(용어집 return_address 행)
  return_address: "반송 주소 확인",
  return_address_reminder: "반송 주소 확인 (14일 재알림)",
  status_digest: "하루 묶음",
  // 2026-12-09 알림 채널 정리(INV-N23~N26) — 스펙 표의 종류 이름
  payment_done: "결제 완료",
  gift_approved: "크리에이터가 승인함",
  inquiry_reply: "1:1 문의 답변",
  channel_verify: "채널 인증 안내",
  // 선물함 결제 요청(INV-N27, 2026-12-14) — 스펙 표의 종류 이름
  revgift_box_invoice: "선물함 결제 요청",
};

function isKnownKind(kind: string): kind is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(kind);
}

export function kindLabel(kind: string, round = 1): string {
  if (!isKnownKind(kind)) return kind;
  const base = KIND_LABEL[kind];
  // 승인 요청은 결제마다 한 통(1)이고, 끝 통(2)은 2026-12-11 전 10분 창 때 생긴 옛 줄 · 3차는 2026-10-30 전 옛 줄. 승인 재알림은 3일째(1)·6일째(2)(notification-batching INV-NB1·NB2)
  if (kind === "approval_reminder") return `${base} (${round === 2 ? "6일째" : "3일째"})`;
  if (kind !== "approval_request" || round === 1) return base;
  return `${base} (${round === 2 ? "창 끝" : "옛 3차 재알림"})`;
}

/** 일꾼과 DB 가 남기는 오류 코드 → 운영자가 읽는 말. 모르는 코드는 코드 그대로 보인다. */
const ERROR_LABEL: Record<string, string> = {
  no_contact: "알림을 꺼 두었거나 이메일·휴대폰 번호가 없어요",
  // notification-preferences INV-NP5 ⑥ (2026-12-12): 알림톡이 접수 전에 멈춰 메일로 대신 보내려 했는데 메일 주소도 없음
  no_contact_fallback: "알림톡도 이메일도 보낼 곳이 없어요",
  request_not_waiting: "보내기 전에 승인·거절·반려돼서 보내지 않았어요",
  no_waiting_requests: "보내기 전에 승인 대기가 모두 처리돼서 보내지 않았어요",
  // 선물함 결제 요청(INV-N27, 2026-12-14): 보내기 직전 이미 결제했거나·결제 확인 중이거나·결제 기한이 지남
  invoice_not_due: "보내기 전에 선물함 결제가 끝났거나 기한이 지나서 보내지 않았어요",
  // 2026-12-11 전에 건너뛴 옛 재알림 줄의 코드 — 지금은 생기지 않는다(notification-batching INV-NB2)
  approval_window_open: "10분 안에 승인 요청 알림이 이미 가서 보내지 않았어요",
  kind_not_ready: "아직 보낼 수 없는 종류예요(택배사 연결 전)",
  body_unavailable: "본문을 만들 수 없었어요(주문번호 꼴 확인)",
  contact_failed: "연락처를 읽지 못했어요",
  channel_unavailable: "카카오 알림톡 대행사가 연결되지 않았어요",
  template_missing: "이 종류의 카카오 템플릿 코드가 없어요",
  // 2026-12-03 Resend 연결 전의 기록 — 옛 줄이 남아 있어 지우지 않는다
  smtp_error: "메일 서버가 받지 않았어요",
  mail_error: "메일을 보내지 못했어요(알 수 없는 오류)",
  local_smtp_error: "로컬 메일 확인 화면이 받지 않았어요",
  resend_network: "Resend 에 연결하지 못했어요",
  resend_validation_error: "Resend 가 거부했어요 — 보내는 도메인 인증이나 키를 확인해 주세요",
  resend_rate_limit_exceeded: "Resend 초당 발송 한도를 넘었어요 — 다음 차례에 다시 보내요",
  resend_daily_quota_exceeded: "Resend 하루 발송 한도를 넘었어요",
  resend_monthly_quota_exceeded: "Resend 한 달 발송 한도를 넘었어요",
  resend_concurrent_idempotent_requests: "같은 메일이 아직 처리 중이라 다음 차례에 다시 봐요",
  fake_kakao_error: "로컬 가짜 카카오가 보내지 못했어요",
  send_failed: "보내는 중 알 수 없는 오류가 났어요",
  row_unreadable: "발송 기록을 읽지 못했어요",
  stale_requeued: "결과를 모른 채 멈춰서 다시 보냈어요",
  stale_not_delivered: "대행사 조회 결과 가지 않아서 다시 보냈어요",
};

/** Resend 키 오류(resend_<상태>_api_key) — 상태 → 운영자가 읽는 말 */
const RESEND_KEY_STATE_LABEL: Record<string, string> = {
  missing: "Resend 키가 없어요",
  invalid: "Resend 키가 틀렸어요",
  restricted: "Resend 키에 보내기 권한이 없어요",
  suspended: "Resend 키가 정지됐어요",
};

export function errorCodeLabel(code: string | null): string {
  if (!code) return "—";
  const label = ERROR_LABEL[code];
  if (label) return label;
  const keyState = /^resend_([a-z]+)_api_key$/.exec(code)?.[1];
  if (keyState && RESEND_KEY_STATE_LABEL[keyState]) return RESEND_KEY_STATE_LABEL[keyState];
  // 표에 없는 Resend 오류는 코드를 그대로 붙여 무엇이 났는지 남긴다
  const http = /^resend_http_(\d{3})$/.exec(code);
  if (http) return `Resend 오류(응답 ${http[1]})`;
  if (code.startsWith("resend_")) return `Resend 가 거부했어요(${code})`;
  return code;
}
