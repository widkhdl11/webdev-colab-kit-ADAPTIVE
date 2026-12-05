import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

  it("결제 기한은 지금 규칙(명세서 + 7일)이고 옛 72·168시간 문구는 없다", () => {
    const text = host.textContent ?? "";
    expect(text).toContain("명세서를 받은 뒤 7일 안에 결제해 주세요.");
    expect(text).not.toMatch(/72시간|168시간/);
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
