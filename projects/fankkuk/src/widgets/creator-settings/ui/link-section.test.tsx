import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { LinkSection } from "./link-section";

// 설정의 선물 링크 칸 (creator-link INV-E4). 잠금 남은 날이 보이는지, 읽어 주는 연결이 맞는지 본다. 사진은 프로필 수정 화면 시험(creator-profile-edit-page.test)이, 공지 이미지는 채널 탭 구역 시험(creator-customize/ui/customize-sections.test)이 본다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const handleInput = () => host.querySelector<HTMLInputElement>("#link-handle");
const describedTexts = (el: Element | null) =>
  (el?.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => host.querySelector(`#${id}`));

async function render(props: Parameters<typeof LinkSection>[0]) {
  act(() => root.render(<LinkSection {...props} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}
/** 주소 줄의 「변경」(열면 「닫기」) — 2026-12-06 v4 */
const changeToggle = () => host.querySelector<HTMLButtonElement>("button[aria-expanded]");
async function openEditor() {
  await act(async () => changeToggle()!.click());
}

describe("INV-E4: 아이디 잠금 남은 날", () => {
  it("INV-E4 S4 (실패경로): 잠겨 있으면 주소 줄 아래 남은 날 한 줄 — 「변경」은 흐리고 눌러도 입력칸이 열리지 않는다", async () => {
    await render({ initial: { handle: "haru", lockedDays: 12, photoPath: null } });
    const hint = host.querySelector("#link-handle-hint");
    expect(hint?.textContent).toBe("링크 주소 변경까지 12일 남았습니다.");
    expect(changeToggle()?.textContent).toBe("변경");
    expect(changeToggle()?.getAttribute("aria-disabled")).toBe("true");
    expect(describedTexts(changeToggle())).toContain(hint);
    await openEditor();
    expect(handleInput()).toBeNull();
    expect(button("링크 주소 변경")).toBeUndefined();
  });

  it("v4: 주소가 있으면 한 줄 「링크 주소 · 주소 · 복사 · 변경」 — 입력칸은 「변경」을 눌러야 열린다", async () => {
    await render({ initial: { handle: "haru", lockedDays: 0, photoPath: null } });
    expect(handleInput()).toBeNull();
    expect(host.textContent).toContain("fankkuk.com/haru");
    expect(button("복사")).toBeDefined();
    await openEditor();
    expect(changeToggle()?.textContent).toBe("닫기");
    expect(handleInput()).not.toBeNull();
  });

  it("v4 (실패경로): 고치다 「닫기」를 누르면 입력값과 안내를 버린다 — 다시 열면 지금 주소, 안내 없음", async () => {
    await render({ initial: { handle: "haru", lockedDays: 0, photoPath: null } });
    await openEditor();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(handleInput(), "HARU ");
      handleInput()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("링크 주소 변경")!.click());
    expect(host.textContent).toContain("현재 링크 주소와 같습니다.");
    await openEditor(); // 닫기
    await openEditor(); // 다시 열기
    expect(handleInput()!.value).toBe("haru");
    expect(host.textContent).not.toContain("현재 링크 주소와 같습니다.");
  });

  it("v4: 주소가 없으면 입력칸이 처음부터 열려 있다 — 「링크 주소 등록」", async () => {
    await render({ initial: { handle: null, lockedDays: 0, photoPath: null } });
    expect(handleInput()).not.toBeNull();
    expect(button("링크 주소 등록")).toBeDefined();
  });

  it("INV-E4: 잠금이 없으면 바꾸기 버튼이 있고, 안내에 남은 날 대신 꼴과 주소 앞부분이 보인다", async () => {
    await render({ initial: { handle: "haru", lockedDays: 0, photoPath: null } });
    await openEditor();
    expect(handleInput()?.disabled).toBe(false);
    expect(button("링크 주소 변경")).toBeDefined();
    const hint = host.querySelector("#link-handle-hint")?.textContent ?? "";
    expect(hint).not.toMatch(/일 뒤에/);
    // 화면에 보이는 「fankkuk.com/」 앞부분을 읽어 주는 안내에도 넣는다
    expect(hint).toContain("fankkuk.com/");
  });

  it("INV-E4: 지금 주소와 같은 값(대소문자·앞뒤 공백만 다름)은 확인 창 없이 「같아요」", async () => {
    await render({ initial: { handle: "haru", lockedDays: 0, photoPath: null } });
    await openEditor();
    const input = handleInput()!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "  HARU ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("링크 주소 변경")!.click());
    expect(host.querySelector("#link-msg")?.textContent).toContain("현재 링크 주소와 같습니다.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("다른 구역으로 옮긴 칸", () => {
  it("INV-E10: 선물 링크 칸에는 사진·공지 이미지 칸도, 사진 안내 줄도 없다(2026-11-13 — 사진은 채널 탭 위 판·계정 탭)", async () => {
    await render({ initial: { handle: "haru", lockedDays: 0, photoPath: null } });
    expect(host.querySelector("input[type='file']")).toBeNull();
    expect(host.querySelector("a[href*='notice']")).toBeNull();
    expect(host.querySelector("a[href^='/creator/profile']")).toBeNull();
    expect(host.textContent).not.toContain("사진");
    expect(host.querySelector("a[href='/creator/customize']")).toBeNull();
  });
});
