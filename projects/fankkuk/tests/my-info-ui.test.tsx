import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
const postAccount = vi.fn();
vi.mock("@/features/account-edit/api/save-account-client", () => ({ postAccount: (...args: unknown[]) => postAccount(...args) }));
const sendNotify = vi.fn();
vi.mock("@/features/notify-settings/api/send-notify-settings", () => ({ sendNotifySettings: (...args: unknown[]) => sendNotify(...args) }));

import type { MyAccount } from "@/entities/fan/model/my-account";
import { FAN_PROFILE_EDIT } from "@/entities/session/model/home-path";
import { SAVED_TEXT } from "@/shared/ui/save-bar";
import { MyInfoPanel } from "@/widgets/my-info/ui/my-info-page";
import { notifySettings } from "./notify-settings-fixture";

// 계정 설정(팬) /me — 2026-12-06 재배치(사용자 지시 20항, UX 명세 docs/ux/pages/me.md): 구역 셋 「로그인·보안」 → 「개인정보」 → 「알림」,
// 저장 줄은 바꾼 것이 있을 때만(design-prompt 2-21의 4)·9-5의 4)), 회원 탈퇴는 맨 아래 글자 버튼. 받을 주소 묶음은 없다(address-protection INV-P17).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const account: MyAccount = {
  loginId: "byeolbit_fan",
  nickname: "별빛",
  email: "fan@example.com",
  pendingEmail: null,
  phoneMasked: "010-****-5678",
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  postAccount.mockReset();
  sendNotify.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(props: Partial<Parameters<typeof MyInfoPanel>[0]> = {}) {
  act(() => {
    root.render(<MyInfoPanel account={account} notify={notifySettings()} {...props} />);
  });
}

