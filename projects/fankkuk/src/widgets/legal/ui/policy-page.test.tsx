import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARCHIVE, CURRENT, resolveLegal, type ArchivedDoc, type LegalVersion } from "../model/legal-versions";
import { privacyDoc } from "../model/privacy-doc";
import { PolicyPage } from "./policy-page";

// 버전 기록 꼬리표와 「이전 버전입니다」 알림 — 오늘(서울 날짜)을 넣어 판 상태 셋(시행 예정·지금 시행 중·이전 버전)을 본다(2026-12-12 사용자 「응 고쳐」).
// 개인정보처리방침의 실제 판 목록(2026-12-12 판 시행 2026-12-12 · 12-09 판 2027-01-08(시행되지 않음) · 12-05 판 2026-12-12 · 11-11 판 2026-12-03)을 쓴다.
// 12-12 판은 처음에 2027-01-11 시행이었으나 2026-12-12 사용자 「바로 시행」으로 공지 당일 시행이 됐다. 시행 전 판 알림은 다음 개정 때 쓰므로 만든 판 목록으로 본다.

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

function show(asked: string | undefined, today: string, current: LegalVersion = CURRENT.privacy, archive: readonly ArchivedDoc[] = ARCHIVE.privacy) {
  const r = resolveLegal("privacy", "/privacy", privacyDoc(), asked, current, archive, today)!;
  act(() => root.render(<PolicyPage kind="privacy" doc={r.doc} history={r.history} />));
}
/** 버전 기록 줄마다 [버전 링크 글자, 꼬리표 글자(없으면 "")]. */
const rows = () =>
  Array.from(host.querySelectorAll("#versions li")).map((li) => [li.querySelector("a")?.textContent ?? "", li.querySelector(":scope > span:last-child:not(:first-child)")?.textContent ?? ""]);
const pastNote = () => host.querySelector('[role="note"][data-notice="past"]');
const soonNote = () => host.querySelector('[role="note"][data-notice="upcoming"]');
const viewedRow = () => host.querySelector('#versions a[aria-current="page"]')?.textContent;

describe("버전 기록 — 오늘 기준 판 상태", () => {
  it("2026-12-12: 시행일이 오늘인 새 판이 지금 시행 중, 시행일이 미래인 12-09 판도 더 새 판이 시행 중이라 꼬리표 없음", () => {
    show(undefined, "2026-12-12");
    expect(CURRENT.privacy.effectiveDate).toBe("2026-12-12");
    expect(rows()).toEqual([
      ["버전 2026-12-12", "지금 시행 중"],
      ["버전 2026-12-09", ""],
      ["버전 2026-12-05", ""],
      ["버전 2026-11-11", ""],
    ]);
    // 기본 주소는 시행 중인 최신 판 — 「이전 버전입니다」·시행 전 알림 모두 없다
    expect(pastNote()).toBeNull();
    expect(soonNote()).toBeNull();
    expect(viewedRow()).toBe("버전 2026-12-12");
  });

  it("2026-12-11(12-12 판 시행 전날): 11-11 판이 지금 시행 중", () => {
    show(undefined, "2026-12-11");
    expect(rows().map(([, t]) => t)).toEqual(["시행 예정", "시행 예정", "시행 예정", "지금 시행 중"]);
  });

  it("(실패경로) 2027-01-08(12-09 판에 적힌 시행일)에도 12-09 판은 시행 중이 되지 않는다 — 새 판이 계속 시행 중", () => {
    show(undefined, "2027-01-08");
    expect(rows().map(([, t]) => t)).toEqual(["지금 시행 중", "", "", ""]);
  });

  it("(실패경로) ?v=2026-12-09 를 열면 시행 전 알림이 아니라 「이전 버전입니다」가 최신 버전으로 잇는다", () => {
    show("2026-12-09", "2026-12-12");
    expect(soonNote()).toBeNull();
    const link = pastNote()?.querySelector("a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["최신 버전", "/privacy"]);
    expect(viewedRow()).toBe("버전 2026-12-09");
    // 한 번도 시행되지 않은 판이라는 것이 알림·사실 칸·버전 기록에 보인다
    expect(pastNote()?.textContent).toContain("시행되지 않은 버전입니다.");
    expect(host.textContent).toContain("2027-01-08 (시행되지 않음)");
    const unusedRows = Array.from(host.querySelectorAll("#versions li")).filter((li) => li.textContent?.includes("시행되지 않음"));
    expect(unusedRows.map((li) => li.querySelector("a")?.textContent)).toEqual(["버전 2026-12-09", "버전 2026-12-05"]); // 12-05 판도 시행일(12-12)에 12-12 판이 같은 날 시행돼 한 번도 시행되지 않았다
  });

  it("(실패경로) 시행됐던 옛 판(?v=2026-11-11)에는 「시행되지 않음」이 붙지 않는다", () => {
    show("2026-11-11", "2026-12-12");
    expect(pastNote()?.textContent).toContain("이전 버전입니다.");
    expect(host.textContent).not.toContain("시행되지 않은 버전");
  });

  it("옛 판(?v=2026-11-11)을 열면 「이전 버전입니다」가 최신 버전 → 기본 주소로 잇는다", () => {
    show("2026-11-11", "2026-12-12");
    const link = pastNote()?.querySelector("a");
    expect(pastNote()?.textContent).toContain("이전 버전입니다.");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["최신 버전", "/privacy"]);
  });

});

