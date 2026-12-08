import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyBox } from "@/entities/revgift-box/api/box-reads";

// 보낼 팬 고르기 — 선물함 마감 1단계 (revgift-box INV-GB5·GB7·GB8·GB9 · UX 명세 creator-revgifts-new 「2026-12-08 바꿀 것」·「2026-12-09 배치 다시 짜기」). 서버로 가는 요청은 가짜로 둔다 — 시험 대상은 보이는 것과 보내는 값이다.
const sendSetExcluded = vi.fn();
const sendCloseBox = vi.fn();
const sendRepick = vi.fn();
const sendCancelBox = vi.fn();
const sendRenewInvite = vi.fn();
const refresh = vi.fn();
const push = vi.fn();
vi.mock("../api/box-requests", () => ({
  sendSetExcluded: (...a: unknown[]) => sendSetExcluded(...a),
  sendCloseBox: (...a: unknown[]) => sendCloseBox(...a),
  sendRepick: (...a: unknown[]) => sendRepick(...a),
  sendCancelBox: (...a: unknown[]) => sendCancelBox(...a),
  sendRenewInvite: (...a: unknown[]) => sendRenewInvite(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

import { BoxPickPage } from "./box-pick-page";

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

let host: HTMLDivElement;
let root: Root;
let mount = 0;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  for (const f of [sendSetExcluded, sendRepick, sendCloseBox, sendCancelBox, sendRenewInvite, refresh, push]) f.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
function renderPage(box: Partial<MyBox> = {}) {
  mount += 1;
  act(() => root.render(<BoxPickPage key={mount} box={{ ...BOX, ...box }} />));
}
const checks = () => [...host.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
/** 신청 칩의 이름표는 「신청 N번 닉네임 …」, 대기 칩은 「대기 N번 닉네임 …」 — 닉네임으로 찾는다 */
const chip = (nick: string) => checks().find((c) => (c.getAttribute("aria-label") ?? "").replace(/^(신청|대기) \d+번 /, "").startsWith(`${nick} `))!;
/** 아래 고정 줄의 「보낼 팬 N명」 숫자 */
const dockCount = () => host.querySelector("[class*=cDockL] b")!.textContent;
const chipButton = (text: string) => [...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent === text);
/** 페이지 버튼(작은 확인 창 안 버튼은 뺀다) */
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text && !b.closest("[role=alertdialog]"));

describe("보낼 팬 정하기 페이지", () => {
  it("INV-GB7 S7: 신청 칩의 체크 해제가 제외 — 그 자리에서 그 신청 번호로 저장하고, 체크가 풀리고, 보낼 팬 수가 준다", async () => {
    renderPage();
    expect(chip("별빛").checked).toBe(true);
    expect(chip("달토끼").checked).toBe(false);
    expect(dockCount()).toBe("1명");
    sendSetExcluded.mockResolvedValue({ kind: "ok", data: "excluded" });
    await act(async () => chip("별빛").click());
    expect(sendSetExcluded).toHaveBeenCalledWith(BOX.id, A, true);
    expect(chip("별빛").checked).toBe(false);
    expect(dockCount()).toBe("0명");
    sendSetExcluded.mockResolvedValue({ kind: "ok", data: "applied" });
    await act(async () => chip("달토끼").click());
    expect(sendSetExcluded).toHaveBeenLastCalledWith(BOX.id, B, false);
    expect(chip("달토끼").checked).toBe(true);
  });

  it("INV-GB5 · GB7: 받을 인원이 다 찬 동안 제외된 칩은 다시 넣을 수 없다 — 체크가 막히고 칩에 이유 한 줄, 보내지 않는다", async () => {
    renderPage({ capacity: 1 });
    expect(chip("달토끼").getAttribute("aria-disabled")).toBe("true");
    expect(chip("달토끼").getAttribute("aria-disabled")).toBe("true");
    expect(chip("달토끼").closest("label")!.textContent).toContain("받을 인원이 다 찼습니다");
    await act(async () => chip("달토끼").click());
    expect(sendSetExcluded).not.toHaveBeenCalled();
    // 신청 칩(제외 아님)은 그대로 누를 수 있다 — 빼면 자리가 나서 제외 칩이 다시 풀린다
    expect(chip("별빛").getAttribute("aria-disabled")).toBe(null);
    sendSetExcluded.mockResolvedValue({ kind: "ok", data: "excluded" });
    await act(async () => chip("별빛").click());
    expect(chip("달토끼").getAttribute("aria-disabled")).toBe(null);
    expect(chip("달토끼").closest("label")!.textContent).not.toContain("받을 인원이 다 찼습니다");
    // 자리가 있으면 처음부터 막지 않는다
    renderPage();
    expect(chip("달토끼").getAttribute("aria-disabled")).toBe(null);
  });

  it("INV-GB5 (실패경로): 다시 넣기가 「다 참」으로 거부되면 그 문구, 칩은 제외 그대로", async () => {
    renderPage();
    sendSetExcluded.mockResolvedValue({ kind: "refused", message: "받을 인원이 다 찼습니다." });
    await act(async () => chip("달토끼").click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("받을 인원이 다 찼습니다.");
    expect(chip("달토끼").checked).toBe(false);
  });

  it("INV-GB8: 「마감하고 상자 고르기」 한 번이 확정 — 두 번째 확인 창 없이 고른 대기 신청 번호만 싣고, 같은 주소를 다시 읽는다", async () => {
    sendCloseBox.mockResolvedValue({ kind: "ok", data: null });
    renderPage({ applications: [...BOX.applications, ...WAIT] });
    // 대기 칩은 순번 순, 처음엔 아무도 고르지 않았다
    const waitNames = host.querySelector(`[aria-labelledby="pk-w-${BOX.id}"]`)!.querySelectorAll("label");
    expect([...waitNames].map((l) => l.textContent)).toEqual([expect.stringContaining("수박바"), expect.stringContaining("딸기라떼")]);
    expect(dockCount()).toBe("1명");
    await act(async () => chip("수박바").click());
    expect(dockCount()).toBe("2명");
    // 대기 넣기는 마감 전에 저장하지 않는다 — 빼면 다시 빠진다
    await act(async () => chip("딸기라떼").click());
    await act(async () => chip("딸기라떼").click());
    expect(sendSetExcluded).not.toHaveBeenCalled();
    await act(async () => button("마감하고 상자 고르기")!.click());
    expect(sendCloseBox.mock.calls).toEqual([[BOX.id, [W1]]]);
    expect(host.querySelector("[role=alertdialog][open]")).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("INV-GB8 (실패경로): 마감이 거부되면 문구를 보이고 다시 읽지 않는다", async () => {
    sendCloseBox.mockResolvedValue({ kind: "refused", message: "이미 마감된 선물함입니다." });
    renderPage();
    await act(async () => button("마감하고 상자 고르기")!.click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("이미 마감된 선물함입니다.");
    expect(refresh).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("INV-GB8: 신청 0명 — 안내 한 줄과 함께 「마감하기」가 눌리고 빈 목록으로 보낸 뒤 다시 읽는다", async () => {
    sendCloseBox.mockResolvedValue({ kind: "ok", data: null });
    renderPage({ applications: [] });
    expect(host.textContent).toContain("아직 신청한 팬이 없습니다.");
    expect(host.textContent).toContain("신청한 팬이 없습니다. 마감하면 이 선물함은 끝납니다.");
    expect(button("마감하고 상자 고르기")).toBeUndefined();
    expect(button("마감하기")!.hasAttribute("disabled")).toBe(false);
    await act(async () => button("마감하기")!.click());
    expect(sendCloseBox).toHaveBeenCalledWith(BOX.id, []);
    expect(refresh).toHaveBeenCalled();
  });

  it("신청한 팬은 신청 시각 순으로 1부터 번호가 붙는다 — 받은 순서가 뒤섞여 와도, 제외된 팬도 제자리 번호", () => {
    const late = { id: "4d9c4a1e-6b2f-4f3a-8e7d-1c2b3a4d5e6f", nickname: "노을", appliedAt: "2026-11-08T01:30:00Z", status: "applied" as const, chosenTier: null, waitlistNo: null, addressKept: true };
    renderPage({ applications: [BOX.applications[1], late, BOX.applications[0]] });
    const rows = [...host.querySelector(`[aria-labelledby="pk-a-${BOX.id}"]`)!.querySelectorAll("label")];
    expect(rows.map((l) => l.textContent)).toEqual(["1노을", "2별빛", "3달토끼"]);
    expect(chip("별빛").getAttribute("aria-label")).toBe("신청 2번 별빛 보낼 팬에 넣기");
    expect(chip("달토끼").checked).toBe(false);
  });

  it("INV-GB9 S9: 칩에는 순번·닉네임뿐", () => {
    renderPage({ applications: [...BOX.applications, ...WAIT] });
    const labels = [...host.querySelectorAll("label")].filter((l) => l.querySelector("input[type=checkbox]"));
    expect(labels).toHaveLength(4);
    for (const l of labels) expect(l.textContent).toMatch(/^\d(별빛|달토끼|수박바|딸기라떼)$/);
  });

  it("아래 고정 줄: 「선물함 취소」(테두리)가 첫 버튼(왼쪽), 「보낼 팬 N명」 + 주소 안내, 마감 버튼(채움)이 마지막(오른쪽)", () => {
    renderPage();
    const cancelBtn = button("선물함 취소")!;
    const closeBtn = button("마감하고 상자 고르기")!;
    expect(cancelBtn.className).toContain("btn--line");
    expect(closeBtn.className).toBe("btn");
    const dock = cancelBtn.parentElement!;
    expect(dock.className).toMatch(/cDock/);
    expect(closeBtn.parentElement).toBe(dock);
    expect(dock.lastElementChild).toBe(closeBtn);
    expect(dock.querySelector("button")).toBe(cancelBtn);
    expect(cancelBtn.nextElementSibling!.textContent).toBe("보낼 팬 1명마감하면 팬이 더 신청할 수 없습니다. 선택하지 않은 팬의 주소는 팬꾹에 선물이 도착하면 지웁니다.");
  });

  it("요약판: 보낼 팬 / 받을 인원 · 신청·대기 수 — 받을 인원보다 많이 고르면 노란 표시만 하고 막지 않는다(INV-GB8)", async () => {
    sendCloseBox.mockResolvedValue({ kind: "ok", data: null });
    renderPage({ capacity: 1, applications: [{ ...BOX.applications[0] }, { ...BOX.applications[1] }, ...WAIT] });
    expect(host.textContent).toContain("/ 받을 인원 1명");
    expect(host.textContent).toContain("신청 4명 · 대기 2명");
    expect(host.querySelector(".tag--warn")).toBeNull();
    await act(async () => chip("수박바").click());
    expect(host.querySelector(".tag--warn")!.textContent).toBe("받을 인원보다 1명 많습니다");
    expect(button("마감하고 상자 고르기")!.getAttribute("aria-disabled")).toBe(null);
    await act(async () => button("마감하고 상자 고르기")!.click());
    expect(sendCloseBox).toHaveBeenCalledWith(BOX.id, [W1]);
  });

  it("거르는 칩: 전체 / 보낼 팬 / 보내지 않는 팬 — 숫자는 그 칩이 보여 줄 팬 수, 누르면 그 팬만 보인다", async () => {
    renderPage({ applications: [...BOX.applications, ...WAIT] });
    expect(chipButton("전체 4")!.getAttribute("aria-pressed")).toBe("true");
    await act(async () => chip("수박바").click());
    expect(chipButton("보낼 팬 2")).toBeDefined();
    await act(async () => chipButton("보내지 않는 팬 2")!.click());
    expect(chipButton("보내지 않는 팬 2")!.getAttribute("aria-pressed")).toBe("true");
    expect(checks().map((c) => c.getAttribute("aria-label"))).toEqual(["신청 2번 달토끼 보낼 팬에 넣기", "대기 2번 딸기라떼 보낼 팬에 넣기"]);
    expect(host.querySelector(`#pk-a-${BOX.id}`)!.textContent).toBe("받을 인원 안 1명");
    await act(async () => chipButton("보낼 팬 2")!.click());
    expect(checks().map((c) => c.getAttribute("aria-label"))).toEqual(["신청 1번 별빛 보낼 팬에 넣기", "대기 1번 수박바 보낼 팬에 넣기"]);
    await act(async () => chipButton("전체 4")!.click());
    expect(checks()).toHaveLength(4);
    expect(host.querySelector(`#pk-a-${BOX.id}`)!.textContent).toBe("받을 인원 안 신청 순서 1~2번");
    expect(host.querySelector(`#pk-w-${BOX.id}`)!.textContent).toBe("대기 대기 1~2번");
  });

  it("단계 표시: 지금 단계는 「1 보낼 팬 고르기」 — 누르는 칸이 아니다", () => {
    renderPage();
    const steps = host.querySelector("ol[aria-label='진행 단계']")!;
    expect(steps.querySelector("[aria-current=step]")!.textContent).toBe("1보낼 팬 고르기");
    expect(steps.querySelectorAll("button, a")).toHaveLength(0);
  });

  it("선물함 취소는 작은 확인 창의 「선물함 취소」를 눌러야 보낸다", async () => {
    sendCancelBox.mockResolvedValue({ kind: "ok", data: null });
    renderPage();
    await act(async () => button("선물함 취소")!.click());
    expect(sendCancelBox).not.toHaveBeenCalled();
    const confirm = [...host.querySelectorAll("[role=alertdialog] button")].find((b) => b.textContent === "선물함 취소") as HTMLButtonElement;
    await act(async () => confirm.click());
    expect(sendCancelBox).toHaveBeenCalledWith(BOX.id);
    expect(refresh).toHaveBeenCalled();
  });

  it("INV-GB8: 칩 저장을 기다리는 동안에는 마감을 보내지 않는다 — 저장이 끝난 뒤에는 보낸다", async () => {
    let done!: (v: unknown) => void;
    sendSetExcluded.mockReturnValue(new Promise((r) => (done = r)));
    sendCloseBox.mockResolvedValue({ kind: "ok", data: null });
    renderPage();
    await act(async () => chip("별빛").click());
    expect(button("마감하고 상자 고르기")!.getAttribute("aria-disabled")).toBe("true");
    await act(async () => button("마감하고 상자 고르기")!.click());
    expect(sendCloseBox).not.toHaveBeenCalled();
    // 저장 중에 다른 칩을 눌러도 두 번째 요청은 가지 않는다
    await act(async () => chip("달토끼").click());
    expect(sendSetExcluded).toHaveBeenCalledTimes(1);
    await act(async () => done({ kind: "ok", data: "excluded" }));
    await act(async () => button("마감하기")!.click());
    expect(sendCloseBox).toHaveBeenCalledTimes(1);
  });

  it("로그인이 끝났으면 이 선물함 주소로 돌아오는 로그인 화면으로 보낸다 — 문구는 띄우지 않는다", async () => {
    sendSetExcluded.mockResolvedValue({ kind: "login" });
    renderPage();
    await act(async () => chip("별빛").click());
    expect(push).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${BOX.id}`)}`);
    expect(host.querySelector("[role=alert]")!.textContent).toBe("");
  });

  it("(실패경로) 서버에 닿지 못하면 「저장하지 못했습니다…」, 거부면 서버 문구와 함께 같은 주소를 다시 읽는다", async () => {
    sendSetExcluded.mockResolvedValue({ kind: "failed" });
    renderPage();
    await act(async () => chip("별빛").click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    expect(refresh).not.toHaveBeenCalled();
    sendSetExcluded.mockResolvedValue({ kind: "refused", message: "받을 인원이 다 찼습니다." });
    await act(async () => chip("달토끼").click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("받을 인원이 다 찼습니다.");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("(실패경로) 선물함 취소가 거부되면 그 문구를 보이고 다시 읽지 않는다", async () => {
    sendCancelBox.mockResolvedValue({ kind: "refused", message: "이미 마감된 선물함입니다." });
    renderPage();
    await act(async () => button("선물함 취소")!.click());
    const confirm = [...host.querySelectorAll("[role=alertdialog] button")].find((b) => b.textContent === "선물함 취소") as HTMLButtonElement;
    await act(async () => confirm.click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("이미 마감된 선물함입니다.");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("신청 시각이 같으면 신청 id 순 — DB 대기 순번과 같은 기준", () => {
    const at = "2026-11-08T02:00:00Z";
    renderPage({ applications: [{ ...BOX.applications[0], id: B, appliedAt: at }, { ...BOX.applications[1], id: A, status: "applied", appliedAt: at }] });
    const rows = [...host.querySelector(`[aria-labelledby="pk-a-${BOX.id}"]`)!.querySelectorAll("label")];
    expect(rows.map((l) => l.textContent)).toEqual([expect.stringMatching(/^1달토끼/), expect.stringMatching(/^2별빛/)]);
  });

  it("검색하면 결과가 있는 묶음만, 제목 숫자는 찾은 수 / 모두 제외해 보낼 팬이 0명이면 「보낼 팬이 없습니다」", async () => {
    renderPage({ applications: [...BOX.applications, ...WAIT] });
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      set.call(search, "수박");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector(`[aria-labelledby="pk-a-${BOX.id}"]`)).toBeNull();
    expect(host.querySelector(`#pk-w-${BOX.id}`)!.textContent).toBe("대기 1명");
    renderPage({ applications: [{ ...BOX.applications[0], status: "excluded" }, BOX.applications[1]] });
    expect(host.textContent).toContain("보낼 팬이 없습니다. 마감하면 이 선물함은 끝납니다.");
    expect(host.textContent).not.toContain("신청한 팬이 없습니다.");
  });
});

describe("상자 선택의 「이전 단계」 — 마감한 선물함에서 다시 고르기 (INV-GB8b ①)", () => {
  const CLOSED: Partial<MyBox> = {
    status: "closed",
    applications: [
      { ...BOX.applications[0], status: "selected" },
      { ...BOX.applications[1], status: "excluded" },
      { ...WAIT[0], waitlistNo: null },
      { ...WAIT[1], waitlistNo: null },
    ],
  };

  it("INV-GB8b S8g: 보낼 팬 칩 해제는 그 자리에서 「제외」로, 대기 칩 체크는 「보낼 팬」으로 저장한다 — 마감 요청은 없다", async () => {
    renderPage(CLOSED);
    expect(dockCount()).toBe("1명");
    sendRepick.mockResolvedValue({ kind: "ok", data: "selected" });
    await act(async () => chip("수박바").click());
    expect(sendRepick).toHaveBeenCalledWith(BOX.id, W1, "selected");
    // 보낼 팬이 되면 위 묶음(신청 시각 순 번호)으로 옮겨 간다
    expect(chip("수박바").getAttribute("aria-label")).toBe("신청 3번 수박바 보낼 팬에 넣기");
    expect(chip("수박바").checked).toBe(true);
    sendRepick.mockResolvedValue({ kind: "ok", data: "excluded" });
    await act(async () => chip("별빛").click());
    expect(sendRepick).toHaveBeenLastCalledWith(BOX.id, A, "excluded");
    expect(chip("별빛").checked).toBe(false);
    expect(sendSetExcluded).not.toHaveBeenCalled();
    expect(sendCloseBox).not.toHaveBeenCalled();
    expect(button("마감하고 상자 고르기")).toBeUndefined();
  });

  it("INV-GB8b: 고르지 않은 대기는 신청 시각 순으로 1부터 번호(DB 순번은 신청 받는 중에만 있다)", () => {
    renderPage(CLOSED);
    expect(chip("수박바").getAttribute("aria-label")).toBe("대기 1번 수박바 보낼 팬에 넣기");
    expect(chip("딸기라떼").getAttribute("aria-label")).toBe("대기 2번 딸기라떼 보낼 팬에 넣기");
  });

  it("INV-GB8b S8l: 주소가 지워진 신청은 체크가 막히고 이유 한 줄, 보내지 않는다 — 다 찬 잠금은 없다", async () => {
    renderPage({
      ...CLOSED,
      capacity: 1,
      applications: [
        { ...BOX.applications[0], status: "selected" },
        { ...BOX.applications[1], status: "excluded", addressKept: false },
        { ...WAIT[1], waitlistNo: null, addressKept: false },
        { ...WAIT[0], waitlistNo: null },
      ],
    });
    for (const nick of ["달토끼", "수박바"]) {
      expect(chip(nick).getAttribute("aria-disabled")).toBe("true");
      expect(chip(nick).closest("label")!.textContent).toContain("주소가 지워져 다시 넣을 수 없습니다");
    }
    expect(host.textContent).not.toContain("받을 인원이 다 찼습니다");
    expect(chip("딸기라떼").getAttribute("aria-disabled")).toBe(null);
    await act(async () => chip("달토끼").click());
    await act(async () => chip("수박바").click());
    expect(sendRepick).not.toHaveBeenCalled();
    expect(chip("수박바").checked).toBe(false);
  });

  it("INV-GB8b: 아래 버튼은 「상자 고르기」 — 상자 선택 주소로 간다", async () => {
    renderPage(CLOSED);
    const go = button("상자 고르기")!;
    expect(go.disabled).toBe(false);
    act(() => go.click());
    expect(push).toHaveBeenCalledWith(`/creator/revgift-boxes/${BOX.id}`);
    expect(host.textContent).toContain("선택하지 않은 팬의 주소는 팬꾹에 선물이 도착하면 지웁니다.");
    // 이미 마감했으니 마감 안내는 없다
    expect(host.textContent).not.toContain("마감하면 팬이 더 신청할 수 없습니다.");
    expect(dockCount()).toBe("1명");
  });

  it("INV-GB8b (실패경로): 보낼 팬이 한 명만 남으면 그 칩은 누르기 전에 막히고 이유 한 줄, 보내지 않는다 — 둘이 되면 풀린다", async () => {
    renderPage(CLOSED);
    expect(chip("별빛").checked).toBe(true);
    expect(chip("별빛").getAttribute("aria-disabled")).toBe("true");
    expect(chip("별빛").closest("label")!.textContent).toContain("보낼 팬이 한 명은 있어야 합니다");
    await act(async () => chip("별빛").click());
    expect(sendRepick).not.toHaveBeenCalled();
    sendRepick.mockResolvedValue({ kind: "ok", data: "selected" });
    await act(async () => chip("달토끼").click());
    expect(chip("별빛").getAttribute("aria-disabled")).toBe(null);
    expect(host.textContent).not.toContain("보낼 팬이 한 명은 있어야 합니다");
  });

  it("INV-GB8b: 칩 저장을 기다리는 동안 「상자 고르기」를 눌러도 가지 않는다 — 저장이 끝난 뒤에는 간다", async () => {
    renderPage(CLOSED);
    let done: (v: unknown) => void = () => {};
    sendRepick.mockReturnValue(new Promise((r) => (done = r)));
    act(() => chip("수박바").click());
    act(() => button("상자 고르기")!.click());
    expect(push).not.toHaveBeenCalled();
    await act(async () => done({ kind: "ok", data: "selected" }));
    act(() => button("상자 고르기")!.click());
    expect(push).toHaveBeenCalledWith(`/creator/revgift-boxes/${BOX.id}`);
  });

  it("INV-GB8b: 거부 뒤 서버에서 다시 읽은 목록이 와도 거부 문구는 남고 칩은 새 값으로 바뀐다 — 페이지를 새로 그리지 않는다", async () => {
    const box = { ...BOX, ...CLOSED } as MyBox;
    act(() => root.render(<BoxPickPage box={box} />));
    sendRepick.mockResolvedValue({ kind: "refused", message: "주소가 지워져 다시 넣을 수 없습니다." });
    await act(async () => chip("달토끼").click());
    const reread = { ...box, applications: box.applications.map((x) => (x.id === W1 ? { ...x, status: "selected" as const } : x)) };
    act(() => root.render(<BoxPickPage box={reread} />));
    expect(host.querySelector("[role=alert]")!.textContent).toBe("주소가 지워져 다시 넣을 수 없습니다.");
    expect(chip("수박바").checked).toBe(true);
  });

  it("INV-GB8b (실패경로): 다시 고르기가 거부되면 서버 문구, 칩은 그대로, 같은 주소를 다시 읽는다", async () => {
    renderPage(CLOSED);
    sendRepick.mockResolvedValue({ kind: "refused", message: "주소가 지워져 다시 넣을 수 없습니다." });
    await act(async () => chip("달토끼").click());
    expect(host.querySelector("[role=alert]")!.textContent).toBe("주소가 지워져 다시 넣을 수 없습니다.");
    expect(chip("달토끼").checked).toBe(false);
    expect(refresh).toHaveBeenCalled();
  });
});
