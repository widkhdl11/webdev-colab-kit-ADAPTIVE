import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyBox } from "@/entities/revgift-box/api/box-reads";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { BoxManagePage } from "./box-manage-page";
import { BoxSendSection } from "./box-send-section";

// 선물함 「이전 단계」 화면 갈래 (revgift-box INV-GB8b) — 주소 ?step=pick 과 큰 상자 보내기의 버튼 노출 조건

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const BOX: MyBox = {
  id: "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10",
  name: "겨울 선물",
  description: null,
  capacity: 2,
  isPublic: false,
  status: "closed",
  inviteToken: null,
  createdAt: "2026-11-08T01:00:00Z",
  endedAt: null,
  inboundCode: null,
  cartonCount: null,
  cartonsReceived: 0,
  invoice: null,
  applications: [
    { id: "0d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f", nickname: "별빛", appliedAt: "2026-11-08T02:00:00Z", status: "selected", chosenTier: null, waitlistNo: null, addressKept: true },
  ],
};

const page = (box: MyBox, step?: "pick") =>
  act(() =>
    root.render(
      <BoxManagePage box={box} step={step} officeAddress={null} price={{ fees: { xsmall: 3000, small: 3500, medium: 4400, large: 5500 }, serviceFeeKrw: 1000, earlyFeeKrw: 300, earlyLeft: 0 }} cards={[]} clientKey="" notice={null as never} now="2026-11-09T00:00:00Z" deliverySource={null as never} />,
    ),
  );
const buttons = () => [...host.querySelectorAll("button, a")].map((b) => b.textContent);

describe("선물함 이전 단계 갈래 (INV-GB8b)", () => {
  it("INV-GB8b ①: 마감한 선물함에 step=pick 이면 보낼 팬 정하기, 없으면 상자 선택", () => {
    page(BOX, "pick");
    expect(buttons()).toContain("상자 고르기");
    expect(buttons()).not.toContain("다음");
    act(() => root.unmount());
    root = createRoot(host);
    page(BOX);
    expect(buttons()).toContain("다음");
    expect(buttons()).not.toContain("상자 고르기");
  });

  it("INV-GB8b ① (실패경로): 마감이 아닌 선물함은 step=pick 이어도 보낼 팬 정하기를 다시 그리지 않는다", () => {
    page({ ...BOX, status: "awaiting_box", inboundCode: "123456", cartonCount: 1 }, "pick");
    expect(host.querySelector("h2")?.textContent ?? "").not.toMatch(/신청한 팬/);
    expect(buttons().some((b) => b?.includes("상자 고르기"))).toBe(false);
    expect(buttons()).toContain("이전 단계");
  });

  it("INV-GB8b ②: 큰 상자 보내기의 「이전 단계」는 입고 0개·6자리 있음일 때만", () => {
    const send = (b: Partial<MyBox>) => {
      act(() => root.render(<BoxSendSection box={{ ...BOX, status: "awaiting_box", inboundCode: "123456", cartonCount: 1, ...b }} cards={[]} officeAddress={null} />));
      return buttons().includes("이전 단계");
    };
    expect(send({})).toBe(true);
    expect(send({ cartonsReceived: 1 })).toBe(false);
    expect(send({ inboundCode: null })).toBe(false);
    expect(send({ status: "arrived" })).toBe(false);
  });
});
