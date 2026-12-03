import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminVerification } from "@/entities/creator/model/creator-verification";
import type { AdminMemberDetail } from "@/entities/member/model/admin-member";
import type { MemberAction, MemberSuspension } from "@/entities/member/model/suspension";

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

function render(isOwner: boolean, member: AdminMemberDetail = creator, suspension: MemberSuspension | null = null, actions: readonly MemberAction[] = []) {
  act(() =>
    root.render(
      <MemberDetail member={member} isOwner={isOwner} pending={member.creator ? pending : null} events={[]} phoneMasked={null} suspension={suspension} actions={actions} />,
    ),
  );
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
    act(() => root.render(<MemberDetail member={{ ...creator, role: "fan", creator: null, creatorId: null }} isOwner pending={null} events={[]} phoneMasked={null} suspension={null} actions={[]} />));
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

describe("회원 상세의 이용 정지 (member-suspension INV-MS1·MS7)", () => {
  const suspended: MemberSuspension = { suspendedAt: "2026-12-03T01:00:00Z", ground: "payment_abuse", reason: "결제 취소를 반복함" };
  const log: MemberAction[] = [
    { at: "2026-12-03T02:00:00Z", actorNickname: "대표", action: "unsuspend", ground: null, reason: "소명 확인" },
    { at: "2026-12-03T01:00:00Z", actorNickname: "대표", action: "suspend", ground: "payment_abuse", reason: "결제 취소를 반복함" },
  ];

  it("INV-MS1: 정지·해제 버튼은 대표 화면에만 있다 — 정상이면 「이용 정지」, 정지 중이면 「정지 해제」", () => {
    render(false);
    expect(buttons().some((t) => t.includes("정지"))).toBe(false);
    render(false, creator, suspended);
    expect(buttons().some((t) => t.includes("정지"))).toBe(false);
    render(true);
    expect(buttons()).toContain("이용 정지");
    expect(buttons()).not.toContain("정지 해제");
    render(true, creator, suspended);
    expect(buttons()).toContain("정지 해제");
    expect(buttons()).not.toContain("이용 정지");
  });

  it("INV-MS1: 정지 중이면 상태 칸에 「이용 정지」와 사유 갈래·사유가 보이고, 조치 기록에 정지·해제가 최근 것부터 있다", () => {
    render(false, creator, suspended, log);
    const info = host.querySelector("#h-member-info")?.closest("section")?.textContent ?? "";
    expect(info).toContain("이용 정지");
    expect(info).toContain("결제를 악용하는 경우");
    expect(info).toContain("결제 취소를 반복함");
    const cells = [...(host.querySelector("#h-member-log")?.closest("section")?.querySelectorAll("tbody tr") ?? [])].map((tr) => tr.children[2]?.textContent);
    expect(cells).toEqual(["정지 해제", "이용 정지"]);
  });

  it("INV-MS7: 정지 창의 사유 선택지는 약관 제16조 세 사유다", () => {
    render(true);
    const radios = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"][name$="-ground"]')].map((r) => r.value);
    expect(radios).toEqual(["prohibited_items", "creator_impersonation", "payment_abuse"]);
  });
});
