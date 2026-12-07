import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { ANNIVERSARY_MARK_DAYS, ANNIVERSARY_MAX, ANNIVERSARY_NAME_MAX, DDAY_WINDOW_DAYS } from "@/entities/creator/model/receiving";
import { DaysSection } from "./days-section";

// 생일과 기념일 카드(내 팬꾹 설정 「프로필」 탭, creator-receiving INV-B1·B7) — 2026-12-07 배치 재작업(design-rules 58절,
// UX 명세 creator-profile 「2026-12-07 바뀌는 것 — 프로필 탭」, 카드 fankkuk-20261207-3-d1 「추천대로」):
// 가로 칸(첫 칸 생일, 그 뒤 기념일, 다음에 추가할 칸 하나) · 칸을 누르면 칸 줄 아래 그 칸 하나의 입력 · 카드에 저장 줄 하나.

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

type Initial = { birthday: { month: number; day: number } | null; anniversaries: { name: string; month: number; day: number }[] };

const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const btn = (text: string) => buttons().find((b) => b.textContent?.trim() === text);
/** 칸 줄의 칸들(버튼) — 화면 순서 */
const slots = () => [...host.querySelectorAll<HTMLButtonElement>("#days > div button[aria-expanded], #days-add")];
const bdaySlot = () => slots()[0]!;
const annSlot = (n: number) => slots().filter((b) => b.getAttribute("aria-label")?.startsWith("기념일 ") && b.id !== "days-add")[n]!;
const addSlot = () => host.querySelector<HTMLButtonElement>("#days-add");
const editor = () => host.querySelector<HTMLElement>("#days-ed");
const bar = () => host.querySelector("[data-save-bar]");
const saveBtn = () => [...(bar()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].at(-1)!;
const body = (n = 0) => JSON.parse(String(fetchMock.mock.calls[n]?.[1]?.body)) as unknown;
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
function type(el: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function render(initial: Initial) {
  act(() => root.render(<DaysSection initial={initial} today={today} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}

const ANN_LEFT = (n: number) => `${n}개 더 등록할 수 있어요`;

describe("생일과 기념일 — 가로 칸(2026-12-07 배치 재작업, design-rules 58절)", () => {
  it("제목 옆 한 줄은 D-day 가 언제 어디에 보이는지 — 코드 상수의 날 수", async () => {
    await render({ birthday: null, anniversaries: [] });
    const title = host.querySelector("#days-h")!;
    expect(title.textContent).toBe("생일과 기념일");
    expect(title.nextElementSibling?.textContent).toBe(`${DDAY_WINDOW_DAYS}일 전부터 내 팬꾹에 D-day가 보여요`);
  });

  it("비었으면 칸 둘 — 첫 칸 생일 「+ 생일 정하기 / 월·일만 받아요」, 다음 칸 「+ 기념일 추가 / 최대 개수만큼 더」. 입력과 저장 줄은 없다", async () => {
    await render({ birthday: null, anniversaries: [] });
    expect(slots()).toHaveLength(2);
    expect(bdaySlot().textContent).toBe("생일+ 생일 정하기월·일만 받아요");
    expect(addSlot()?.textContent).toBe(`기념일+ 기념일 추가${ANN_LEFT(ANNIVERSARY_MAX)}`);
    expect(slots()[1]).toBe(addSlot());
    // 빈 칸의 작은 줄은 칸의 설명으로 읽힌다
    expect(bdaySlot().getAttribute("aria-describedby")).toBe("bday-s");
    expect(addSlot()?.getAttribute("aria-describedby")).toBe("ann-s");
    expect(editor()).toBeNull();
    expect(bar()).toBeNull();
  });

  it("빈 칸만 점선 꼴 — 값이 있는 칸은 점선 꼴이 아니다(design-prompt 16-3)", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    const emptyClass = bdaySlot().className.split(" ").find((c) => !annSlot(0).className.split(" ").includes(c));
    expect(emptyClass).toBeTruthy(); // 빈 생일 칸에만 붙는 꼴
    expect(addSlot()!.className.split(" ")).toContain(emptyClass);
    expect(annSlot(0).className.split(" ")).not.toContain(emptyClass);
  });

  it("값이 있으면 칸마다 종류 · 「변경」 · 이름 · 날짜, 첫 칸은 생일이고 기념일은 저장된 순서대로 — 추가 칸은 남은 개수", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }, { name: "", month: 8, day: 20 }] });
    expect(slots().map((b) => b.textContent)).toEqual(["생일변경5월 17일", "기념일변경데뷔3월 1일", "기념일변경8월 20일", `기념일+ 기념일 추가${ANN_LEFT(ANNIVERSARY_MAX - 2)}`]);
    expect(bdaySlot().getAttribute("aria-label")).toBe("생일 5월 17일 변경");
    expect(annSlot(0).getAttribute("aria-label")).toBe("기념일 데뷔 3월 1일 변경");
  });

  it("(실패경로) 기념일이 최대 개수면 추가 칸이 없다 — 하나라도 모자라면 있다", async () => {
    const full = Array.from({ length: ANNIVERSARY_MAX }, (_, i) => ({ name: `기념일${i + 1}`, month: 1, day: i + 1 }));
    await render({ birthday: { month: 5, day: 17 }, anniversaries: full });
    expect(addSlot()).toBeNull();
    expect(slots()).toHaveLength(1 + ANNIVERSARY_MAX);
    act(() => root.unmount());
    root = createRoot(host);
    await render({ birthday: { month: 5, day: 17 }, anniversaries: full.slice(1) });
    expect(addSlot()?.textContent).toContain(ANN_LEFT(1));
  });

  it("칸을 누르면 칸 줄 아래 그 칸 하나의 입력이 열린다 — 누른 칸은 「닫기」·열림 표시, 다시 누르면 닫힌다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    expect(bdaySlot().getAttribute("aria-expanded")).toBe("true");
    expect(bdaySlot().getAttribute("aria-controls")).toBe("days-ed");
    expect(bdaySlot().textContent).toBe("생일닫기5월 17일");
    expect(editor()?.querySelector("#bday-m")).not.toBeNull();
    expect(host.querySelectorAll("#days-ed")).toHaveLength(1);
    // 입력은 누른 칸 바로 뒤(탭 이동이 칸 → 입력 순서)
    expect(bdaySlot().nextElementSibling).toBe(editor());
    await click(bdaySlot());
    expect(editor()).toBeNull();
    expect(bdaySlot().getAttribute("aria-expanded")).toBe("false");
    expect(bdaySlot().hasAttribute("aria-controls")).toBe(false);
  });

  it("다른 칸을 누르면 입력이 그 칸으로 바뀐다 — 입력은 늘 하나, 앞 칸에서 바꾼 값은 남는다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    pick("bday-m", "6");
    await click(annSlot(0));
    expect(host.querySelectorAll("#days-ed")).toHaveLength(1);
    expect(editor()?.querySelector("#bday-m")).toBeNull();
    expect(host.querySelector<HTMLInputElement>("#ann-0-name")?.value).toBe("데뷔");
    expect(bdaySlot().getAttribute("aria-expanded")).toBe("false");
    expect(bdaySlot().textContent).toBe("생일변경6월 17일");
  });

  it("입력 중인 값이 칸에 바로 보인다 — 생일 월·일, 기념일 이름(앞뒤 띄어쓰기는 빼고)", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    expect(bdaySlot().textContent).toBe("생일닫기+ 생일 정하기월·일만 받아요"); // 아직 고르지 않았다
    pick("bday-m", "5");
    pick("bday-d", "17");
    expect(bdaySlot().textContent).toBe("생일닫기5월 17일");
    await click(annSlot(0));
    type(host.querySelector<HTMLInputElement>("#ann-0-name")!, "  첫 방송  ");
    expect(annSlot(0).textContent).toBe("기념일닫기첫 방송3월 1일");
  });

  it("생일 입력은 월·일, 비어 있을 때 첫 줄은 「월」·「일」 — 월에서 「월」을 고르면 지우고 일 칸이 잠긴다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(bdaySlot());
    const monthSel = host.querySelector<HTMLSelectElement>("#bday-m")!;
    expect(monthSel.options[0]?.value).toBe("");
    expect(monthSel.options[0]?.textContent).toBe("월");
    expect(monthSel.textContent).not.toContain("정하지 않음");
    expect(editor()?.querySelector("[role='group']")?.getAttribute("aria-labelledby")).toBe("bday-l");
    expect(host.querySelector("#bday-l")?.textContent).toBe("날짜"); // 바로 위 칸이 이미 「생일」(9-4)
    pick("bday-m", "");
    const daySel = host.querySelector<HTMLSelectElement>("#bday-d")!;
    expect(daySel.disabled).toBe(true);
    expect(daySel.options[daySel.selectedIndex]?.textContent).toBe("일");
    expect(bdaySlot().textContent).toBe("생일닫기+ 생일 정하기월·일만 받아요");
  });

  it("「+ 기념일 추가」는 오늘 날짜 초안 칸을 더하고 그 칸을 연 뒤 이름 칸에 초점 — 이름 n/최대, 기념일 선물 안내, 「삭제」는 밑줄 글자 버튼", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(addSlot()!);
    expect(annSlot(0).textContent).toBe(`기념일닫기${today.month}월 ${today.day}일`);
    expect(annSlot(0).getAttribute("aria-expanded")).toBe("true");
    const name = host.querySelector<HTMLInputElement>("#days-ed input")!;
    expect(document.activeElement).toBe(name);
    expect(host.querySelector(`label[for='${name.id}']`)?.textContent).toBe("기념일 이름");
    expect(editor()!.textContent).toContain(`기념일 이름0/${ANNIVERSARY_NAME_MAX}`);
    expect(host.querySelector("#ann-mark-h")?.textContent).toBe(`기념일 ${ANNIVERSARY_MARK_DAYS}일 전부터 팬이 ‘기념일 선물’ 표시를 고를 수 있어요.`);
    expect(name.getAttribute("aria-describedby")).toBe("ann-mark-h");
    const del = btn("삭제")!;
    expect(del.className.split(" ")).toContain("btn--text");
    expect(del.className.split(" ")).not.toContain("btn--line");
    // 추가 칸은 남은 수가 하나 줄고 그대로 맨 뒤
    expect(slots().at(-1)).toBe(addSlot());
    expect(addSlot()?.textContent).toContain(ANN_LEFT(ANNIVERSARY_MAX - 1));
    expect(bar()).not.toBeNull();
  });

  it("(실패경로) 기념일 이름은 최대 글자 수에서 잘린다", async () => {
    await render({ birthday: null, anniversaries: [] });
    await click(addSlot()!);
    type(host.querySelector<HTMLInputElement>("#days-ed input")!, "가".repeat(ANNIVERSARY_NAME_MAX + 3));
    expect(host.querySelector<HTMLInputElement>("#days-ed input")?.value).toBe("가".repeat(ANNIVERSARY_NAME_MAX));
  });

  it("「삭제」는 그 기념일 칸을 빼고 입력을 닫는다 — 초점은 다음에 추가할 칸으로", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }, { name: "첫 방송", month: 8, day: 20 }] });
    await click(annSlot(0));
    await click(btn("삭제")!);
    expect(slots().map((b) => b.textContent)).toEqual(["생일+ 생일 정하기월·일만 받아요", "기념일변경첫 방송8월 20일", `기념일+ 기념일 추가${ANN_LEFT(ANNIVERSARY_MAX - 1)}`]);
    expect(editor()).toBeNull();
    expect(document.activeElement).toBe(addSlot());
  });

  it("카드의 id 는 「days」 — 옛 계정 설정 주소(#days)가 이 카드로 온다", async () => {
    await render({ birthday: null, anniversaries: [] });
    expect(host.querySelector("section#days")?.getAttribute("aria-labelledby")).toBe("days-h");
  });
});

