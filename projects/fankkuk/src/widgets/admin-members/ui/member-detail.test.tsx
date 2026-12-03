import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminVerification } from "@/entities/creator/model/creator-verification";
import type { AdminMemberDetail } from "@/entities/member/model/admin-member";

// 회원 상세 (member-admin INV-MA5 · S5, INV-MA2). 서버 요청 모듈과 라우터만 가짜로 둔다 — 시험 대상은 누구에게 어떤 조치·칸이 보이는지다.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }));

import { MemberDetail } from "./member-detail";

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

const creator: AdminMemberDetail = {
  id: "00000000-0000-4000-a000-000000000011",
  role: "creator",
  loginId: "haru_creator",
  nickname: "하루",
  joinedAt: "2026-11-07T13:21:49Z",
  lastSignInAt: "2026-12-02T01:00:00Z",
  creatorId: "00000000-0000-4000-b000-000000000001",
  creator: { verified: false, verificationWaiting: true, signatureLinked: true, linkHandle: "haru" },
  orderCount: 6,
  inquiryCount: 0,
};

const pending: AdminVerification = {
  id: "app-1",
  nickname: "하루",
  loginId: "haru_creator",
  creatorName: "하루",
  channelTitle: null,
  platform: "youtube",
  channelUrl: "https://www.youtube.com/@haru",
  linkHandle: "haru",
  method: "link",
  status: "posted",
  issuedAt: "2026-12-01T00:00:00Z",
  postedAt: "2026-12-01T00:00:00Z",
} as AdminVerification;

function render(isOwner: boolean, member: AdminMemberDetail = creator) {
  act(() => root.render(<MemberDetail member={member} isOwner={isOwner} pending={member.creator ? pending : null} events={[]} phoneMasked={null} />));
}
const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent ?? "");

describe("회원 상세 조치 (member-admin INV-MA5)", () => {
  it("INV-MA5 (S5): 직원이 크리에이터 상세를 열면 채널 확인 승인·반려는 보이고 회원 탈퇴 버튼은 없다", () => {
    render(false);
    expect(buttons()).toEqual(expect.arrayContaining(["승인", "반려"]));
    expect(buttons().some((t) => t.includes("탈퇴"))).toBe(false);
  });

  it("INV-MA5: 대표 화면에는 회원 탈퇴 처리 버튼이 있다 — 팬 상세에는 채널 확인 조치가 없다", () => {
    render(true);
    expect(buttons()).toContain("회원 탈퇴 처리");
    act(() => root.render(<MemberDetail member={{ ...creator, role: "fan", creator: null, creatorId: null }} isOwner pending={null} events={[]} phoneMasked={null} />));
    expect(buttons()).not.toContain("승인");
    expect(buttons()).toContain("회원 탈퇴 처리");
  });

  it("INV-MA5: 선물·문의 건수에서 그 회원으로 거른 결제·환불, 1:1 문의 주소로 간다(INV-MA6)", () => {
    render(false);
    const hrefs = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(`/admin/payments?member=${creator.id}`);
    expect(hrefs).toContain(`/admin/inquiries?member=${creator.id}`);
  });

  it("INV-MA2: 「최근 로그인」 칸은 대표 화면에만 있다", () => {
    render(false);
    expect(host.textContent).not.toContain("최근 로그인");
    render(true);
    expect(host.textContent).toContain("최근 로그인");
  });
});
