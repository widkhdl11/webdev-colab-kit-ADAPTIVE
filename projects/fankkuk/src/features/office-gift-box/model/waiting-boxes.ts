import { z } from "zod";

// 「상자를 기다리는 선물함」 목록 (revgift-box INV-GB27). DB 함수 office_gift_box_waiting 이 고른 선물함만 온다 —
// 마감했고 보낼 팬이 1명 이상이며 명세서 전(closed · awaiting_box · arrived · held). 팬 정보·초대 토큰은 오지 않는다.
// 6자리는 전체가 온다(운영자 목록에만, 사용자 「6자리 다 보이게」). 꼴이 다른 답은 null — 부르는 쪽이 오류로 던진다.

export const WAITING_STATUSES = ["closed", "awaiting_box", "arrived", "held"] as const;
export type WaitingStatus = (typeof WAITING_STATUSES)[number];

/** 사무실이 보는 단계 이름 — 상자를 받는 쪽에서 읽는 이름이라 크리에이터 화면 표기(「팬꾹으로 배송하기」 등)와 다르다 */
export const WAITING_STAGE_NAME: Record<WaitingStatus, string> = {
  closed: "상자 고르는 중",
  awaiting_box: "상자 기다리는 중",
  arrived: "도착 · 실측 중",
  held: "확인 필요",
};

export type WaitingGiftBox = {
  id: string;
  creatorName: string;
  name: string;
  status: WaitingStatus;
  inboundCode: string | null;
  closedAt: string | null;
  fanCount: number;
  cartonCount: number | null;
  cartonsReceived: number;
  measuredCount: number;
};

const rows = z.array(
  z
    .object({
      id: z.string().uuid(),
      creator_name: z.string(),
      name: z.string(),
      status: z.enum(WAITING_STATUSES),
      inbound_code: z.string().nullable(),
      closed_at: z.string().nullable(),
      fan_count: z.number().int(),
      carton_count: z.number().int().nullable(),
      cartons_received: z.number().int(),
      measured_count: z.number().int(),
    })
    .strict(),
);

export function waitingGiftBoxesFromRows(data: unknown): WaitingGiftBox[] | null {
  const parsed = rows.safeParse(data);
  if (!parsed.success) return null;
  return parsed.data.map((r) => ({
    id: r.id,
    creatorName: r.creator_name,
    name: r.name,
    status: r.status,
    inboundCode: r.inbound_code,
    closedAt: r.closed_at,
    fanCount: r.fan_count,
    cartonCount: r.carton_count,
    cartonsReceived: r.cartons_received,
    measuredCount: r.measured_count,
  }));
}
