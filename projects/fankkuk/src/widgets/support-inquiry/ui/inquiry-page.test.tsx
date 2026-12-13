import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import type { MyInquiry } from "@/entities/inquiry/model/my-inquiry";
import { InquiryPage } from "./inquiry-page";

// 1:1 문의 전용 화면 /support/inquiry (UX 명세 support-inquiry, req-fankkuk-20261213-1).
// 상태표 넷: 로그인 전 · 로그인 후 · 문의 제한(admin-console INV-K12) · 내 문의 없음. 자주 묻는 질문은 없다.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const one: MyInquiry = {
  id: "q1",
  kind: "fee",
  title: "요금 문의",
  body: "본문",
  orderNo: null,
  status: "answered",
  answer: "답변 본문",
  createdAt: "2026-12-01T01:00:00Z",
  answeredAt: "2026-12-02T01:00:00Z",
};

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

describe("문의 전용 화면 — 상태표", () => {
  it("모든 상태: 제목 「1:1 문의」(h1), 자주 묻는 질문 없음", () => {
    act(() => root.render(<InquiryPage signedIn={false} myInquiries={[]} inquiryRestricted={false} />));
    expect(host.querySelector("h1")?.textContent).toBe("1:1 문의");
    expect(host.querySelector("#faq-title")).toBeNull();
    expect(host.querySelector('[role="tab"]')).toBeNull();
  });

  it("로그인 전: 입력 칸 없이 로그인 버튼 하나, 로그인 뒤 이 화면으로 돌아온다 · 「내 문의」 없음", () => {
    act(() => root.render(<InquiryPage signedIn={false} myInquiries={[]} inquiryRestricted={false} />));
    expect(host.querySelectorAll("input, select, textarea")).toHaveLength(0);
    expect([...host.querySelectorAll("main a")].map((a) => a.getAttribute("href"))).toEqual(["/login?next=/support/inquiry"]);
    expect(host.querySelector("#mine-title")).toBeNull();
  });

  it("로그인 후: 양식과 「내 문의」 — 남긴 문의가 줄로 보인다", () => {
    act(() => root.render(<InquiryPage signedIn myInquiries={[one]} inquiryRestricted={false} />));
    expect(host.querySelector("form")).not.toBeNull();
    expect(host.querySelector("#mine-title")?.textContent).toBe("내 문의");
    expect(host.querySelector("details summary b")?.textContent).toBe("요금 문의");
  });

  it("(실패경로) 문의 제한: 양식 대신 안내, 「내 문의」는 그대로", () => {
    act(() => root.render(<InquiryPage signedIn myInquiries={[one]} inquiryRestricted />));
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector('[role="note"]')).not.toBeNull();
    expect(host.querySelector("#mine-title")).not.toBeNull();
  });

  it("내 문의 없음: 빈 안내 한 줄", () => {
    act(() => root.render(<InquiryPage signedIn myInquiries={[]} inquiryRestricted={false} />));
    expect(host.querySelector("#mine-title")?.parentElement?.textContent).toContain("등록한 문의가 없습니다.");
  });
});
