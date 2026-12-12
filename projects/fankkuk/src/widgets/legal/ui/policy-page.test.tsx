import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARCHIVE, CURRENT, resolveLegal } from "../model/legal-versions";
import { privacyDoc } from "../model/privacy-doc";
import { PolicyPage } from "./policy-page";

// 버전 기록 꼬리표와 「이전 버전입니다」 알림 — 오늘(서울 날짜)을 넣어 판 상태 셋(시행 예정·지금 시행 중·이전 버전)을 본다(2026-12-12 사용자 「응 고쳐」).
// 개인정보처리방침의 실제 판 목록(2026-12-12 판 시행 2027-01-11 · 12-09 판 2027-01-08 · 12-05 판 2026-12-12 · 11-11 판 2026-12-03)을 쓴다.

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  window.history.replaceState(null, "", "/privacy");
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function show(asked: string | undefined, today: string) {
  const r = resolveLegal("privacy", "/privacy", privacyDoc(), asked, CURRENT.privacy, ARCHIVE.privacy, today)!;
  act(() => root.render(<PolicyPage kind="privacy" doc={r.doc} history={r.history} />));
}
/** 버전 기록 줄마다 [버전 링크 글자, 꼬리표 글자(없으면 "")]. */
const rows = () =>
  Array.from(host.querySelectorAll("#versions li")).map((li) => [li.querySelector("a")?.textContent ?? "", li.querySelector(":scope > span:last-child:not(:first-child)")?.textContent ?? ""]);
const pastNote = () => host.querySelector('[role="note"][data-notice="past"]');
const soonNote = () => host.querySelector('[role="note"][data-notice="upcoming"]');
const viewedRow = () => host.querySelector('#versions a[aria-current="page"]')?.textContent;

describe("버전 기록 — 오늘 기준 판 상태", () => {
  it("2026-12-12: 새 판 둘은 시행 예정, 시행일이 오늘인 12-05 판이 지금 시행 중, 11-11 판은 꼬리표 없음", () => {
    show(undefined, "2026-12-12");
    expect(rows()).toEqual([
      ["버전 2026-12-12", "시행 예정"],
      ["버전 2026-12-09", "시행 예정"],
      ["버전 2026-12-05", "지금 시행 중"],
      ["버전 2026-11-11", ""],
    ]);
    // 기본 주소는 최신 판 글 — 시행 예정이라 「이전 버전입니다」 알림은 없다
    expect(pastNote()).toBeNull();
    expect(viewedRow()).toBe("버전 2026-12-12");
  });

  it("2026-12-11(12-05 판 시행 전날): 11-11 판이 지금 시행 중", () => {
    show(undefined, "2026-12-11");
    expect(rows().map(([, t]) => t)).toEqual(["시행 예정", "시행 예정", "시행 예정", "지금 시행 중"]);
  });

  it("2027-01-08: 12-09 판이 지금 시행 중, 2027-01-11: 새 판이 지금 시행 중이고 나머지는 꼬리표 없음", () => {
    show(undefined, "2027-01-08");
    expect(rows().map(([, t]) => t)).toEqual(["시행 예정", "지금 시행 중", "", ""]);
    act(() => root.unmount());
    root = createRoot(host);
    show(undefined, "2027-01-11");
    expect(rows().map(([, t]) => t)).toEqual(["지금 시행 중", "", "", ""]);
  });

  it("시행 중인 판(?v=2026-12-05)을 열면 「이전 버전입니다」가 없고, 그 줄이 지금 보는 판이다", () => {
    show("2026-12-05", "2026-12-12");
    expect(pastNote()).toBeNull();
    expect(viewedRow()).toBe("버전 2026-12-05");
  });

  it("옛 판(?v=2026-11-11)을 열면 「이전 버전입니다」가 시행 중인 판으로 잇는다 — 최신 판이 시행 전이면 그 판 버전 이름으로", () => {
    show("2026-11-11", "2026-12-12");
    const link = pastNote()?.querySelector("a");
    expect(pastNote()?.textContent).toContain("이전 버전입니다.");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["버전 2026-12-05", "/privacy?v=2026-12-05"]);
  });

  it("최신 판이 시행 중이면 알림 링크는 지금처럼 「최신 버전」 → 기본 주소", () => {
    show("2026-11-11", "2027-01-11");
    const link = pastNote()?.querySelector("a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["최신 버전", "/privacy"]);
  });
});

describe("시행 전 판 알림 — 기본 주소가 시행일 전 판을 보여 주는 동안만", () => {
  it("2026-12-12(시행 전): 맨 위에 시행일 한 줄, 지금 시행 중인 판(버전 2026-12-05)으로 잇는다 — 날짜는 CURRENT 상수에서", () => {
    show(undefined, "2026-12-12");
    expect(soonNote()?.textContent).toBe("이 방침은 2027년 1월 11일부터 시행됩니다. 지금 시행 중인 방침은 버전 2026-12-05에서 볼 수 있습니다.");
    expect(CURRENT.privacy.effectiveDate).toBe("2027-01-11");
    const link = soonNote()?.querySelector("a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["버전 2026-12-05", "/privacy?v=2026-12-05"]);
    expect(pastNote()).toBeNull();
  });

  it("2027-01-10(시행 전날): 아직 알림이 있고, 그사이 시행된 12-09 판으로 잇는다", () => {
    show(undefined, "2027-01-10");
    expect(soonNote()?.querySelector("a")?.textContent).toBe("버전 2026-12-09");
  });

  it("(실패경로) 시행일 당일 2027-01-11 과 그 뒤 2027-02-01 에는 알림이 없다", () => {
    show(undefined, "2027-01-11");
    expect(soonNote()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    show(undefined, "2027-02-01");
    expect(soonNote()).toBeNull();
  });

  it("(실패경로) 시행 중인 판(?v=2026-12-05)·옛 판을 볼 때는 시행 전 알림이 없다", () => {
    show("2026-12-05", "2026-12-12");
    expect(soonNote()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    show("2026-11-11", "2026-12-12");
    expect(soonNote()).toBeNull();
    expect(pastNote()).not.toBeNull();
  });
});