const sectionTitles = () => [...host.querySelectorAll("section")].map((sec) => sec.querySelector("h2")?.textContent?.trim());
const group = (name: string) => host.querySelector(`[data-me-group="${name}"]`) as HTMLElement;
const saveForm = () => host.querySelector("form[data-me-save]") as HTMLFormElement;
const emailLocal = () => host.querySelector('[data-me-group="personal"] input[inputmode="email"]') as HTMLInputElement;
const emailSelect = () => host.querySelector('[data-me-group="personal"] select') as HTMLSelectElement;
const emailCustom = () => host.querySelector('[data-me-group="personal"] input[inputmode="url"]') as HTMLInputElement | null;
const savedEmail = () => new FormData(saveForm()).get("email");
const saveBar = () => host.querySelector("[data-save-bar]");
const savedLine = () => saveForm().querySelector('[role="status"]') as HTMLElement;
const switches = () => [...host.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
// React 가 그린 칸에 사람이 친 것처럼 값을 넣는다(값 설정자 + input/change 이벤트)
function typeInto(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
const buttonByText = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
async function submit() {
  await act(async () => {
    saveForm().requestSubmit();
    await Promise.resolve();
  });
}

describe("계정 설정(팬) — 구역 셋과 맨 아래 회원 탈퇴(2026-12-06 재배치)", () => {
  it("구역은 로그인·보안 → 개인정보 → 알림 수신 방법 순이다", () => {
    render();
    expect(sectionTitles()).toEqual(["로그인·보안", "개인정보", "알림 수신 방법"]);
  });

  it("저장 폼은 개인정보 구역만 감싼다 — 알림은 폼 밖 바로 다음에 자기 저장 줄과 함께(저장 경로가 다르다, notification-preferences INV-NP1)", () => {
    render();
    const form = saveForm();
    expect(form.contains(group("personal"))).toBe(true);
    expect(form.contains(group("notify"))).toBe(false);
    expect(form.contains(group("security"))).toBe(false);
    expect(form.nextElementSibling).toBe(group("notify"));
    expect(form.previousElementSibling).toBe(group("security"));
  });

  it("로그인·보안 줄은 이름 · 지금 값 · 「변경」이고, 버튼 낭독 이름에 무엇을 바꾸는지 담는다", () => {
    render();
    const sec = group("security");
    expect(sec.textContent).toContain("비밀번호");
    expect(sec.textContent).toContain("010-****-5678");
    const pw = sec.querySelector('button[aria-label="비밀번호 변경"]')!;
    const tel = sec.querySelector('button[aria-label="휴대폰 번호 변경"]')!;
    expect(pw.textContent?.trim()).toBe("변경");
    expect(tel.textContent?.trim()).toBe("변경");
  });

  it("번호가 없으면 휴대폰 번호 값은 「등록된 번호 없음」이다", () => {
    render({ account: { ...account, phoneMasked: null } });
    expect(group("security").textContent).toContain("등록된 번호 없음");
  });

  it("「변경」을 누르면 그 줄 아래 칸이 열리고, 다른 줄을 열면 앞 칸은 닫힌다(한 번에 하나)", () => {
    render();
    const pw = host.querySelector<HTMLButtonElement>('button[aria-label="비밀번호 변경"]')!;
    const tel = host.querySelector<HTMLButtonElement>('button[aria-label="휴대폰 번호 변경"]')!;
    expect(pw.getAttribute("aria-controls")).toBeNull();
    act(() => pw.click());
    expect(pw.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(pw.getAttribute("aria-controls")!)).not.toBeNull();
    act(() => tel.click());
    expect(pw.getAttribute("aria-expanded")).toBe("false");
    expect(tel.getAttribute("aria-expanded")).toBe("true");
  });

  it("회원 탈퇴는 알림 구역 뒤 맨 아래 글자 버튼이고, 구역 안에는 없다 — 옛 「탈퇴 안내」 버튼은 없다", () => {
    render();
    const leave = group("leave");
    expect(group("notify").nextElementSibling).toBe(leave);
    expect(leave.nextElementSibling).toBeNull();
    const btn = leave.querySelector("button")!;
    expect(btn.textContent?.trim()).toBe("회원 탈퇴");
    expect(btn.classList.contains("btn--text")).toBe(true);
    expect(buttonByText("탈퇴 안내")).toBeUndefined();
    for (const sec of host.querySelectorAll("section")) expect(sec.textContent).not.toContain("회원 탈퇴");
  });

  it("INV-A17: 회원 탈퇴를 누르면 그 아래 본인 탈퇴 칸(현재 비밀번호·「탈퇴」)이 열리고, 다시 누르면 닫힌다 — 옛 「탈퇴 문의」 링크는 없다", () => {
    render();
    const leave = buttonByText("회원 탈퇴")!;
    expect(leave.getAttribute("aria-expanded")).toBe("false");
    expect(group("leave").querySelector("form")).toBeNull();
    act(() => leave.click());
    expect(leave.getAttribute("aria-expanded")).toBe("true");
    const panel = group("leave").querySelector("form")!;
    expect(panel.querySelector('input[type="password"]')).not.toBeNull();
    expect(panel.querySelector('button[type="submit"]')?.textContent?.trim()).toBe("탈퇴");
    expect(host.textContent).not.toContain("탈퇴 문의");
    act(() => leave.click());
    expect(group("leave").querySelector("form")).toBeNull();
  });
});

describe("계정 설정(팬) — 저장 줄은 바꾼 것이 있을 때만(design-prompt 2-21의 4)·9-5의 4))", () => {
  it("처음에는 저장 줄이 없다 — 결과 한 줄 자리(role=status)만 비어 있다", () => {
    render();
    expect(saveBar()).toBeNull();
    expect(buttonByText("저장")).toBeUndefined();
    expect(buttonByText("되돌리기")).toBeUndefined();
    expect(savedLine().textContent).toBe("");
  });

  it("이메일 칸을 바꾸면 저장 줄이 보이고, 같은 주소로 다시 치면 사라진다", () => {
    render();
    typeInto(emailLocal(), "fan2");
    expect(saveBar()).not.toBeNull();
    typeInto(emailLocal(), "fan");
    expect(saveBar()).toBeNull();
  });

  it("바꾼 것이 없으면 폼을 제출해도(엔터) 보내지 않는다", async () => {
    render();
    await submit();
    expect(postAccount).not.toHaveBeenCalled();
  });

  it("저장에 성공하면 저장 줄이 닫히고 그 자리에 「저장되었습니다.」가 다음 변경 전까지 남는다", async () => {
    postAccount.mockResolvedValue({ kind: "ok", pendingEmail: null });
    render();
    typeInto(emailLocal(), "fan2");
    expect(buttonByText("저장")?.getAttribute("type")).toBe("submit");
    await submit();
    expect(saveBar()).toBeNull();
    expect(savedLine().textContent).toBe(SAVED_TEXT);
    typeInto(emailLocal(), "fan3");
    expect(saveBar()).not.toBeNull();
    expect(savedLine().textContent).toBe("");
  });

  it("저장한 뒤 되돌리기는 화면을 처음 연 값이 아니라 마지막으로 저장한 값으로 돌린다", async () => {
    postAccount.mockResolvedValue({ kind: "ok", pendingEmail: null });
    render();
    typeInto(emailLocal(), "fan2"); // 저장
    await submit();
    typeInto(emailLocal(), "fan3"); // 저장 안 함
    act(() => buttonByText("되돌리기")!.click());
    expect(emailLocal().value).toBe("fan2");
    expect(saveBar()).toBeNull();
  });

  it("저장에 실패하면 변경이 남아 있으므로 저장 줄과 오류 문구가 함께 보인다", async () => {
    postAccount.mockResolvedValue({ kind: "failed", message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
    render();
    typeInto(emailLocal(), "fan2");
    await submit();
    expect(saveBar()).not.toBeNull();
    expect(saveBar()!.querySelector('[role="alert"]')?.textContent).toBe("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    expect(savedLine().textContent).toBe("");
  });

  // 결과(성공 한 줄 · 실패 문구)는 「다음 변경 전까지」만 — 바꿨다가 원래 값으로 돌아와도 다시 뜨지 않는다(2026-12-06 code·ux 리뷰)
  it("저장한 뒤 바꿨다가 「되돌리기」로 저장한 값으로 돌아와도 「저장되었습니다.」는 다시 뜨지 않는다", async () => {
    postAccount.mockResolvedValue({ kind: "ok", pendingEmail: null });
    render();
    typeInto(emailLocal(), "fan2");
    await submit();
    expect(savedLine().textContent).toBe(SAVED_TEXT);
    typeInto(emailLocal(), "fan3");
    act(() => buttonByText("되돌리기")!.click());
    expect(saveBar()).toBeNull();
    expect(savedLine().textContent).toBe("");
  });

  it("저장한 뒤 이메일 칸에 쳤다 지워 저장한 값이 돼도 초점은 그 칸에 남고 결과 한 줄은 다시 뜨지 않는다", async () => {
    postAccount.mockResolvedValue({ kind: "ok", pendingEmail: null });
    render();
    typeInto(emailLocal(), "fan2");
    await submit();
    expect(savedLine().textContent).toBe(SAVED_TEXT);
    act(() => emailLocal().focus());
    typeInto(emailLocal(), "fan23");
    expect(saveBar()).not.toBeNull();
    typeInto(emailLocal(), "fan2");
    expect(saveBar()).toBeNull();
    expect(savedLine().textContent).toBe("");
    expect(document.activeElement).toBe(emailLocal());
  });

  it("저장에 실패한 뒤 손으로 원래 값으로 돌리면 오류와 저장 줄이 함께 사라진다(누를 수 없는 「저장」이 남지 않게)", async () => {
    postAccount.mockResolvedValue({ kind: "failed", message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
    render();
    typeInto(emailLocal(), "fan2");
    await submit();
    expect(saveBar()).not.toBeNull();
    typeInto(emailLocal(), "fan");
    expect(saveBar()).toBeNull();
    expect(saveForm().querySelector('[role="alert"]')).toBeNull();
  });

  it("실패 문구는 다음 변경 전까지 — 값을 또 바꾸면 문구는 지워지고 바꾼 것이 남아 저장 줄은 그대로다", async () => {
    postAccount.mockResolvedValue({ kind: "failed", message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
    render();
    typeInto(emailLocal(), "fan2");
    await submit();
    typeInto(emailLocal(), "fan3");
    expect(saveBar()).not.toBeNull();
    expect(saveForm().querySelector('[role="alert"]')).toBeNull();
  });

  it("저장하지 않고 「되돌리기」를 누르면 사라진 버튼 대신 결과 줄 자리로 초점이 간다(화면 맨 앞으로 떨어지지 않게)", () => {
    render();
    typeInto(emailLocal(), "fan2");
    const revert = buttonByText("되돌리기")!;
    act(() => revert.focus());
    act(() => revert.click());
    expect(saveBar()).toBeNull();
    expect(document.activeElement).toBe(savedLine());
  });
});

// 저장 줄이 화면 아래에 붙어 있을 때 초점 간 칸을 덮으면 그 칸을 줄 위로 올린다(2026-12-06 실측 — 1440 에서 「이메일 알림」을 누르면 나타난 줄이 그 줄을 덮었다).
// 2026-12-11 부터 스위치는 알림 수신 방법 카드(자기 저장 줄)의 알림 줄이다 — 같은 공용 저장 줄이라 같은 시험을 건다.
// jsdom 은 배치를 하지 않으므로 칸과 줄의 화면 위치를 정해 준다.
describe("계정 설정(팬) — 저장 줄이 누른 칸을 가리지 않는다", () => {
  const box = (top: number, height: number, left = 480, width = 720) =>
    ({ top, bottom: top + height, left, right: left + width, x: left, y: top, width, height, toJSON: () => ({}) }) as DOMRect;
  let rects: Map<string, DOMRect>;
  let scrollBy: ReturnType<typeof vi.fn>;
  const original = window.scrollBy;
  beforeEach(() => {
    rects = new Map([["bar", box(820, 72)]]);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute("data-save-bar")) return rects.get("bar")!;
      const i = switches().indexOf(this as HTMLButtonElement);
      return rects.get(`sw${i}`) ?? box(0, 0, 0, 0);
    });
    scrollBy = vi.fn();
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.scrollBy = original;
  });
  const press = (i: number) =>
    act(() => {
      switches()[i]!.focus();
      switches()[i]!.click();
    });

  it("누른 스위치가 줄과 겹치면 칸 아래가 줄 위 16 에 오도록 그만큼 화면을 올린다", () => {
    rects.set("sw1", box(812, 93, 512, 656));
    render();
    press(1);
    expect(saveBar()).not.toBeNull();
    expect(scrollBy).toHaveBeenCalledWith(0, 812 + 93 - 820 + 16);
  });

  it("누른 스위치가 줄 위에 있으면(겹치지 않으면) 화면을 움직이지 않는다", () => {
    rects.set("sw1", box(700, 93, 512, 656));
    render();
    press(1);
    expect(saveBar()).not.toBeNull();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("줄과 높이가 겹쳐도 옆 칸(왼쪽 메뉴 등)이면 움직이지 않는다", () => {
    rects.set("sw1", box(812, 93, 0, 240));
    render();
    press(1);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("줄이 화면 아래에 붙어 있으면 data-stuck 을 달고(그림자는 이때만 — 16-2의 5)), 스크롤해 제자리로 올라오면 뗀다", async () => {
    rects.set("bar", box(window.innerHeight - 72, 72));
    render();
    act(() => switches()[1]!.click());
    expect(saveBar()!.hasAttribute("data-stuck")).toBe(true);
    rects.set("bar", box(400, 72));
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(saveBar()!.hasAttribute("data-stuck")).toBe(false);
  });

  it("줄이 보이는 동안 탭으로 옮겨 간 칸이 줄에 가려져도 올린다", async () => {
    rects.set("sw1", box(600, 93, 512, 656));
    rects.set("sw2", box(830, 93, 512, 656));
    render();
    press(1);
    expect(scrollBy).not.toHaveBeenCalled();
    await act(async () => {
      switches()[2]!.focus();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(scrollBy).toHaveBeenCalledWith(0, 830 + 93 - 820 + 16);
  });
});

describe("계정 설정(팬) — 뺀 문장과 남은 칸", () => {
  it("「아이디는 바꿀 수 없어요 …」 문장과 그 안 프로필 수정 링크는 없고, 머리의 프로필 수정 버튼은 그대로다", () => {
    render();
    expect(host.textContent).not.toContain("아이디는 바꿀 수 없어요");
    const editLinks = host.querySelectorAll(`a[href="${FAN_PROFILE_EDIT}"]`);
    expect(editLinks).toHaveLength(1);
    expect(editLinks[0].closest("header")).not.toBeNull();
    expect(host.querySelector(".ph-desc")?.textContent).toBe("보안·알림을 관리합니다. 닉네임은 ‘프로필 수정’에서 변경해 주세요.");
  });

  it("아이디는 개인정보 구역에 이름·값으로 보인다", () => {
    render();
    const dl = group("personal").querySelector("dl")!;
    expect(dl.querySelector("dt")?.textContent).toBe("아이디");
    expect(dl.querySelector("dd")?.textContent).toBe("byeolbit_fan");
  });

  it("이메일 칸은 저장 폼 안에 있어 저장하기가 함께 보낸다", () => {
    render();
    const input = host.querySelector('input[name="email"]') as HTMLInputElement;
    expect(saveForm().contains(input)).toBe(true);
    expect(savedEmail()).toBe("fan@example.com");
  });

  it("my-account INV-A7(2026-12-03): 이메일 칸 보조 글은 확인 메일 안내가 아니라 바로 쓰인다는 안내 — 예전 확인 대기 값이 있어도 같다", () => {
    render({ account: { ...account, pendingEmail: "new@example.com" } });
    const input = emailLocal();
    const help = document.getElementById(input.getAttribute("aria-describedby")!)!;
    expect(help.textContent).toBe("이메일 알림은 이 주소로 보내 드립니다. 바꾸면 이전 주소로 변경 안내를 보내 드립니다.");
  });
});

describe("계정 설정(팬) — 이메일 칸은 가입과 같은 「앞부분 @ 도메인 고르기」(design-rules 41절)", () => {
  it("목록에 있는 도메인이면 고르기에서 그 도메인이 골라지고 「직접 입력」 칸은 없다", () => {
    render({ account: { ...account, email: "fan@gmail.com" } });
    expect(emailLocal().value).toBe("fan");
    expect(emailSelect().value).toBe("gmail.com");
    expect(emailCustom()).toBeNull();
    expect(savedEmail()).toBe("fan@gmail.com");
  });

  it("목록 밖 도메인이면 「직접 입력」이 골라지고 아래 칸에 도메인이 들어간다", () => {
    render(); // fan@example.com
    expect(emailLocal().value).toBe("fan");
    expect(emailSelect().value).toBe("custom");
    expect(emailCustom()?.value).toBe("example.com");
    expect(savedEmail()).toBe("fan@example.com");
  });

  it("고르기·칸의 낭독 이름은 가입과 같다", () => {
    render();
    expect(emailSelect().getAttribute("aria-label")).toBe("이메일 도메인 선택(@ 뒤)");
    expect(emailCustom()?.getAttribute("aria-label")).toBe("이메일 주소 직접 입력(@ 뒤)");
    const label = host.querySelector(`label[for="${emailLocal().id}"]`);
    expect(label?.textContent).toBe("이메일");
  });

  it("칸을 바꾸면 저장 폼이 보내는 값은 합친 전체 주소 한 줄이다(목록 도메인 고르기)", () => {
    render();
    typeInto(emailLocal(), "new.fan");
    typeInto(emailSelect(), "naver.com");
    expect(emailCustom()).toBeNull();
    expect(savedEmail()).toBe("new.fan@naver.com");
  });

  it("「직접 입력」을 고르면 주소 칸이 생기고 합친 값이 저장 값이 된다", () => {
    render({ account: { ...account, email: "fan@gmail.com" } });
    typeInto(emailSelect(), "custom");
    const custom = emailCustom()!;
    expect(custom).not.toBeNull();
    typeInto(custom, "company.co.kr");
    expect(savedEmail()).toBe("fan@company.co.kr");
  });

  it("앞부분 칸에 전체 주소를 붙여 넣으면 @ 뒤가 도메인으로 옮겨진다", () => {
    render();
    typeInto(emailLocal(), "pasted@daum.net");
    expect(emailLocal().value).toBe("pasted");
    expect(emailSelect().value).toBe("daum.net");
    expect(savedEmail()).toBe("pasted@daum.net");
  });

  it("저장하기는 합친 전체 주소를 서버로 보낸다", async () => {
    postAccount.mockReset();
    postAccount.mockResolvedValue({ kind: "ok", pendingEmail: "new.fan@kakao.com" });
    render();
    typeInto(emailLocal(), "new.fan");
    typeInto(emailSelect(), "kakao.com");
    await act(async () => {
      saveForm().requestSubmit();
      await Promise.resolve();
    });
    expect(postAccount).toHaveBeenCalledWith(expect.objectContaining({ email: "new.fan@kakao.com" }));
  });
});

describe("계정 설정(팬) — 받을 주소 칸 없음 (address-protection INV-P17)", () => {
  it("INV-P17 S17: 팬 설정에는 받을 주소 묶음·등록·삭제 버튼이 없다 — 주소는 선물마다 그때 입력한다", () => {
    render();
    expect(host.querySelector('[data-me-group="address"]')).toBeNull();
    expect(host.querySelector("[data-address-on-file]")).toBeNull();
    expect(host.textContent).not.toContain("받을 주소");
  });
});

describe("계정 설정(팬) — 알림 수신 방법(UX 명세 notify-settings, 시안 C3)", () => {
  it("옛 스위치 셋(카카오톡 알림 · 이메일 알림 · 선물 소식 바로 받기)과 필수 알림 안내는 없다", () => {
    render();
    expect(host.textContent).not.toContain("선물 소식 바로 받기");
    expect(host.textContent).not.toContain("필수 알림:");
    expect(host.textContent).not.toContain("이메일 알림을 켠 경우에만");
  });

  it("알림 구역 안에는 묶음 세 줄과 항상 보내는 안내 한 줄, 팬이 받는 알림 줄 14개", () => {
    render();
    const notify = group("notify");
    expect([...notify.querySelectorAll("[data-notify-group]")].map((g) => g.getAttribute("data-notify-group"))).toEqual(["progress", "request", "trouble"]);
    expect(notify.querySelectorAll('[role="switch"]')).toHaveLength(14);
    expect(notify.textContent).toContain("인증번호, 계정·보안 안내, 1:1 문의 답변은 수신 설정과 관계없이 발송됩니다.");
  });

  it("알림 저장은 계정 저장(/api/me)과 따로 — 스위치를 바꿔 저장해도 postAccount 를 부르지 않는다", async () => {
    sendNotify.mockResolvedValue({ kind: "ok", settings: notifySettings({ off: ["shipped"] }) });
    render();
    act(() => switches()[1]!.click());
    await act(async () => {
      buttonByText("저장")!.click();
      await Promise.resolve();
    });
    expect(sendNotify).toHaveBeenCalledTimes(1);
    expect(postAccount).not.toHaveBeenCalled();
  });

  it("저장 결과 한 줄 자리(role=status)는 저장 폼 안에 늘 있다", () => {
    render();
    expect(saveForm().querySelector('[role="status"]')).not.toBeNull();
  });
});
