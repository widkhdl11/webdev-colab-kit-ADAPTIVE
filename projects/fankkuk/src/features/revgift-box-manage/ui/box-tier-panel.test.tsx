import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyBox, PriceTable } from "@/entities/revgift-box/api/box-reads";
import { CHOSEN_TIERS, estimateKrw, TIER_NAME } from "@/entities/revgift-box/model/box-tiers";

// 상자 고르기 — 선물함 마감 2단계 (revgift-box INV-GB1 S1c · UX 명세 creator-revgifts-new 「2026-12-09 배치 다시 짜기」) — 한 번에 고르기 라디오 넷 · 팬마다 네 칸 · 아래 고정 줄.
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
const radio = (t: string) => host.querySelector<HTMLInputElement>(`input[type=radio][value=${t}]`)!;
/** 팬마다 네 칸 — 그 팬의 눌린 칸 이름(없으면 null) */
const pressed = (nick: string) => host.querySelector(`[role=group][aria-label="${nick} 상자"] [aria-pressed=true]`)?.textContent ?? null;
const seg = (nick: string, tier: string) => [...host.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${nick} 상자"] button`)].find((b) => b.textContent === tier)!;
const dock = () => host.querySelector("[class*=cDockSum]")!.textContent;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

describe("상자 고르기", () => {
  it("한 번에 고르기는 라디오 카드 넷 — 누르면 모든 팬이 그 크기, 고른 카드에 「N명」, 「다음」이 풀린다", async () => {
    expect(host.querySelectorAll("input[type=radio]")).toHaveLength(CHOSEN_TIERS.length);
    expect(button("다음")!.getAttribute("aria-disabled")).toBe("true");
    for (const t of CHOSEN_TIERS) {
      await act(async () => radio(t).click());
      expect(radio(t).checked).toBe(true);
      expect([pressed("별빛"), pressed("달토끼")]).toEqual([TIER_NAME[t], TIER_NAME[t]]);
      expect(radio(t).closest("label")!.textContent).toContain("2명");
    }
    expect(button("다음")!.getAttribute("aria-disabled")).toBe(null);
    expect(button("다음")!.hasAttribute("aria-describedby")).toBe(false);
    expect(host.textContent).not.toContain("모든 팬의 상자를 골라야 합니다.");
  });

  it("INV-GB1 S1c: 「대형」 한 번에 고르기 뒤 「다음」은 모든 신청의 구간을 싣는다", async () => {
    sendSubmitTiers.mockResolvedValue({ kind: "ok", data: null });
    await act(async () => radio("large").click());
    await act(async () => button("다음")!.click());
    expect(sendSubmitTiers).toHaveBeenCalledWith(BOX.id, { [A]: "large", [B]: "large" });
    expect(refresh).toHaveBeenCalled();
  });

  it("팬마다 네 칸 — 한 팬만 바꾸면 그 팬만 바뀌고 「따로 정한 팬」 수가 늘며, 그 칩을 누르면 그 팬만 보인다", async () => {
    await act(async () => radio("small").click());
    expect(button("따로 정한 팬 0")).toBeDefined();
    await act(async () => seg("달토끼", TIER_NAME.medium).click());
    expect([pressed("별빛"), pressed("달토끼")]).toEqual([TIER_NAME.small, TIER_NAME.medium]);
    await act(async () => button("따로 정한 팬 1")!.click());
    expect(host.querySelector('[aria-label="별빛 상자"]')).toBeNull();
    expect(host.querySelector('[aria-label="달토끼 상자"]')).not.toBeNull();
    sendSubmitTiers.mockResolvedValue({ kind: "ok", data: null });
    await act(async () => button("다음")!.click());
    expect(sendSubmitTiers).toHaveBeenCalledWith(BOX.id, { [A]: "small", [B]: "medium" });
  });

  it("「다음」은 모든 팬의 크기가 정해져야 눌린다 — 막힌 동안 초점은 받고(aria-disabled) 이유 한 줄을 잇는다", async () => {
    await act(async () => seg("별빛", TIER_NAME.xsmall).click());
    const next = button("다음")!;
    expect(next.disabled).toBe(false);
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(host.querySelector(`#${next.getAttribute("aria-describedby")}`)!.textContent).toBe("모든 팬의 상자를 골라야 합니다.");
    await act(async () => button("다음")!.click());
    expect(sendSubmitTiers).not.toHaveBeenCalled();
  });

  it("아래 고정 줄의 예상 금액은 정본 계산(estimateKrw)과 같고, 택배비 + 서비스료(정가 × 인원) 계산 한 줄과 크기별 인원을 보인다", async () => {
    await act(async () => radio("small").click());
    await act(async () => seg("달토끼", TIER_NAME.large).click());
    const ship = PRICE.fees.small + PRICE.fees.large;
    const fee = PRICE.serviceFeeKrw * 2;
    expect(dock()).toContain(`예상 금액 ${won(estimateKrw(["small", "large"], PRICE))}`);
    expect(dock()).toContain(`${TIER_NAME.small} 1 · ${TIER_NAME.large} 1`);
    expect(dock()).toContain(`택배비 ${won(ship)} + 서비스료 ${won(fee)}(${won(PRICE.serviceFeeKrw)} × 2명) · 사무실 도착 후 실측해 확정됩니다`);
  });

  it("아무 상자도 고르지 않았으면 0원을 보이지 않고 「상자를 고르면 예상 금액이 나옵니다」, 고르면 금액이 나온다", async () => {
    expect(dock()).toContain("상자를 고르면 예상 금액이 나옵니다");
    expect(dock()).not.toContain("0원");
    await act(async () => radio("small").click());
    expect(dock()).not.toContain("상자를 고르면 예상 금액이 나옵니다");
    expect(dock()).toContain(`택배비 ${won(PRICE.fees.small * 2)}`);
  });

  it("초기 크리에이터 혜택이 남아 있으면 혜택 값과 「초기 크리에이터 혜택」을 적고, 남은 건수를 넘는 팬은 정가로 나눠 적는다", async () => {
    const early = { ...PRICE, earlyLeft: 1 };
    act(() => root.render(<BoxTierPanel box={BOX} price={early} />));
    await act(async () => radio("small").click());
    const n = BOX.applications.filter((a) => a.status === "selected").length;
    expect(dock()).toContain(`(초기 크리에이터 혜택 ${won(early.earlyFeeKrw)} × 1명 + ${won(early.serviceFeeKrw)} × ${n - 1}명)`);
    expect(host.textContent).toContain(`초기 크리에이터 혜택으로 이번 달 1명까지는 ${won(early.earlyFeeKrw)}입니다.`);
    // 혜택이 다 쓰였으면(남은 0건) 혜택 글자가 없다
    act(() => root.render(<BoxTierPanel box={BOX} price={PRICE} />));
    expect(host.textContent).not.toContain("초기 크리에이터 혜택");
  });

  it("검색은 닉네임으로 팬마다 줄을 거른다 — 없으면 「검색 결과가 없습니다.」 / 접기를 누르면 줄이 숨는다", async () => {
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      set.call(search, "달");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector('[aria-label="별빛 상자"]')).toBeNull();
    await act(async () => {
      set.call(search, "없는이름");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.textContent).toContain("검색 결과가 없습니다.");
    // 처음 상태: PC 용 「접기」(펼침) 하나를 누르면 목록이 숨는다
    const fold = [...host.querySelectorAll("button")].find((b) => b.textContent === "접기" && b.className.includes("foldWide"))!;
    await act(async () => fold.click());
    const after = [...host.querySelectorAll("button[aria-expanded]")];
    expect(after.map((b) => [b.textContent, b.getAttribute("aria-expanded")])).toEqual([["펼치기", "false"]]);
    expect(host.querySelector<HTMLElement>(`#${fold.getAttribute("aria-controls")}`)!.hidden).toBe(true);
  });

  it("처음 접힘은 CSS 가 폭으로 정한다 — 첫 그림에는 PC 용(펼침)·휴대폰용(접힘) 버튼이 함께 있고 목록은 hidden 이 아니다. 휴대폰용을 누르면 펼침 하나로", async () => {
    const wide = host.querySelector<HTMLButtonElement>("button[class*=foldWide]")!;
    const phone = host.querySelector<HTMLButtonElement>("button[class*=foldPhone]")!;
    expect([wide.textContent, wide.getAttribute("aria-expanded")]).toEqual(["접기", "true"]);
    expect([phone.textContent, phone.getAttribute("aria-expanded")]).toEqual(["펼치기", "false"]);
    const rows = host.querySelector<HTMLElement>(`#${wide.getAttribute("aria-controls")}`)!;
    expect(rows.hidden).toBe(false);
    expect(rows.className).toMatch(/rowsDefault/);
    await act(async () => phone.click());
    expect([...host.querySelectorAll("button[aria-expanded]")].map((b) => [b.textContent, b.getAttribute("aria-expanded")])).toEqual([["접기", "true"]]);
    expect(rows.className).not.toMatch(/rowsDefault/);
  });

  it("「다음」은 고정 줄의 마지막 버튼(오른쪽 끝 자리)", () => {
    const next = button("다음")!;
    expect(next.parentElement!.lastElementChild).toBe(next);
    expect(next.parentElement!.className).toMatch(/cDockRow/);
  });

  it("INV-GB8b: 「이전 단계」는 고정 줄의 왼쪽 버튼 — 같은 선물함의 보낼 팬 고르기(step=pick)로 가는 링크", () => {
    const prev = [...host.querySelectorAll("a")].find((a) => a.textContent === "이전 단계")!;
    expect(prev.getAttribute("href")).toBe(`/creator/revgift-boxes/${BOX.id}?step=pick`);
    expect(prev.parentElement!.className).toMatch(/cDockRow/);
    expect(prev.parentElement!.querySelector("a, button")).toBe(prev);
  });

  it("단계 표시: 「마감하기」는 끝남, 지금 단계는 「2 상자 고르기」", () => {
    const steps = host.querySelector("ol[aria-label='진행 단계']")!;
    expect(steps.textContent).toContain("마감하기");
    expect(steps.querySelector("[aria-current=step]")!.textContent).toBe("2상자 고르기");
    expect(steps.querySelectorAll("button, a")).toHaveLength(0);
  });
});
