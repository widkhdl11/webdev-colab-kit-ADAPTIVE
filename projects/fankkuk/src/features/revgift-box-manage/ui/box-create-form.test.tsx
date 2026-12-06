import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOX_CAPACITY_MAX, BOX_DESCRIPTION_MAX, BOX_NAME_MAX } from "@/entities/revgift-box/model/box-rules";
import { BOX_CAPACITY_QUICK } from "../model/box-create-input";

// 선물함 만들기 모달 — 한 화면 폼(UX 명세 creator-revgifts-new 「만들기 모달」 · design-prompt 17절, 2026-12-06 단계 셋에서 합침).
// 서버로 가는 요청은 가짜로 둔다 — 시험 대상은 한 화면 구성 · 제출할 때 검사 · 요약 줄 · 인원 칸과 칩의 맞물림이다.
const sendCreateBox = vi.fn();
vi.mock("../api/box-requests", () => ({ sendCreateBox: (...a: unknown[]) => sendCreateBox(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { BoxCreateDialog } from "./box-create-form";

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
if (typeof window !== "undefined" && !window.requestAnimationFrame) {
  window.requestAnimationFrame = (cb: FrameRequestCallback) => window.setTimeout(() => cb(0), 0);
}

let host: HTMLDivElement;
let root: Root;
const onCreated = vi.fn();
beforeEach(() => {
  sendCreateBox.mockReset();
  onCreated.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<BoxCreateDialog open onClose={() => {}} onCreated={onCreated} linkFor={() => null} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const count = (id: string) => document.getElementById(id)!;
const form = () => document.querySelector("form#bc-form") as HTMLFormElement;
const submitBtn = () => document.querySelector('button[type="submit"][form="bc-form"]') as HTMLButtonElement;
const buttons = (label: string) => [...document.querySelectorAll("button")].filter((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === label);
const chip = (n: number) => buttons(`${n}명`)[0] as HTMLButtonElement;
// 「입력한 내용을 지울까요?」 창 — 닫혀 있어도 글자는 문서에 있으므로 열린 창만 본다
const openConfirm = () => [...document.querySelectorAll("dialog[open]")].find((d) => d.textContent?.includes("입력한 내용을 지울까요?")) ?? null;
const previewText = () => (document.querySelector("#bc-form > div[aria-hidden='true']") as HTMLElement).textContent;
function type(el: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const click = (el: HTMLElement) => act(() => el.click());
async function submit() {
  await act(async () => {
    form().requestSubmit();
  });
}

describe("선물함 만들기 — 한 화면", () => {
  it("입력 넷이 한 화면에 함께 있고, 진행 표시·「다음」·「이전」이 없다(17-1·17-4)", () => {
    expect(input("bc-name")).not.toBeNull();
    expect(input("bc-desc")).not.toBeNull();
    expect(input("bc-count")).not.toBeNull();
    expect(document.querySelectorAll('input[name="bc-scope"]')).toHaveLength(2);
    expect(document.querySelector('[role="progressbar"]')).toBeNull();
    expect(buttons("다음")).toHaveLength(0);
    expect(buttons("이전")).toHaveLength(0);
    expect(document.body.textContent).not.toContain("다음:");
  });

  it("주 버튼은 「선물함 만들기」 하나이고, 비어 있어도 꺼 두지 않는다(17-3 3)·5))", () => {
    expect(document.querySelectorAll('button[type="submit"]')).toHaveLength(1);
    expect(submitBtn().textContent).toBe("선물함 만들기");
    expect(submitBtn().disabled).toBe(false);
    expect(submitBtn().hasAttribute("aria-disabled")).toBe(false);
  });

  it("공개 범위는 공개가 미리 골라져 있다", () => {
    const [pub, priv] = [...document.querySelectorAll<HTMLInputElement>('input[name="bc-scope"]')];
    expect(pub.checked).toBe(true);
    expect(priv.checked).toBe(false);
  });
});

describe("선물함 만들기 — 제출할 때 검사(17-3 4))", () => {
  it("입력하는 동안에는 안내가 뜨지 않는다 — 글자 수만 바뀐다", () => {
    type(input("bc-name"), "");
    type(input("bc-count"), "");
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
  });

  it("빈 채로 제출하면 이름·인원 칸 아래에 안내, 요청은 보내지 않고 초점은 첫 오류 칸(이름)으로", async () => {
    await submit();
    expect(sendCreateBox).not.toHaveBeenCalled();
    expect(document.getElementById("bc-name-err")?.textContent).toBe("선물함 이름을 입력해 주세요.");
    expect(document.getElementById("bc-count-err")?.textContent).toBe(`받을 인원을 1~${BOX_CAPACITY_MAX}명으로 입력해 주세요.`);
    expect(document.getElementById("bc-desc-err")).toBeNull();
    expect(input("bc-name").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input("bc-name"));
  });

  it("이름만 채우면 초점은 인원 칸으로 — 위에서 아래 순서의 첫 오류", async () => {
    type(input("bc-name"), "겨울 선물");
    await submit();
    expect(document.getElementById("bc-name-err")).toBeNull();
    expect(document.activeElement).toBe(input("bc-count"));
  });

  it("간단한 설명의 보이지 않는 글자는 제출할 때 설명 칸 아래에서 막는다", async () => {
    type(input("bc-name"), "겨울 선물");
    type(input("bc-desc"), "고마운​팬");
    type(input("bc-count"), "10");
    await submit();
    expect(sendCreateBox).not.toHaveBeenCalled();
    expect(document.getElementById("bc-desc-err")?.textContent).toBe(`간단한 설명은 한 줄로 ${BOX_DESCRIPTION_MAX}자까지 입력할 수 있습니다.`);
    expect(document.activeElement).toBe(input("bc-desc"));
  });

  it("칸을 고치면 그 칸의 안내만 지운다", async () => {
    await submit();
    type(input("bc-name"), "겨");
    expect(document.getElementById("bc-name-err")).toBeNull();
    expect(document.getElementById("bc-count-err")).not.toBeNull();
  });

  it("다 채우면 한 번에 보낸다 — 이름·설명은 앞뒤 공백을 빼고, 빈 설명은 null", async () => {
    sendCreateBox.mockResolvedValue({ kind: "ok", data: "box-1" });
    type(input("bc-name"), "  겨울 선물 ");
    type(input("bc-count"), "30");
    click(document.querySelectorAll<HTMLInputElement>('input[name="bc-scope"]')[1]);
    await submit();
    expect(sendCreateBox).toHaveBeenCalledWith({ name: "겨울 선물", description: null, capacity: 30, isPublic: false });
    expect(onCreated).toHaveBeenCalledWith("box-1");
    expect(document.body.textContent).toContain("선물함을 만들었습니다");
  });

  it("저장이 거부되면 서버 문구를 주 버튼 위에 보이고, 버튼 글자는 「다시 만들기」", async () => {
    sendCreateBox.mockResolvedValue({ kind: "refused", message: "간단한 설명에 쓸 수 없는 말이 들어 있습니다." });
    type(input("bc-name"), "겨울 선물");
    type(input("bc-count"), "10");
    await submit();
    const alert = form().querySelector('[role="alert"]');
    expect(alert?.textContent).toBe("간단한 설명에 쓸 수 없는 말이 들어 있습니다.");
    expect(form().lastElementChild).toBe(alert);
    expect(submitBtn().textContent).toBe("다시 만들기");
    expect(input("bc-name").value).toBe("겨울 선물");
  });
});

describe("선물함 만들기 — 보내는 중 · 다시 누르기 · 닫기", () => {
  it("같은 틈에 두 번 눌러도 한 번만 보낸다", async () => {
    let finish: (v: unknown) => void = () => {};
    sendCreateBox.mockReturnValue(new Promise((r) => (finish = r)));
    type(input("bc-name"), "겨울 선물");
    type(input("bc-count"), "10");
    await act(async () => {
      form().requestSubmit();
      form().requestSubmit();
    });
    expect(sendCreateBox).toHaveBeenCalledTimes(1);
    expect(submitBtn().textContent).toBe("만드는 중…");
    await act(async () => finish({ kind: "ok", data: "box-1" }));
  });

  it("저장 실패 뒤 칸을 비우고 다시 누르면 옛 저장 실패 문구는 사라지고 칸 안내만 남는다", async () => {
    sendCreateBox.mockResolvedValue({ kind: "refused", message: "간단한 설명에 쓸 수 없는 말이 들어 있습니다." });
    type(input("bc-name"), "겨울 선물");
    type(input("bc-count"), "10");
    await submit();
    expect(form().querySelector('[role="alert"]')).not.toBeNull();
    type(input("bc-name"), "");
    await submit();
    expect(form().querySelector('[role="alert"]')).toBeNull();
    expect(document.getElementById("bc-name-err")).not.toBeNull();
    expect(submitBtn().textContent).toBe("선물함 만들기");
  });

  it("비공개만 골라도 닫을 때 「입력한 내용을 지울까요?」를 묻는다", () => {
    click(document.querySelectorAll<HTMLInputElement>('input[name="bc-scope"]')[1]);
    click(buttons("닫기")[0]);
    expect(openConfirm()?.textContent).toContain("입력한 내용을 지울까요?");
  });

  it("아무것도 바꾸지 않았으면 묻지 않고 닫는다", () => {
    const onClose = vi.fn();
    act(() => root.render(<BoxCreateDialog open onClose={onClose} onCreated={onCreated} linkFor={() => null} />));
    click(buttons("닫기")[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(openConfirm()).toBeNull();
  });
});

describe("선물함 만들기 — 요약 줄(17-3 2))", () => {
  it("이름 전에는 「새 선물함」, 입력하면 그 이름 — 인원·공개 범위도 바로 따라온다", () => {
    expect(previewText()).toBe("새 선물함공개");
    type(input("bc-name"), "겨울 선물");
    type(input("bc-count"), "30");
    expect(previewText()).toBe("겨울 선물30명 · 공개");
    click(document.querySelectorAll<HTMLInputElement>('input[name="bc-scope"]')[1]);
    expect(previewText()).toBe("겨울 선물30명 · 비공개");
  });
});

describe("선물함 만들기 — 받을 인원(17-5 2))", () => {
  it("범위는 칸 이름 옆에 적는다", () => {
    expect(document.querySelector('label[for="bc-count"]')?.textContent).toBe(`받을 인원1~${BOX_CAPACITY_MAX}명`);
  });

  it("칩을 누르면 숫자 칸이 그 값이 되고, 칸에 칩 값을 치면 그 칩이 골라진다", () => {
    const n = BOX_CAPACITY_QUICK[1];
    click(chip(n));
    expect(input("bc-count").value).toBe(String(n));
    expect(chip(n).getAttribute("aria-pressed")).toBe("true");
    type(input("bc-count"), String(BOX_CAPACITY_QUICK[0]));
    expect(chip(BOX_CAPACITY_QUICK[0]).getAttribute("aria-pressed")).toBe("true");
    expect(chip(n).getAttribute("aria-pressed")).toBe("false");
  });

  it("칩에 없는 값이면 어느 칩도 골라지지 않는다", () => {
    click(chip(BOX_CAPACITY_QUICK[0]));
    click(buttons("1명 늘리기")[0]);
    expect(input("bc-count").value).toBe(String(BOX_CAPACITY_QUICK[0] + 1));
    expect(document.querySelectorAll('button.chip[aria-pressed="true"]')).toHaveLength(0);
  });

  it("빈 칸에서 − / + 는 1 부터, 끝에서는 멈춘다", () => {
    click(buttons("1명 줄이기")[0]);
    expect(input("bc-count").value).toBe("1");
    click(buttons("1명 줄이기")[0]);
    expect(input("bc-count").value).toBe("1");
    type(input("bc-count"), String(BOX_CAPACITY_MAX));
    click(buttons("1명 늘리기")[0]);
    expect(input("bc-count").value).toBe(String(BOX_CAPACITY_MAX));
  });

  it("숫자가 아닌 글자는 받지 않고, 범위 밖 값은 칸을 떠날 때 범위 안으로 맞춘다", () => {
    type(input("bc-count"), "3a0");
    expect(input("bc-count").value).toBe("30");
    type(input("bc-count"), String(BOX_CAPACITY_MAX + 50));
    act(() => input("bc-count").dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(input("bc-count").value).toBe(String(BOX_CAPACITY_MAX));
    type(input("bc-count"), "0");
    act(() => input("bc-count").dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(input("bc-count").value).toBe("1");
  });
});

describe("선물함 만들기 — 글자 수", () => {
  it("이름·간단한 설명 칸의 라벨 줄에 「n / 최대자」 — 입력하면 바로 바뀐다", () => {
    expect(count("bc-name-count").textContent).toBe(`0 / ${BOX_NAME_MAX}자`);
    expect(count("bc-desc-count").textContent).toBe(`0 / ${BOX_DESCRIPTION_MAX}자`);
    type(input("bc-name"), "겨울 선물");
    expect(count("bc-name-count").textContent).toBe(`5 / ${BOX_NAME_MAX}자`);
    type(input("bc-desc"), "고마운 팬에게");
    expect(count("bc-desc-count").textContent).toBe(`7 / ${BOX_DESCRIPTION_MAX}자`);
  });

  it("한도에 닿았을 때만 글자 수를 진하게(data-full) — 왜 더 안 써지는지 보이게", () => {
    type(input("bc-name"), "가".repeat(BOX_NAME_MAX - 1));
    expect(count("bc-name-count").hasAttribute("data-full")).toBe(false);
    type(input("bc-name"), "가".repeat(BOX_NAME_MAX));
    expect(count("bc-name-count").hasAttribute("data-full")).toBe(true);
  });

  it("낭독기: 입력칸 설명에 글자 수가 연결된다 — 오류가 있을 때도 함께", async () => {
    expect(input("bc-name").getAttribute("aria-describedby")?.split(" ")).toContain("bc-name-count");
    expect(input("bc-desc").getAttribute("aria-describedby")?.split(" ")).toContain("bc-desc-count");
    await submit();
    expect(input("bc-name").getAttribute("aria-describedby")?.split(" ")).toEqual(["bc-name-err", "bc-name-count"]);
  });
});