// 다음 개정을 흉내 낸 판 목록 — 지금 판(2026-12-12)이 ARCHIVE 로 가고 새 판이 2027-03-03 시행 예정.
const NEXT: LegalVersion = { version: "2027-02-01", effectiveDate: "2027-03-03" };
const NEXT_ARCHIVE: readonly ArchivedDoc[] = [{ ...CURRENT.privacy, doc: privacyDoc() }, ...ARCHIVE.privacy];

describe("시행 전 판 알림 — 기본 주소가 시행일 전 판을 보여 주는 동안만", () => {
  it("시행 전: 맨 위에 시행일 한 줄, 지금 시행 중인 판(버전 2026-12-12)으로 잇는다", () => {
    show(undefined, "2027-02-01", NEXT, NEXT_ARCHIVE);
    expect(soonNote()?.textContent).toBe("이 방침은 2027년 3월 3일부터 시행됩니다. 지금 시행 중인 방침은 버전 2026-12-12에서 볼 수 있습니다.");
    const link = soonNote()?.querySelector("a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["버전 2026-12-12", "/privacy?v=2026-12-12"]);
    expect(pastNote()).toBeNull();
    expect(rows().map(([, t]) => t)).toEqual(["시행 예정", "지금 시행 중", "", "", ""]);
  });

  it("(실패경로) 시행일 당일과 그 뒤에는 알림이 없다", () => {
    show(undefined, "2027-03-03", NEXT, NEXT_ARCHIVE);
    expect(soonNote()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    show(undefined, "2027-04-01", NEXT, NEXT_ARCHIVE);
    expect(soonNote()).toBeNull();
  });

  it("최신 판이 시행 전이면 옛 판의 「이전 버전입니다」 링크는 시행 중인 판 버전 이름으로", () => {
    show("2026-11-11", "2027-02-01", NEXT, NEXT_ARCHIVE);
    const link = pastNote()?.querySelector("a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["버전 2026-12-12", "/privacy?v=2026-12-12"]);
  });

  it("(실패경로) 시행 중인 판·옛 판을 볼 때는 시행 전 알림이 없다", () => {
    show("2026-12-12", "2027-02-01", NEXT, NEXT_ARCHIVE);
    expect(soonNote()).toBeNull();
    expect(pastNote()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    show("2026-11-11", "2027-02-01", NEXT, NEXT_ARCHIVE);
    expect(soonNote()).toBeNull();
    expect(pastNote()).not.toBeNull();
  });
});
