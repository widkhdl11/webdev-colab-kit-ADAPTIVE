import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { PARCEL_TIER_LIMIT } from "@/entities/parcel/model/size-tier";
import { DIFFERENCE_DEADLINE_DAYS } from "@/entities/payment/config/difference-deadline";
import { PRICED_TIERS } from "@/entities/payment/model/price-table";
import { BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { CHOSEN_TIERS, TIER_RULE } from "@/entities/revgift-box/model/box-tiers";
import { SERVICE_PERIOD } from "@/shared/config/site-copy";
import { PricingPage } from "./pricing-page";

// 요금 안내 — 금액은 넘겨받은 DB 값으로만 적고, 크리에이터 요금은 버튼을 누른 사람에게만 펼친다(시안 pricing-editorial-20261205).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom 에는 스크롤 함수가 없다 — 펼침·닫힘 뒤 스크롤은 브라우저에서 확인한다
Element.prototype.scrollIntoView = () => {};

// 다른 값과 겹치지 않는 숫자 — 화면에 이 값이 그대로 나오는지 본다
const prices = {
  small: { priceKrw: 6111, revgiftPriceKrw: 5111, returnShippingKrw: 4111 },
  medium: { priceKrw: 8222, revgiftPriceKrw: 7222, returnShippingKrw: 5222 },
  large: { priceKrw: 12333, revgiftPriceKrw: 9333, returnShippingKrw: 6333 },
} as const;
const send = {
  fees: { xsmall: 3011, small: 3522, medium: 4533, large: 5544 },
  serviceFeeKrw: 711,
  earlyFeeKrw: 311,
  earlyMaxRank: 51,
  earlyMonthlyLines: 31,
  surcharge: { jeju: 4011, island: 5011 },
} as const;

let root: Root | null = null;
let host: HTMLDivElement;
function draw(sendPrices: typeof send | (Omit<typeof send, "earlyFeeKrw"> & { earlyFeeKrw: number }) = send) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<PricingPage prices={prices} send={sendPrices} />));
  return host;
}
afterEach(() => {
  history.replaceState(null, "", location.pathname);
  act(() => root?.unmount());
  host.remove();
  root = null;
});

const panel = () => host.querySelector<HTMLElement>("#creator-pricing")!;
const toggle = () => host.querySelector<HTMLButtonElement>('button[aria-controls="creator-pricing"]')!;

