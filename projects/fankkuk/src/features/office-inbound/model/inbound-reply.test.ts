import { describe, expect, it } from "vitest";
import { inboundReplyFromBody } from "./inbound-reply";

describe("입고 스캔 응답 다시 읽기 (office-workflow INV-W1·W5, inbound-address-code INV-C5)", () => {
  it("INV-W1: 입고 완료 응답 — 상자 정보가 없으면 null 로 둔다", () => {
    expect(inboundReplyFromBody({ result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null })).toEqual({ result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: false, labelFailed: false });
  });
  it("INV-W18 (S18f): 부착 확인까지 했으면 labeled 를 읽고, 참이 아닌 값은 거짓으로 둔다", () => {
    expect(inboundReplyFromBody({ result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: true })).toMatchObject({ labeled: true });
    expect(inboundReplyFromBody({ result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: false })).toMatchObject({ labeled: false });
    expect(inboundReplyFromBody({ result: "received", qr: "Q-000123", orderNo: "FC-1", parcel: null, labeled: "yes" })).toBeNull();
  });
  it("INV-C5: 보류로 기록한 응답 — 사유와 닉네임 일치 여부(일치면 그 닉네임, 아니면 null)를 같이 읽는다", () => {
    expect(inboundReplyFromBody({ result: "hold", reason: "no_code", nickname: "별빛" })).toEqual({ result: "hold", reason: "no_code", nickname: "별빛" });
    expect(inboundReplyFromBody({ result: "hold", reason: "code_dispute", nickname: null })).toEqual({ result: "hold", reason: "code_dispute", nickname: null });
    expect(inboundReplyFromBody({ result: "hold", reason: "code_dispute" })).toEqual({ result: "hold", reason: "code_dispute", nickname: null });
  });
  it("INV-C5 (실패경로): 닉네임 칸이 글자가 아니면 null", () => {
    expect(inboundReplyFromBody({ result: "hold", reason: "no_code", nickname: 3 })).toBeNull();
  });
  it("INV-C5: 보류인데 대조용 값이 모자란 응답(need_details) — 바뀐 것 없음", () => {
    expect(inboundReplyFromBody({ result: "need_details", reason: "no_code" })).toEqual({ result: "need_details", reason: "no_code" });
  });
  it("INV-W5: 이미 보류로 기록한 바코드 응답", () => {
    expect(inboundReplyFromBody({ result: "hold_recorded" })).toEqual({ result: "hold_recorded" });
  });
  it("INV-W1 (실패경로): 라벨 QR 꼴이 아니거나, 모르는 결과·사유면 null", () => {
    expect(inboundReplyFromBody({ result: "received", qr: "x", orderNo: "FC-1", parcel: null })).toBeNull();
    expect(inboundReplyFromBody({ result: "hold", reason: "guess" })).toBeNull();
    expect(inboundReplyFromBody({ result: "unmatched" })).toBeNull();
    expect(inboundReplyFromBody({ result: "shipped" })).toBeNull();
    expect(inboundReplyFromBody(null)).toBeNull();
  });
});
