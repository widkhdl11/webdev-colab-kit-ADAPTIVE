import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyBox, PriceTable } from "@/entities/revgift-box/api/box-reads";
import { CHOSEN_TIERS, TIER_NAME } from "@/entities/revgift-box/model/box-tiers";

// 상자 선택(2페이지, revgift-box INV-GB1 S1c · UX 명세 creator-revgifts-new 「2026-12-08 바꿀 것」) — 일괄 버튼 넷 · 「다음」은 단계 버튼 줄.
const sendSubmitTiers = vi.fn();
const refresh = vi.fn();
const push = vi.fn();
vi.mock("../api/box-requests", () => ({ sendSubmitTiers: (...a: unknown[]) => sendSubmitTiers(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

import { BoxTierPanel } from "./box-tier-panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const B = "1d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const BOX: MyBox = {
  id: "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10",
  name: "겨울 선물",
  description: null,
  capacity: 30,
  isPublic: true,
  status: "closed",
  inviteToken: null,
  createdAt: "2026-11-08T01:00:00Z",
  endedAt: null,
  inboundCode: null,
  cartonCount: null,
  cartonsReceived: 0,
  invoice: null,
  applications: [
    { id: A, nickname: "별빛", appliedAt: "2026-11-08T02:00:00Z", status: "selected", chosenTier: null, waitlistNo: null, addressKept: true },
    { id: B, nickname: "달토끼", appliedAt: "2026-11-08T03:00:00Z", status: "selected", chosenTier: null, waitlistNo: null, addressKept: true },
  ],
};
const PRICE: PriceTable = { fees: { xsmall: 3000, small: 3500, medium: 4400, large: 5500 }, serviceFeeKrw: 1000, earlyFeeKrw: 300, earlyLeft: 0 };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  for (const f of [sendSubmitTiers, refresh, push]) f.mockReset();
  act(() => root.render(<BoxTierPanel box={BOX} price={PRICE} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const selects = () => [...host.querySelectorAll<HTMLSelectElement>("select")];

describe("상자 선택", () => {
  it("일괄 버튼은 구간 넷 모두 — 누르면 모든 팬의 칸이 그 구간이 되고 「다음」이 풀린다", async () => {
    expect(button("다음")!.disabled).toBe(true);
    for (const t of CHOSEN_TIERS) {
      await act(async () => button(`전부 ${TIER_NAME[t]}`)!.click());
      expect(selects().map((s) => s.value)).toEqual([t, t]);
    }
    expect(button("다음")!.disabled).toBe(false);
  });

  it("INV-GB1 S1c: 「전부 대형」 뒤 「다음」은 모든 신청의 구간을 싣는다", async () => {
    sendSubmitTiers.mockResolvedValue({ kind: "ok", data: null });
    await act(async () => button("전부 대형")!.click());
    await act(async () => button("다음")!.click());
    expect(sendSubmitTiers).toHaveBeenCalledWith(BOX.id, { [A]: "large", [B]: "large" });
    expect(refresh).toHaveBeenCalled();
  });

  it("「다음」은 단계 버튼 줄의 마지막 버튼(오른쪽 끝 자리) — 최소 폭 줄(actions) 안이 아니다", () => {
    const next = button("다음")!;
    expect(next.parentElement!.lastElementChild).toBe(next);
    expect(next.parentElement!.className).toMatch(/stepBar/);
  });

  it("INV-GB8b: 「이전 단계」는 단계 버튼 줄의 첫 자리(왼쪽) — 같은 선물함의 보낼 팬 정하기(step=pick)로 가는 링크", () => {

    const prev = [...host.querySelectorAll("a")].find((a) => a.textContent === "이전 단계")!;
    expect(prev.getAttribute("href")).toBe(`/creator/revgift-boxes/${BOX.id}?step=pick`);
    expect(prev.parentElement!.className).toMatch(/stepBar/);
    expect(prev.parentElement!.firstElementChild).toBe(prev);
  });
});
