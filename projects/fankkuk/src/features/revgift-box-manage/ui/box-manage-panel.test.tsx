import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyBox } from "@/entities/revgift-box/api/box-reads";

// 신청 관리 모달(확인용)·읽기 전용 목록 (revgift-box INV-GB5·GB7·GB8·GB9). 서버로 가는 요청은 가짜로 둔다 — 시험 대상은 상태마다 보이는 것과 보내는 값이다.
const sendSetExcluded = vi.fn();
const sendCloseBox = vi.fn();
const sendCancelBox = vi.fn();
const sendRenewInvite = vi.fn();
const refresh = vi.fn();
const push = vi.fn();
vi.mock("../api/box-requests", () => ({
  sendSetExcluded: (...a: unknown[]) => sendSetExcluded(...a),
  sendCloseBox: (...a: unknown[]) => sendCloseBox(...a),
  sendCancelBox: (...a: unknown[]) => sendCancelBox(...a),
  sendRenewInvite: (...a: unknown[]) => sendRenewInvite(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

import { BoxManageDialog, BoxManagePanel, splitApplications } from "./box-manage-panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

const A = "0d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const B = "1d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const W1 = "2d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const W2 = "3d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f";
const BOX: MyBox = {
  id: "8b0c2f9e-1f7a-4c1e-9a55-3f0c1d2e4a10",
  name: "겨울 선물",
  description: null,
  capacity: 30,
  isPublic: false,
  status: "open",
  inviteToken: "a".repeat(32),
  createdAt: "2026-11-08T01:00:00Z",
  endedAt: null,
  inboundCode: null,
  cartonCount: null,
  cartonsReceived: 0,
  invoice: null,
  applications: [
    { id: A, nickname: "별빛", appliedAt: "2026-11-08T02:00:00Z", status: "applied", chosenTier: null, waitlistNo: null, addressKept: true },
    { id: B, nickname: "달토끼", appliedAt: "2026-11-08T03:00:00Z", status: "excluded", chosenTier: null, waitlistNo: null, addressKept: true },
  ],
};
const WAIT = [
  { id: W2, nickname: "딸기라떼", appliedAt: "2026-11-09T05:00:00Z", status: "waitlisted" as const, chosenTier: null, waitlistNo: 2, addressKept: true },
  { id: W1, nickname: "수박바", appliedAt: "2026-11-09T04:00:00Z", status: "waitlisted" as const, chosenTier: null, waitlistNo: 1, addressKept: true },
];
const URL_ = `http://localhost:3100/gift-boxes/${BOX.id}?invite=${"a".repeat(32)}`;

let host: HTMLDivElement;
let root: Root;
let mount = 0;
const onClose = vi.fn();
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  for (const f of [sendSetExcluded, sendCloseBox, sendCancelBox, sendRenewInvite, refresh, push, onClose]) f.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
function renderDialog(box: Partial<MyBox> = {}) {
  mount += 1;
  act(() => root.render(<BoxManageDialog key={mount} box={{ ...BOX, ...box }} applyUrl={URL_} open onClose={onClose} />));
}
function renderPanel(box: Partial<MyBox> = {}) {
  mount += 1;
  act(() => root.render(<BoxManagePanel key={mount} box={{ ...BOX, ...box }} />));
}
const checks = () => [...host.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
const chip = (nick: string) => checks().find((c) => c.getAttribute("aria-label")?.startsWith(nick))!;
/** 신청 관리 모달 안 버튼(작은 확인 창 안 버튼은 뺀다) */
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text && !b.closest("[role=alertdialog]"));

describe("신청 관리 모달 — 확인용(2026-12-08)", () => {
  it("체크·마감·선물함 취소가 없고, 아래 버튼은 「보낼 팬 정하기」 하나 — 같은 선물함 주소로 간다", () => {
    renderDialog({ applications: [...BOX.applications, ...WAIT] });
    expect(checks()).toEqual([]);
    expect(button("마감하기")).toBeUndefined();
    expect(button("선물함 취소")).toBeUndefined();
    const go = [...host.querySelectorAll("a")].find((x) => x.textContent === "보낼 팬 정하기")!;
    expect(go.getAttribute("href")).toBe(`/creator/revgift-boxes/${BOX.id}`);
    expect(go.className).toBe("btn");
    expect(sendSetExcluded).not.toHaveBeenCalled();
  });

  it("신청한 팬은 신청 시각 순 번호, 대기는 순번 — 받은 순서가 뒤섞여 와도", () => {
    renderDialog({ applications: [...WAIT, BOX.applications[1], BOX.applications[0]] });
    const [apps, wait] = [...host.querySelectorAll("ol")];
    expect([...apps.querySelectorAll("li")].map((l) => l.textContent)).toEqual([expect.stringMatching(/^1별빛/), expect.stringMatching(/^2달토끼제외됨 · /)]);
    expect([...wait.querySelectorAll("li")].map((l) => l.textContent)).toEqual([expect.stringMatching(/^1수박바대기 1번/), expect.stringMatching(/^2딸기라떼대기 2번/)]);
    expect(host.textContent).toContain("신청 1명");
    expect(host.textContent).toContain("대기 2명");
  });

  it("INV-GB9 S9: 줄에는 순번·닉네임·신청 시각뿐 — 링크 복사는 0명이면 채움, 신청이 있으면 테두리", () => {
    renderDialog({ applications: [...BOX.applications, ...WAIT] });
    for (const l of host.querySelectorAll("ol > li")) expect(l.textContent).toMatch(/^\d(별빛|달토끼|수박바|딸기라떼)(제외됨 · |대기 \d번 · )?\d+월 \d+일 \d{2}:\d{2}$/);
    expect(button("링크 복사")!.className).toContain("btn--line");
    renderDialog({ applications: [] });
    expect(button("링크 복사")!.className).not.toContain("btn--line");
    expect(host.textContent).toContain("아직 신청한 팬이 없습니다.");
  });

  it("「링크 다시 만들기」는 테두리 버튼(2026-12-05 글자 버튼 기준 다) — 누르면 새 초대 토큰으로 바꾼다", async () => {
    renderDialog();
    expect(button("링크 다시 만들기")!.className).toContain("btn--line");
    sendRenewInvite.mockResolvedValue({ kind: "ok", data: "b".repeat(32) });
    await act(async () => button("링크 다시 만들기")!.click());
    expect(sendRenewInvite).toHaveBeenCalledWith(BOX.id);
    expect(host.textContent).toContain("새 링크를 만들었습니다.");
  });

  it("INV-GB5: 대기는 신청 받는 중일 때만 대기로 나뉜다 — 마감 뒤 waitlisted 는 어느 쪽에도 없다", () => {
    const open = splitApplications({ status: "open", applications: [...BOX.applications, ...WAIT] });
    expect(open.applicants.map((a) => a.id)).toEqual([A, B]);
    expect(open.waitlist.map((a) => a.id)).toEqual([W1, W2]);
    const closed = splitApplications({ status: "closed", applications: [...BOX.applications, ...WAIT] });
    expect(closed.waitlist).toEqual([]);
    expect(closed.applicants.map((a) => a.id)).toEqual([A, B]);
  });
});

describe("신청 받는 중이 아닌 선물함 — 읽기 전용", () => {
  it("INV-GB1 · Q21: 0명 마감(closed + 끝난 시각)에는 선물함 취소가 없다 — 끝난 시각이 없는 마감에는 있다", () => {
    renderPanel({ status: "closed", endedAt: "2026-11-10T01:00:00Z", applications: [] });
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "선물함 취소" && !b.closest("dialog"))).toBe(false);
    renderPanel({ status: "closed", endedAt: null });
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "선물함 취소" && !b.closest("dialog"))).toBe(true);
  });

  it("INV-GB7 · INV-GB1: 마감 뒤에는 체크·마감·링크가 없고 선물함 취소만, 결제 요청 뒤에는 취소도 없다", () => {
    renderPanel({ status: "closed", applications: [{ ...BOX.applications[0], status: "selected" }, BOX.applications[1]] });
    expect(checks()).toEqual([]);
    expect(button("마감하기")).toBeUndefined();
    expect(host.textContent).not.toContain(URL_);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "선물함 취소" && !b.closest("dialog"))).toBe(true);
    expect(host.querySelector(".tag")?.textContent).toBe("제외");
    renderPanel({ status: "invoiced" });
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "선물함 취소" && !b.closest("dialog"))).toBe(false);
  });
});