describe("요금 안내", () => {
  it("제목은 하나, 팬 요금은 넘겨받은 요금표 값", () => {
    draw();
    expect(host.querySelectorAll("h1")).toHaveLength(1);
    const items = [...host.querySelectorAll("article")].map((a) => [a.querySelector("h3")?.textContent, a.querySelector("p")?.textContent]);
    expect(items).toEqual([
      ["소형", "6,111원"],
      ["중형", "8,222원"],
      ["대형", "12,333원"],
    ]);
  });

  it("접힌 기본 화면에는 팬 선물 요금만 — 옛 역조공 요금(받는 값 − 검수비)은 쓰지 않는다(2026-10-24 카드사 심사 때 뺀 열), 서비스 제공 기간은 적는다", () => {
    draw();
    const visible = [...host.querySelectorAll<HTMLElement>(":scope > div > *")].filter((el) => !el.hidden).map((el) => el.textContent ?? "").join(" ");
    expect(visible).not.toContain("역조공");
    for (const v of ["5,111원", "7,222원", "9,333원"]) expect([v, (host.textContent ?? "").includes(v)]).toEqual([v, false]);
    expect(visible).not.toContain("3,011원");
    expect(visible).toContain(SERVICE_PERIOD);
  });

  it("처음에는 크리에이터 요금이 접혀 있고, 누르면 펼쳐 제목에 초점이 간다", async () => {
    draw();
    expect(panel().hidden).toBe(true);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    await act(async () => {
      toggle().click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(panel().hidden).toBe(false);
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.id).toBe("creator-title");
  });

  it("Escape 로 닫으면 초점이 버튼으로 돌아온다", async () => {
    draw();
    await act(async () => {
      toggle().click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    act(() => {
      panel().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(panel().hidden).toBe(true);
    expect(document.activeElement).toBe(toggle());
  });

  it("크리에이터 요금표는 택배비 + 기본 서비스료 합계, 혜택·할증도 설정값", () => {
    draw();
    const rows = [...panel().querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));
    expect(rows.map((r) => [r[0], r[2], r[3]])).toEqual([
      ["극소형", "3,011원", "3,722원"],
      ["소형", "3,522원", "4,233원"],
      ["중형", "4,533원", "5,244원"],
      ["대형", "5,544원", "6,255원"],
    ]);
    const t = panel().textContent ?? "";
    for (const v of ["711원", "311원", "51명", "31건", "+4,011원", "+5,011원"]) expect([v, t.includes(v)]).toEqual([v, true]);
  });

  it("구간 경계 숫자는 판정 상수 그대로 — 팬 요금 카드(세 변의 합·무게)와 크리에이터 표의 기준 칸", () => {
    draw();
    const cards = [...host.querySelectorAll("article")];
    expect(cards).toHaveLength(PRICED_TIERS.length);
    PRICED_TIERS.forEach((t, i) => {
      expect(cards[i].textContent).toContain(`세 변의 합 ${PARCEL_TIER_LIMIT[t].sizeCm}cm 이하`);
      expect(cards[i].textContent).toContain(`무게 ${PARCEL_TIER_LIMIT[t].weightKg}kg 이하`);
    });
    const rule = [...panel().querySelectorAll("tbody tr")].map((tr) => tr.children[1]?.textContent);
    expect(rule).toEqual(CHOSEN_TIERS.map((t) => `${TIER_RULE[t].sizeCm}cm 이하${TIER_RULE[t].weightKg}kg 이하`));
  });

  it("INV-GB18·GB19: 결제 기한은 선물함 규칙 상수의 일수, 지나면 착불 반송", () => {
    draw();
    expect(panel().textContent).toContain(
      `명세서를 받은 뒤 ${BOX_PAY_DUE_DAYS}일 안에 결제해 주세요. ${BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 착불로 돌려보냅니다.`,
    );
  });

  it("INV-GB15: 초기 서비스료가 정가보다 낮을 때만 혜택을 보이고, 정가보다 높아지지 않는다고만 적는다", () => {
    draw();
    expect(panel().textContent).toContain("초기 크리에이터 혜택");
    expect(panel().querySelector("s")?.textContent).toBe("711원");
    expect(panel().textContent).toContain("정가보다 높아지지 않습니다.");
    expect(panel().textContent).not.toContain("정가보다 낮게 유지");
    act(() => root?.unmount());
    host.remove();
    draw({ ...send, earlyFeeKrw: send.serviceFeeKrw });
    expect(panel().textContent).not.toContain("초기 크리에이터 혜택");
    expect(panel().querySelector("s")).toBeNull();
  });

  it("구역마다 주소(id)가 있다 — 팬 요금·크리에이터 요금·크기 재기·질문", () => {
    draw();
    expect([...host.querySelectorAll("section[id]")].map((el) => el.id)).toEqual(["fan-pricing", "creator-pricing", "measure", "questions"]);
  });

  it("크리에이터 요금 주소(#creator-pricing)로 열면 판이 펼쳐진 채 열린다 — 페이지 안에서 주소가 바뀔 때도", async () => {
    history.replaceState(null, "", "#creator-pricing");
    draw();
    expect(panel().hidden).toBe(false);
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    act(() => root?.unmount());
    host.remove();
    history.replaceState(null, "", location.pathname);
    draw();
    expect(panel().hidden).toBe(true);
    await act(async () => {
      history.replaceState(null, "", "#creator-pricing");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(panel().hidden).toBe(false);
  });

  it("크기·무게 예시는 판정 함수의 구간 요금, 차액 기한은 기한 상수", () => {
    draw();
    const t = host.textContent ?? "";
    expect(t).toContain("중형 8,222원");
    expect(t).toContain(`검수가 끝난 때부터 ${DIFFERENCE_DEADLINE_DAYS}일 안에`);
  });

  it("나가는 링크", () => {
    draw();
    const hrefs = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    for (const h of ["/creator/revgift-boxes/new", "/guide/creator#revgift", "/refund", "/support#inquiry-title", "/creators", "#measure"]) {
      expect([h, hrefs.includes(h)]).toEqual([h, true]);
    }
  });
});
