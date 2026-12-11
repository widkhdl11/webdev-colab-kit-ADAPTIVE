import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotify = vi.fn();
vi.mock("@/features/notify-settings/api/send-notify-settings", () => ({ sendNotifySettings: (...args: unknown[]) => sendNotify(...args) }));

import type { NotificationSettings } from "@/entities/notification/model/notification-settings";
import { NotifySettingsPanel } from "@/features/notify-settings/ui/notify-settings-panel";
import { SAVED_TEXT } from "@/shared/ui/save-bar";
import { notifySettings } from "./notify-settings-fixture";

// 알림 수신 방법 카드 — UX 명세 docs/ux/pages/notify-settings.md 상태표의 상태마다(기본 · 펼침 · 바꾼 뒤 · 받지 않기 안내 · 이메일로 가는 알림 안내 · 저장됨 · 저장 실패).
// 끌 수 있는지·템플릿 유무는 DB 값(시험용 고정값)만 본다(notification-preferences INV-NP4).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onLogin = vi.fn();

beforeEach(() => {
  sendNotify.mockReset();
  onLogin.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(settings: NotificationSettings = notifySettings(), audience: "fan" | "creator" = "fan") {
  act(() => root.render(<NotifySettingsPanel settings={settings} audience={audience} onLoginExpired={onLogin} />));
}

const groupEl = (c: string) => host.querySelector(`[data-notify-group="${c}"]`) as HTMLElement;
const toggleOf = (c: string) => groupEl(c).querySelector("button[aria-expanded]") as HTMLButtonElement;
const selectOf = (c: string) => groupEl(c).querySelector("select") as HTMLSelectElement;
const summaryOf = (c: string) => groupEl(c).querySelector("[data-notify-summary]")!.textContent;
const listOf = (c: string) => groupEl(c).querySelector("ul") as HTMLUListElement;
const item = (key: string) => host.querySelector(`[data-notify-item="${key}"]`) as HTMLButtonElement;
const labelOf = (key: string) => document.getElementById(item(key).getAttribute("aria-labelledby")!)!.textContent ?? "";
// 접근 가능한 설명 — aria-describedby 가 가리키는 글을 순서대로 이은 것
const descOf = (key: string) =>
  (item(key).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)!.textContent)
    .join(" ");
const noticeOf = (c: string, kind: "none" | "no-template") => groupEl(c).querySelector(`[data-notify-notice="${kind}"]`);
const saveBar = () => host.querySelector("[data-save-bar]");
const status = () => host.querySelector('[role="status"]') as HTMLElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);

