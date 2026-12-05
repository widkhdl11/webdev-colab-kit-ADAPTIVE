import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SURCHARGE_REGION_NAME } from "@/entities/address/model/surcharge-region";
import { BOX_CAPACITY_MAX, BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { CHOSEN_TIERS, TIER_NAME, TIER_RULE } from "@/entities/revgift-box/model/box-tiers";
import { FanSendPage } from "./fan-send-page";

// 팬에게 보내기 공개 소개(/fan-send) — 사실 값이 운영 규칙과 같은지, 나갈 길이 있는지를 본다.

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<FanSendPage />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("팬에게 보내기 소개", () => {
  it("제목은 h1 하나", () => {
    expect(host.querySelectorAll("h1")).toHaveLength(1);
  });

  it("INV-GB18·GB19: 결제 기한은 지금 규칙(명세서 + 기한 일수)이고, 지나면 착불 반송, 옛 72·168시간 문구는 없다", () => {
    const deadline = host.querySelector("#delivery [class*='deadline']")?.textContent ?? "";
    expect(deadline).toContain(`명세서를 받은 뒤 ${BOX_PAY_DUE_DAYS}일 안에 결제해 주세요.`);
    expect(deadline).toContain(`${BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 선물을 착불로 돌려보냅니다.`);
    const faq = [...host.querySelectorAll("#faq details")].find((d) => d.querySelector("summary")?.textContent === "선물을 보내기 전에 결제하나요?");
    expect(faq?.textContent).toContain(`${BOX_PAY_DUE_DAYS}일이 지나도 결제하지 않으면 선물을 착불로 돌려보냅니다.`);
    expect(host.textContent).not.toMatch(/72시간|168시간/);
  });

  it("INV-GB3: 받을 인원 한도는 선물함 만들기 상수에서 쓴다", () => {
    expect(host.querySelector("#process")?.textContent).toContain(`받을 인원은 1~${BOX_CAPACITY_MAX}명으로 정합니다.`);
  });

  it("INV-GB9: 주소를 묻는 답에 크리에이터에게 보이는 예외(명세서의 「제주」「도서」)를 함께 적는다", () => {
    const faq = [...host.querySelectorAll("#faq details")].find((d) => d.querySelector("summary")?.textContent === "팬의 주소를 따로 받아야 하나요?");
    expect(faq?.textContent).toContain("크리에이터에게 팬의 주소·실명·전화번호는 보이지 않습니다.");
    expect(faq?.textContent).toContain(`명세서에 「${SURCHARGE_REGION_NAME.jeju}」 또는 「${SURCHARGE_REGION_NAME.island}」만 표시됩니다.`);
  });

  it("구역마다 주소(id)가 있다 — 신청·포장·배송·비용·질문", () => {
    const ids = [...host.querySelectorAll("section[id]")].map((el) => el.id);
    expect(ids).toEqual(["process", "packing", "delivery", "cost", "faq"]);
  });

  it("상자 크기 표는 구간 상수에서 그린다", () => {
    const rows = [...host.querySelectorAll("table tbody tr")];
    expect(rows).toHaveLength(CHOSEN_TIERS.length);
    CHOSEN_TIERS.forEach((t, i) => {
      expect(rows[i].textContent).toBe(`${TIER_NAME[t]}${TIER_RULE[t].sizeCm}cm 이하${TIER_RULE[t].weightKg}kg 이하`);
    });
  });

  it("선물함 만들기 두 곳은 사이트 안 선물함 만들기로, 요금은 /pricing 으로 간다", () => {
    const links = [...host.querySelectorAll("a")];
    const create = links.filter((a) => a.textContent === "선물함 만들기");
    expect(create).toHaveLength(2);
    create.forEach((a) => expect(a.getAttribute("href")).toBe("/creator/revgift-boxes/new"));
    expect(links.find((a) => a.textContent === "현재 요금 확인하기")?.getAttribute("href")).toBe("/pricing");
  });
});
