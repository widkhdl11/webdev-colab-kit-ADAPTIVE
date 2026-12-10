import { describe, expect, it } from "vitest";
import { appendPage, groupByDay, parcelBriefFromRows, stagePageFromBody, stagePageFromRows, type StageRow } from "./stage-list";

const ROW = {
  qr: "Q-000001",
  kind: "gift",
  order_no: "FC-1",
  sender_nickname: "별빛",
  receiver_name: "하루",
  tier: "small",
  item: "앨범",
  state: "labeled",
  next_step: "inspect",
  entered_at: "2026-12-09T15:30:00Z",
  total_count: 3,
};

function row(qr: string, enteredAt: string | null): StageRow {
  return { qr, kind: "gift", orderNo: qr, sender: null, receiver: null, tier: null, item: null, state: "labeled", nextStep: "inspect", enteredAt };
}

describe("작업대 단계별 목록 읽기 (office-workflow INV-W18)", () => {
  it("INV-W18: DB 줄을 읽고 전체 건수를 같이 돌려준다(말없이 잘리지 않게)", () => {
    expect(stagePageFromRows([ROW])).toEqual({
      rows: [{ qr: "Q-000001", kind: "gift", orderNo: "FC-1", sender: "별빛", receiver: "하루", tier: "small", item: "앨범", state: "labeled", nextStep: "inspect", enteredAt: "2026-12-09T15:30:00Z" }],
      total: 3,
    });
    // bigint 건수는 문자열로 올 수 있다
    expect(stagePageFromRows([{ ...ROW, total_count: "3" }])?.total).toBe(3);
    expect(stagePageFromRows([])).toEqual({ rows: [], total: 0 });
  });
  it("INV-W18: 입고 대기의 송장 없는 상자(no_waybill, QR 없음)도 읽는다", () => {
    expect(stagePageFromRows([{ ...ROW, qr: null, state: "no_waybill", next_step: "wait_waybill", tier: "medium" }])?.rows[0]).toMatchObject({ qr: null, state: "no_waybill" });
  });
  it("INV-W18: 전체 건수가 받은 줄보다 적거나 꼴이 다르면 null — 짐작해 그리지 않는다", () => {
    expect(stagePageFromRows([{ ...ROW, total_count: 0 }])).toBeNull();
    expect(stagePageFromRows([{ ...ROW, state: "flying" }])).toBeNull();
    expect(stagePageFromRows([{ ...ROW, kind: "giftbox" }])).toBeNull();
    expect(stagePageFromRows({ rows: [] })).toBeNull();
  });
  it("INV-W18: 화면이 받은 응답 본문도 같은 꼴만 받는다", () => {
    const page = stagePageFromRows([ROW]);
    expect(stagePageFromBody({ page })).toEqual(page);
    expect(stagePageFromBody({ page: { rows: [], total: -1 } })).toBeNull();
    expect(stagePageFromBody({})).toBeNull();
  });
});

describe("날짜로 묶기 (office-workflow INV-W18 — 그 단계에 든 날, 오래된 날 위)", () => {
  it("INV-W18: 서울 날짜로 묶는다 — UTC 15시는 서울 다음 날 0시다", () => {
    const groups = groupByDay([row("Q-1", "2026-12-09T14:59:00Z"), row("Q-2", "2026-12-09T15:00:00Z"), row("Q-3", "2026-12-10T03:00:00Z")]);
    expect(groups.map((g) => [g.day, g.rows.map((r) => r.qr)])).toEqual([
      ["2026-12-09", ["Q-1"]],
      ["2026-12-10", ["Q-2", "Q-3"]],
    ]);
  });
  it("INV-W18: 들어온 순서(DB 가 오래된 것부터 준다)를 지키고, 시각이 없는 줄은 맨 끝 묶음", () => {
    const groups = groupByDay([row("Q-1", null), row("Q-2", "2026-12-08T01:00:00Z"), row("Q-3", "2026-12-09T01:00:00Z")]);
    expect(groups.map((g) => g.day)).toEqual(["2026-12-08", "2026-12-09", null]);
    expect(groups.at(-1)?.rows.map((r) => r.qr)).toEqual(["Q-1"]);
  });
  it("INV-W18: 빈 목록은 빈 묶음", () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe("「더 보기」로 붙이기", () => {
  it("INV-W18: 뒤 쪽을 붙이고 새 전체 건수를 쓴다. 사이에 목록이 바뀌어 같은 상자가 다시 오면 뒤의 것을 버린다", () => {
    const merged = appendPage({ rows: [row("Q-1", null), row("Q-2", null)], total: 4 }, { rows: [row("Q-2", null), row("Q-3", null)], total: 5 });
    expect(merged.rows.map((r) => r.qr)).toEqual(["Q-1", "Q-2", "Q-3"]);
    expect(merged.total).toBe(5);
  });
});

describe("확인창의 상자 요약 (office-workflow INV-W18, 요청 결정 4)", () => {
  it("INV-W18: 한 줄이면 요약, 없거나 꼴이 다르면 null", () => {
    const r = { qr: "Q-000001", kind: "revgift", order_no: "FR-1", receiver_name: "팬", item: null, state: "label_printed" };
    expect(parcelBriefFromRows([r])).toEqual({ qr: "Q-000001", kind: "revgift", orderNo: "FR-1", receiver: "팬", item: null });
    expect(parcelBriefFromRows([])).toBeNull();
    expect(parcelBriefFromRows([r, r])).toBeNull();
    expect(parcelBriefFromRows([{ ...r, kind: "box" }])).toBeNull();
  });
});
