import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { ANNIVERSARY_MAX, DDAY_WINDOW_DAYS } from "@/entities/creator/model/receiving";
import { DaysSection } from "./days-section";

// 생일과 기념일 판(프로필 수정 「프로필」 탭, creator-receiving INV-B1·B7) — 저장 버튼은 바꾼 값이 있을 때만 누를 수 있다(2026-11-14 재디자인).
// 2026-12-06 v4(design-rules 58절): 카드 안 줄 둘 — 비었으면 빈 칸 문장 + 점선 추가 버튼, 값이 있으면 날짜 칩 + 「변경」.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const today = { year: 2026, month: 11, day: 14 };
let host: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const btn = (text: string) => buttons().find((b) => b.textContent?.trim() === text);
const saveBtn = () => btn("저장");
const fold = (id: string) => host.querySelector<HTMLElement>(`[data-fold='${id}']`)!;
const toggle = (id: string) => fold(id).querySelector<HTMLButtonElement>("button[aria-expanded]")!;
async function click(el: HTMLElement) {
  await act(async () => el.click());
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}
function pick(id: string, value: string) {
  const sel = host.querySelector<HTMLSelectElement>(`#${id}`)!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(sel, value);
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function render(initial: { birthday: { month: number; day: number } | null; anniversaries: { name: string; month: number; day: number }[] }) {
  act(() => root.render(<DaysSection initial={initial} today={today} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}

const BDAY_EMPTY = `등록하면 크리에이터 페이지에 ${DDAY_WINDOW_DAYS}일 전부터 D-day가 표시됩니다.`;
const ANN_EMPTY = `등록된 기념일이 없습니다. ${ANNIVERSARY_MAX}개까지 등록할 수 있습니다.`;

describe("생일과 기념일 — 카드 안 줄 둘(2026-12-06 v4, design-rules 58절)", () => {
  it("비었으면 줄마다 빈 칸 문장(코드 상수의 사실) + 점선 추가 버튼 — 입력칸과 저장 줄은 없다", async () => {
    await render({ birthday: null, anniversaries: [] });
    expect(host.querySelector("#days h2")?.textContent).toBe("생일과 기념일");
    expect(fold("bday").textContent).toBe(`생일${BDAY_EMPTY}+ 생일 정하기`);
    expect(fold("ann").textContent).toBe(`기념일${ANN_EMPTY}+ 기념일 추가`);
    // 점선 추가 버튼은 밑줄 글자 버튼(.btn--text)이 아니다
    for (const id of ["bday", "ann"]) expect(toggle(id).classList.contains("btn--text")).toBe(false);
    expect(host.querySelector("select")).toBeNull();
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(saveBtn()).toBeUndefined();
    for (const id of ["bday", "ann"]) expect(toggle(id).getAttribute("aria-expanded")).toBe("false");
  });

  it("값이 있으면 날짜 칩 + 밑줄 글자 「변경」 — 생일 「5월 17일」, 기념일 「이름 · 날짜」 칩마다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }, { name: "첫 방송", month: 4, day: 2 }] });
    expect(fold("bday").textContent).toBe("생일5월 17일변경");
    expect(fold("ann").textContent).toBe("기념일데뷔 · 3월 1일첫 방송 · 4월 2일변경");
    for (const id of ["bday", "ann"]) expect(toggle(id).classList.contains("btn--text")).toBe(true);
  });

  it("(실패경로) 빈 칸 문장은 값이 있으면 보이지 않는다 — 생일만 있으면 기념일 줄에만 문장", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    expect(fold("bday").textContent).not.toContain(BDAY_EMPTY);
    expect(fold("ann").textContent).toContain(ANN_EMPTY);
  });

  it("기념일이 비었을 때 「+ 기념일 추가」 한 번이면 초안 한 줄이 들어가고 그 이름 칸에 초점 — 칸 안에 빈 칸 문장을 다시 두지 않는다", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(toggle("ann"));
    const names = fold("ann").querySelectorAll<HTMLInputElement>("input[id^='ann-'][id$='-name']");
    expect(names).toHaveLength(1);
    expect(document.activeElement).toBe(names[0]);
    expect(fold("ann").querySelector("#ann-body")!.textContent).not.toContain("등록된 기념일이 없습니다");
    // 닫았다 다시 열면 초안을 또 넣지 않는다(이미 한 줄 있음)
    await click(toggle("ann"));
    await click(toggle("ann"));
    expect(fold("ann").querySelectorAll("input[id^='ann-'][id$='-name']")).toHaveLength(1);
  });

  it("(실패경로) 기념일이 있으면 「변경」으로 열어도 초안을 더하지 않는다 — 저장된 줄만", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(toggle("ann"));
    expect(fold("ann").querySelectorAll("input[id^='ann-'][id$='-name']")).toHaveLength(1);
    expect(host.querySelector("[data-save-bar]")).toBeNull();
  });

  it("생일 빈 칸을 열면 D-day 안내는 줄의 문장 한 번뿐 — 값이 있으면 칸 안에 안내", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(toggle("bday"));
    expect(fold("bday").textContent!.split(`${DDAY_WINDOW_DAYS}일 전부터`).length - 1).toBe(1);
    act(() => root.unmount());
    root = createRoot(host);
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(toggle("bday"));
    expect(host.querySelector("#bday-body")!.textContent).toContain(`${DDAY_WINDOW_DAYS}일 전부터 D-day 표시`);
  });

  it("점선 「+ 생일 정하기」를 누르면 줄 아래 입력칸이 열리고 버튼은 밑줄 글자 「닫기」", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(toggle("bday"));
    expect(fold("bday").querySelectorAll("select")).toHaveLength(2);
    expect(toggle("bday").textContent).toBe("닫기");
    expect(toggle("bday").classList.contains("btn--text")).toBe(true);
  });

  it("버튼을 누르면 그 자리에 입력칸이 펼쳐지고 버튼은 「닫기」, 다시 누르면 접힌다", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(toggle("bday"));
    expect(toggle("bday").getAttribute("aria-expanded")).toBe("true");
    expect(toggle("bday").textContent).toBe("닫기");
    expect(fold("bday").querySelectorAll("select")).toHaveLength(2);
    expect(fold("ann").querySelector("select, input")).toBeNull();
    await click(toggle("bday"));
    expect(host.querySelector("select")).toBeNull();
    // 생일이 없으면 「추가」(값이 있으면 「변경」 — 상태표 row_closed)
    expect(toggle("bday").textContent).toBe("+ 생일 정하기");
  });

  it("주소가 #days 면 두 줄을 펼친 채 연다", async () => {
    window.history.replaceState(null, "", "/creator/profile#days");
    await render({ birthday: null, anniversaries: [] });
    for (const id of ["bday", "ann"]) expect(toggle(id).getAttribute("aria-expanded")).toBe("true");
    window.history.replaceState(null, "", "/");
  });

  it("같은 화면에서 주소가 #days 로 바뀌면(안내 링크를 누름) 두 줄을 펼친다", async () => {
    await render({ birthday: null, anniversaries: [] });
    expect(toggle("bday").getAttribute("aria-expanded")).toBe("false");
    try {
      act(() => {
        window.history.replaceState(null, "", "/creator/profile#days");
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
      for (const id of ["bday", "ann"]) expect(toggle(id).getAttribute("aria-expanded")).toBe("true");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
});

describe("생일과 기념일 — 저장 줄은 접는 칸마다, 바꾼 것이 있을 때만 (design-prompt 9-5의 4))", () => {
  it("생일을 고르면 그 줄 아래 저장 줄 [되돌리기][저장] → 저장하면 생일만 바꿔 보내고(기념일은 저장된 값) 줄이 닫히고 「저장되었습니다.」가 남는다", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(toggle("bday"));
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    pick("bday-m", "5");
    pick("bday-d", "17");
    const bar = host.querySelector("[data-save-bar]")!;
    expect([...bar.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["되돌리기", "저장"]);
    // 저장 줄은 생일 줄 바로 뒤 — 기념일 줄보다 앞
    expect(bar.compareDocumentPosition(fold("ann")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await click(saveBtn()!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(toggle("bday").getAttribute("aria-expanded")).toBe("false");
    expect(fold("bday").textContent).toBe("생일5월 17일변경");
    expect(host.querySelector("#days-bday-msg")?.textContent).toBe("저장되었습니다.");
    // 줄이 사라져도 초점이 화면 맨 앞(body)으로 날아가지 않게 결과 한 줄로 옮긴다
    expect(document.activeElement).toBe(host.querySelector("#days-bday-msg"));
    // 다음 변경이 생기면 결과 한 줄은 사라지고 저장 줄이 다시 뜬다
    await click(toggle("bday"));
    pick("bday-m", "6");
    expect(host.querySelector("#days-bday-msg")?.textContent).toBe("");
    expect(host.querySelector("[data-save-bar]")).not.toBeNull();
  });

  it("(실패경로) 저장이 거부되면 칸이 펼친 채 남고 저장 줄과 서버 문구가 그대로 보인다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "날짜를 확인해 주세요." }), { status: 400 }));
    await render({ birthday: null, anniversaries: [] });
    await click(toggle("bday"));
    pick("bday-m", "2");
    await click(saveBtn()!);
    expect(host.querySelector("[data-save-bar]")).not.toBeNull();
    expect(host.querySelector("[role='alert']")?.textContent).toBe("날짜를 확인해 주세요.");
    expect(toggle("bday").getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector("#days-bday-msg")?.textContent).toBe("");
  });

  it("「되돌리기」는 저장된 값으로 돌리고 저장 줄을 닫는다 — 보내지 않는다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(toggle("bday"));
    pick("bday-m", "6");
    await click(btn("되돌리기")!);
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(host.querySelector<HTMLSelectElement>("#bday-m")?.value).toBe("5");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("기념일 칸의 저장은 기념일만 바꿔 보낸다 — 생일은 저장된 값", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(toggle("ann")); // 비었을 때 「+ 기념일 추가」는 초안 한 줄을 바로 넣는다
    const name = fold("ann").querySelector<HTMLInputElement>("input")!;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(name, "데뷔");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(saveBtn()!);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 11, day: 14 }] });
    expect(fold("ann").textContent).toMatch(/^기념일(데뷔 · )?11월 14일변경$/);
    // 칸 안의 「삭제」는 밑줄 글자 버튼(design-prompt 1-3)
    await click(toggle("ann"));
    const del = btn("삭제")!;
    expect(del.className.split(" ")).toContain("btn--text");
    expect(del.className.split(" ")).not.toContain("btn--line");
    expect(host.querySelector("#days-ann-msg")?.textContent).toBe("저장되었습니다.");
    expect(document.activeElement).toBe(host.querySelector("#days-ann-msg"));
  });

  it("두 줄은 같은 곳에 함께 보낸다 — 생일 저장이 끝나기 전에 기념일을 저장하면 기념일 요청은 그 뒤에 나가고, 방금 저장한 생일을 싣는다(옛 생일로 되돌리지 않는다)", async () => {
    await render({ birthday: { month: 1, day: 1 }, anniversaries: [] });
    let finishFirst: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finishFirst = resolve)));
    const barSave = (part: "bday" | "ann") => [...host.querySelector(`#days-${part}-msg`)!.previousElementSibling!.querySelectorAll<HTMLButtonElement>("button")].at(-1)!;

    await click(toggle("bday"));
    pick("bday-m", "5");
    await click(barSave("bday")); // 생일 요청은 아직 끝나지 않았다
    await click(toggle("ann")); // 비었을 때 「+ 기념일 추가」는 초안 한 줄을 바로 넣는다
    await click(barSave("ann"));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => finishFirst(new Response("{}", { status: 200 })));
    await act(async () => await new Promise((r) => setTimeout(r, 0)));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ birthday: { month: 5, day: 1 }, anniversaries: [{ name: "", month: 11, day: 14 }] });
    expect(fold("bday").textContent).toBe("생일5월 1일변경");
    expect(fold("ann").textContent).toMatch(/^기념일(데뷔 · )?11월 14일변경$/);
  });

  it("(실패경로) 앞 저장이 거부되면 뒤 저장은 저장된 옛 값을 싣는다 — 거부된 값을 저장된 것처럼 보내지 않는다", async () => {
    await render({ birthday: { month: 1, day: 1 }, anniversaries: [] });
    let finishFirst: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finishFirst = resolve)));
    const barSave = (part: "bday" | "ann") => [...host.querySelector(`#days-${part}-msg`)!.previousElementSibling!.querySelectorAll<HTMLButtonElement>("button")].at(-1)!;

    await click(toggle("bday"));
    pick("bday-m", "5");
    await click(barSave("bday"));
    await click(toggle("ann")); // 비었을 때 「+ 기념일 추가」는 초안 한 줄을 바로 넣는다
    await click(barSave("ann"));

    await act(async () => finishFirst(new Response(JSON.stringify({ message: "날짜를 확인해 주세요." }), { status: 400 })));
    await act(async () => await new Promise((r) => setTimeout(r, 0)));
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ birthday: { month: 1, day: 1 }, anniversaries: [{ name: "", month: 11, day: 14 }] });
    expect(fold("bday").textContent).toMatch(/^생일1월 1일닫기/); // 거부되면 칸이 펼친 채 남고 지금 값은 저장된 값
    expect(host.querySelector("#days-bday-err")?.textContent).toBe("날짜를 확인해 주세요.");
  });
});