describe("생일과 기념일 — 저장 줄은 카드에 하나, 바꾼 것이 있을 때만 (design-prompt 9-5의 4))", () => {
  it("생일을 고르면 카드 아래 저장 줄 [되돌리기][저장] → 저장하면 생일과 기념일을 함께 보내고 입력이 닫히고 「저장되었습니다.」가 남는다", async () => {
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    expect(bar()).toBeNull();
    pick("bday-m", "5");
    pick("bday-d", "17");
    expect(host.querySelectorAll("[data-save-bar]")).toHaveLength(1);
    expect([...bar()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["되돌리기", "저장"]);
    // 저장 줄은 칸 줄 뒤(입력 면보다 뒤)
    expect(editor()!.compareDocumentPosition(bar()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await click(saveBtn());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/api/creator/days");
    expect(body()).toEqual({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    expect(bar()).toBeNull();
    expect(editor()).toBeNull();
    expect(bdaySlot().textContent).toBe("생일변경5월 17일");
    expect(host.querySelector("#days-msg")?.textContent).toBe("저장되었습니다.");
    // 입력이 사라져도 초점이 화면 맨 앞(body)으로 날아가지 않게 결과 한 줄로 옮긴다
    expect(document.activeElement).toBe(host.querySelector("#days-msg"));
    // 다음 변경이 생기면 결과 한 줄은 사라지고 저장 줄이 다시 뜬다
    await click(bdaySlot());
    pick("bday-m", "6");
    expect(host.querySelector("#days-msg")?.textContent).toBe("");
    expect(bar()).not.toBeNull();
  });

  it("기념일과 생일을 함께 바꾸면 한 번에 보낸다 — 기념일 이름은 앞뒤 띄어쓰기를 빼고", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(addSlot()!);
    type(host.querySelector<HTMLInputElement>("#days-ed input")!, " 데뷔 ");
    await click(bdaySlot());
    pick("bday-m", "6");
    await click(saveBtn());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body()).toEqual({ birthday: { month: 6, day: 17 }, anniversaries: [{ name: "데뷔", month: 11, day: 14 }] });
    expect(slots().map((b) => b.textContent)).toEqual(["생일변경6월 17일", "기념일변경데뷔11월 14일", `기념일+ 기념일 추가${ANN_LEFT(ANNIVERSARY_MAX - 1)}`]);
  });

  it("(실패경로) 저장이 거부되면 입력이 펼친 채 남고 저장 줄과 서버 문구가 그대로 보인다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "날짜를 확인해 주세요." }), { status: 400 }));
    await render({ birthday: null, anniversaries: [] });
    await click(bdaySlot());
    pick("bday-m", "2");
    await click(saveBtn());
    expect(bar()).not.toBeNull();
    expect(host.querySelector("#days-err")?.textContent).toBe("날짜를 확인해 주세요.");
    expect(host.querySelector("[role='alert']")?.textContent).toBe("날짜를 확인해 주세요.");
    expect(bdaySlot().getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector("#days-msg")?.textContent).toBe("");
  });

  it("(실패경로) 이름이 빈 기념일이 있으면 보내지 않고 그 칸을 열어 이름 칸에 초점 · 칸 아래와 저장 줄에 검사 문구(8-17) — 이름을 치면 사라진다", async () => {
    const msg = `기념일 이름은 1~${ANNIVERSARY_NAME_MAX}자로 입력해 주세요.`; // 서버와 같은 검사(daysInputSchema)의 문구
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(addSlot()!); // 이름 없는 초안
    await click(annSlot(1)); // 닫는다 — 칸에는 날짜만 보여 다 된 것처럼 보인다
    expect(editor()).toBeNull();
    await click(saveBtn());
    expect(annSlot(1).getAttribute("aria-expanded")).toBe("true");
    const name = host.querySelector<HTMLInputElement>("#days-ed input")!;
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(name.getAttribute("aria-describedby")).toBe("ann-name-err ann-mark-h");
    expect(name.nextElementSibling?.id).toBe("ann-name-err");
    expect(host.querySelector("#ann-name-err")?.textContent).toBe(msg);
    expect(host.querySelector("#days-err")?.textContent).toBe(msg); // 저장 줄에도(8-17의 1))
    expect(fetchMock).not.toHaveBeenCalled();
    type(name, "첫 방송");
    expect(host.querySelector("#ann-name-err")).toBeNull();
    expect(name.hasAttribute("aria-invalid")).toBe(false);
  });

  it("(실패경로) 이름이 다 있으면 거부돼도 칸을 새로 열지 않는다 — 오류는 저장 줄에만", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "날짜를 확인해 주세요." }), { status: 400 }));
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(annSlot(0));
    pick("ann-0-m", "4");
    await click(annSlot(0)); // 닫기
    await click(saveBtn());
    expect(editor()).toBeNull();
    expect(host.querySelector("#ann-name-err")).toBeNull();
    expect(host.querySelector("#days-err")?.textContent).toBe("날짜를 확인해 주세요.");
  });

  it("(실패경로) 이름을 고친 뒤 서버가 거부하면 그 문구는 저장 줄에만 — 앞서 걸렸던 이름 칸 아래에 붙지 않는다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }), { status: 500 }));
    await render({ birthday: null, anniversaries: [] });
    await click(addSlot()!);
    await click(saveBtn()); // 이름이 비어 걸린다 — 보내지 않음
    expect(host.querySelector("#ann-name-err")).not.toBeNull();
    type(host.querySelector<HTMLInputElement>("#days-ed input")!, "데뷔");
    await click(saveBtn());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(host.querySelector("#days-err")?.textContent).toBe("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    expect(host.querySelector("#ann-name-err")).toBeNull();
    expect(host.querySelector("#days-ed input")?.hasAttribute("aria-invalid")).toBe(false);
  });

  it("저장 중에 값을 더 고치고 있으면 저장이 끝나도 그 입력은 열린 채 — 치던 칸이 사라지지 않고 저장 줄도 남는다", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finish = resolve)));
    await render({ birthday: null, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    pick("bday-m", "5");
    await click(saveBtn()); // 아직 끝나지 않았다
    await click(annSlot(0));
    const name = host.querySelector<HTMLInputElement>("#ann-0-name")!;
    name.focus();
    type(name, "데뷔일");
    await act(async () => finish(new Response("{}", { status: 200 })));
    await act(async () => await new Promise((r) => setTimeout(r, 0)));
    expect(annSlot(0).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(host.querySelector("#ann-0-name"));
    expect(bar()).not.toBeNull(); // 「데뷔일」은 아직 저장 전
    expect(body()).toEqual({ birthday: { month: 5, day: 1 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
  });

  it("(실패경로) 저장 중에는 다시 보내지 않는다 — 요청이 끝나기 전 「저장」을 또 눌러도 한 번", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finish = resolve)));
    await render({ birthday: null, anniversaries: [] });
    await click(bdaySlot());
    pick("bday-m", "5");
    await click(saveBtn());
    expect(saveBtn().textContent).toBe("저장 중…");
    await click(saveBtn());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => finish(new Response("{}", { status: 200 })));
    await act(async () => await new Promise((r) => setTimeout(r, 0)));
    expect(bdaySlot().textContent).toBe("생일변경5월 1일");
  });

  it("「되돌리기」는 저장된 값으로 돌리고(더한 초안 칸도 뺀다) 입력과 저장 줄을 닫는다 — 보내지 않는다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [{ name: "데뷔", month: 3, day: 1 }] });
    await click(bdaySlot());
    pick("bday-m", "6");
    await click(addSlot()!);
    await click(btn("되돌리기")!);
    expect(bar()).toBeNull();
    expect(editor()).toBeNull();
    expect(slots().map((b) => b.textContent)).toEqual(["생일변경5월 17일", "기념일변경데뷔3월 1일", `기념일+ 기념일 추가${ANN_LEFT(ANNIVERSARY_MAX - 1)}`]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("(실패경로) 칸을 열기만 하고 값을 바꾸지 않으면 저장 줄이 없다 — 고친 값을 원래대로 돌려놓아도 없다", async () => {
    await render({ birthday: { month: 5, day: 17 }, anniversaries: [] });
    await click(bdaySlot());
    expect(bar()).toBeNull();
    pick("bday-m", "6");
    expect(bar()).not.toBeNull();
    pick("bday-m", "5");
    expect(bar()).toBeNull();
  });
});
