import { describe, expect, it } from "vitest";
import { waitingGiftBoxesFromRows } from "./waiting-boxes";

// revgift-box INV-GB27: 「상자를 기다리는 선물함」 답의 꼴 — 정해진 칸 밖의 값(팬 정보·초대 토큰)이 오면 화면에 넘기지 않는다.
const row = {
  id: "00000000-0000-4000-8000-000000000001",
  creator_name: "하루",
  name: "겨울 선물함",
  status: "awaiting_box",
  inbound_code: "K7M3QA",
  closed_at: "2026-12-10T01:00:00Z",
  fan_count: 2,
  carton_count: 3,
  cartons_received: 1,
  measured_count: 0,
};

describe("INV-GB27 waitingGiftBoxesFromRows", () => {
  it("INV-GB27: 정해진 열 칸을 화면 값으로 옮긴다 — 6자리는 전체 그대로", () => {
    expect(waitingGiftBoxesFromRows([row])).toEqual([
      { id: row.id, creatorName: "하루", name: "겨울 선물함", status: "awaiting_box", inboundCode: "K7M3QA", closedAt: row.closed_at, fanCount: 2, cartonCount: 3, cartonsReceived: 1, measuredCount: 0 },
    ]);
    expect(waitingGiftBoxesFromRows([])).toEqual([]);
  });

  it("INV-GB27 (실패경로): 팬 닉네임·초대 토큰 같은 칸이 섞이면 받지 않는다", () => {
    expect(waitingGiftBoxesFromRows([{ ...row, nickname: "별빛" }])).toBeNull();
    expect(waitingGiftBoxesFromRows([{ ...row, invite_token: "abcdefghijklmnopqrstuv" }])).toBeNull();
  });

  it("INV-GB27 (실패경로): 목록에 들어오지 않는 상태(명세서 뒤·취소)는 꼴 오류", () => {
    for (const status of ["open", "invoiced", "cancelled", "returning"]) {
      expect(waitingGiftBoxesFromRows([{ ...row, status }])).toBeNull();
    }
  });
});