function choose(c: string, value: string) {
  const el = selectOf(c);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function pressSave() {
  await act(async () => {
    button("저장")!.click();
    await Promise.resolve();
  });
}

describe("기본 (`default`)", () => {
  it("INV-NP4: 묶음 세 줄 — 이름 · 「N개 중 M개 받음」 · 받는 방법 고르기 칸, 모두 접혀 있다", () => {
    render();
    expect(host.querySelector("h2")?.textContent).toBe("알림 수신 방법");
    expect([...host.querySelectorAll("[data-notify-group] b")].map((b) => b.textContent)).toEqual(["선물·배송 알림", "확인 요청 알림", "문제 발생 알림"]);
    expect(["progress", "request", "trouble"].map(summaryOf)).toEqual(["4개 중 4개 받음", "4개 중 4개 받음", "6개 중 6개 받음"]);
    expect([...selectOf("progress").options].map((o) => o.textContent)).toEqual(["카카오톡 알림", "이메일 알림", "알림 받지 않기"]);
    expect(selectOf("progress").getAttribute("aria-label")).toBe("선물·배송 알림 받는 방법");
    for (const c of ["progress", "request", "trouble"]) {
      expect(toggleOf(c).getAttribute("aria-expanded")).toBe("false");
      expect(listOf(c).hidden).toBe(true);
    }
    expect(saveBar()).toBeNull();
  });

  it("저장된 값으로 시작한다 — 받는 방법과 꺼 둔 알림이 요약에 보인다", () => {
    render(notifySettings({ channels: { progress: "email" }, off: ["shipped", "gift_reply"] }));
    expect(selectOf("progress").value).toBe("email");
    expect(summaryOf("progress")).toBe("4개 중 2개 받음");
  });

  it("「바로 받기」·「한 번에 받기」 스위치는 없다(notification-batching INV-NB5)", () => {
    render(notifySettings(), "creator");
    expect(host.textContent).not.toContain("바로 받기");
    expect(host.textContent).not.toContain("한 번에 받기");
  });

  it("역할마다 그 역할이 받는 알림 줄만 — 팬 14개, 크리에이터 6개(DB 의 받는 쪽 값으로)", () => {
    render();
    expect(host.querySelectorAll('[role="switch"]')).toHaveLength(14);
    act(() => root.unmount());
    root = createRoot(host);
    render(notifySettings(), "creator");
    expect(host.querySelectorAll('[role="switch"]')).toHaveLength(6);
    expect(groupEl("progress").querySelectorAll('[role="switch"]')).toHaveLength(1);
  });
});

describe("펼침 (`open`)", () => {
  it("묶음 줄을 누르면 그 묶음의 알림 줄(이름 · 설명 · 스위치)이 펼쳐지고, 다시 누르면 접힌다", () => {
    render();
    act(() => toggleOf("progress").click());
    expect(toggleOf("progress").getAttribute("aria-expanded")).toBe("true");
    expect(listOf("progress").hidden).toBe(false);
    expect(listOf("request").hidden).toBe(true);
    // 이름은 알림 이름만, 설명은 접근 가능한 설명으로
    expect(labelOf("gift_reply")).toBe("크리에이터 답장");
    expect(descOf("gift_reply")).toBe("크리에이터가 내 선물에 답장을 남기면 알려 드립니다");
    act(() => toggleOf("progress").click());
    expect(listOf("progress").hidden).toBe(true);
  });

  it("INV-NP4: 끌 수 없는 알림(DB offable=false)은 켜진 채 누를 수 없고 「끌 수 없음」 — 눌러도 그대로, 저장 줄도 안 생긴다", () => {
    render();
    act(() => toggleOf("request").click());
    const locked = item("difference_due");
    expect(locked.getAttribute("aria-checked")).toBe("true");
    expect(locked.getAttribute("aria-disabled")).toBe("true");
    expect(locked.textContent).toContain("끌 수 없음");
    // 화면 낭독기도 「끌 수 없음」을 듣는다 — 이름표가 스위치의 접근 가능한 설명에 이어져 있다
    expect(descOf("difference_due")).toContain("끌 수 없음");
    expect(labelOf("difference_due")).toBe("추가 결제 요청");
    act(() => locked.click());
    expect(locked.getAttribute("aria-checked")).toBe("true");
    expect(saveBar()).toBeNull();
  });

  it("INV-NP4 (실패경로): 끌 수 있는 알림에는 「끌 수 없음」이 없고 눌러서 끌 수 있다 — 끌 수 없는 표시는 DB 값을 따른다", () => {
    // DB 가 결제 취소를 끌 수 없다고 주면 화면도 그렇게 그린다(화면이 따로 목록을 들지 않는다)
    const s = notifySettings();
    s.items = s.items.map((i) => (i.key === "payment_canceled" ? { ...i, offable: false } : i));
    render(s);
    expect(item("payment_canceled").getAttribute("aria-disabled")).toBe("true");
    expect(item("gift_undelivered").getAttribute("aria-disabled")).toBeNull();
    expect(item("gift_undelivered").textContent).not.toContain("끌 수 없음");
    expect(descOf("gift_undelivered")).not.toContain("끌 수 없음");
    act(() => item("gift_undelivered").click());
    expect(item("gift_undelivered").getAttribute("aria-checked")).toBe("false");
  });
});

describe("바꾼 뒤 (`dirty`)", () => {
  it("스위치를 끄면 요약이 바뀌고 「되돌리기」·「저장」이 보인다, 되돌리기로 저장한 값", () => {
    render();
    act(() => item("shipped").click());
    expect(summaryOf("progress")).toBe("4개 중 3개 받음");
    expect(saveBar()).not.toBeNull();
    expect(button("되돌리기")).toBeDefined();
    act(() => button("되돌리기")!.click());
    expect(item("shipped").getAttribute("aria-checked")).toBe("true");
    expect(saveBar()).toBeNull();
  });

  it("받는 방법을 바꿔도 저장 줄이 보이고, 원래대로 고르면 사라진다", () => {
    render();
    choose("progress", "email");
    expect(saveBar()).not.toBeNull();
    choose("progress", "kakao");
    expect(saveBar()).toBeNull();
  });

  it("「알림 받지 않기」인 묶음의 끌 수 있는 알림은 꺼진 채 누를 수 없고, 요약은 「받지 않음」", () => {
    render();
    choose("progress", "none");
    expect(summaryOf("progress")).toBe("받지 않음");
    expect(item("shipped").getAttribute("aria-checked")).toBe("false");
    expect(item("shipped").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("받지 않기 안내 (`none-notice`)", () => {
  it("INV-NP4: 끌 수 없는 알림이 있는 묶음을 「알림 받지 않기」로 두면 고르기 칸 바로 아래 한 줄 — 끌 수 없는 알림은 받음으로 센다", () => {
    render();
    expect(host.querySelector("[data-notify-notice]")).toBeNull();
    choose("request", "none");
    const notice = noticeOf("request", "none")!;
    expect(notice.textContent).toBe("확인 요청 알림 중 끌 수 없는 알림은 그대로 발송됩니다.");
    expect(notice.previousElementSibling).toBe(selectOf("request").parentElement);
    expect(selectOf("request").getAttribute("aria-describedby")).toBe(notice.id);
    expect(summaryOf("request")).toBe("4개 중 4개 받음");
    choose("trouble", "none");
    expect(noticeOf("trouble", "none")?.textContent).toBe("문제 발생 알림 중 끌 수 없는 알림은 그대로 발송됩니다.");
    expect(summaryOf("trouble")).toBe("6개 중 1개 받음");
  });

  it("(실패경로) 끌 수 없는 알림이 없는 묶음은 「알림 받지 않기」여도 안내가 없다", () => {
    render();
    choose("progress", "none");
    expect(host.querySelector("[data-notify-notice]")).toBeNull();
  });
});

describe("이메일로 가는 알림 안내 (`no-template-notice`)", () => {
  it("INV-NP4: 카카오톡 알림인 묶음에 카카오 템플릿이 없는 알림이 하나라도 있으면 고르기 칸 아래 묶음당 한 줄 — 알림 줄마다 되풀이하지 않는다", () => {
    render(notifySettings({ templates: ["shipped", "payment_done", "difference_due", "return_address", "revgift_offer"] }));
    const notice = noticeOf("progress", "no-template")!;
    expect(notice.textContent).toBe("일부 알림은 카카오톡 준비 중이라 이메일로 발송됩니다.");
    expect(groupEl("progress").querySelectorAll("[data-notify-notice]")).toHaveLength(1);
    expect(notice.previousElementSibling).toBe(selectOf("progress").parentElement);
    expect(selectOf("progress").getAttribute("aria-describedby")).toBe(notice.id);
    expect(descOf("gift_reply")).not.toContain("카카오톡 준비 중");
    // 템플릿이 다 있는 묶음에는 없다
    expect(noticeOf("request", "no-template")).toBeNull();
    // 묶음 전부가 템플릿이 없으면 「일부」를 빼고 묶음 전체가 메일로 간다고 적는다
    expect(noticeOf("trouble", "no-template")?.textContent).toBe("카카오톡 준비 중이라 이메일로 발송됩니다.");
  });

  it("(실패경로) 이메일 알림이나 받지 않기를 고른 묶음에는 안내가 없다", () => {
    render(notifySettings({ templates: ["shipped"] }));
    choose("progress", "email");
    expect(noticeOf("progress", "no-template")).toBeNull();
    choose("progress", "none");
    expect(noticeOf("progress", "no-template")).toBeNull();
  });
});

describe("저장됨 · 저장 실패 (`saved` · `error`)", () => {
  it("INV-NP1: 저장은 받는 방법 셋과 끌 수 있는 알림 스위치만 보낸다 — 끌 수 없는 알림 키는 보내지 않는다", async () => {
    sendNotify.mockResolvedValue({ kind: "ok", settings: notifySettings({ channels: { progress: "email" }, off: ["shipped"] }) });
    render();
    choose("progress", "email");
    act(() => item("shipped").click());
    await pressSave();
    const body = sendNotify.mock.calls[0]![0] as { channels: Record<string, string>; items: Record<string, boolean> };
    expect(body.channels).toEqual({ progress: "email", request: "kakao", trouble: "kakao" });
    expect(body.items.shipped).toBe(false);
    for (const locked of ["payment_done", "difference_due", "return_address", "revgift_offer", "box_missing"]) expect(body.items).not.toHaveProperty(locked);
    expect(body.items).not.toHaveProperty("hold"); // 크리에이터 줄은 팬이 보내지 않는다
  });

  it("저장에 성공하면 저장 줄이 닫히고 「저장되었습니다.」, 서버가 돌려준 값이 새 기준", async () => {
    sendNotify.mockResolvedValue({ kind: "ok", settings: notifySettings({ off: ["shipped"] }) });
    render();
    act(() => item("shipped").click());
    await pressSave();
    expect(saveBar()).toBeNull();
    expect(status().textContent).toBe(SAVED_TEXT);
    act(() => item("gift_reply").click());
    act(() => button("되돌리기")!.click());
    expect(item("shipped").getAttribute("aria-checked")).toBe("false");
  });

  it("저장에 실패하면 「저장하지 못했습니다. 다시 시도해 주세요.」, 바꾼 값은 그대로", async () => {
    sendNotify.mockResolvedValue({ kind: "failed" });
    render();
    act(() => item("shipped").click());
    await pressSave();
    expect(saveBar()!.querySelector('[role="alert"]')?.textContent).toBe("저장하지 못했습니다. 다시 시도해 주세요.");
    expect(item("shipped").getAttribute("aria-checked")).toBe("false");
    expect(status().textContent).toBe("");
  });

  it("로그인이 끊겼으면 로그인 화면으로 보낸다", async () => {
    sendNotify.mockResolvedValue({ kind: "login" });
    render();
    act(() => item("shipped").click());
    await pressSave();
    expect(onLogin).toHaveBeenCalledTimes(1);
  });
});
