import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: replaceMock }) }));
// 자르기 창(2026-12-06 2058cbfe) — 자르기 라이브러리는 jsdom 에서 사진 크기를 잴 수 없어 「구역이 정해졌다」만 알리는 가짜로, 캔버스로 자르는 함수도 가짜로 둔다(image-field.test.tsx 와 같다)
const cropArea = { x: 0, y: 0, width: 100, height: 100 };
vi.mock("react-easy-crop", async () => {
  const { useEffect } = await import("react");
  return {
    default: function FakeCropper(p: { aspect: number; cropShape: string; onCropComplete: (a: typeof cropArea, b: typeof cropArea) => void }) {
      useEffect(() => p.onCropComplete(cropArea, cropArea), []); // eslint-disable-line react-hooks/exhaustive-deps
      return <div data-fake-cropper={`${p.aspect}:${p.cropShape}`} />;
    },
  };
});
const cropPhoto = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/image/crop-photo", () => ({ cropPhoto: (...a: unknown[]) => cropPhoto(...a) }));
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}
URL.createObjectURL = vi.fn(() => "blob:picked");
URL.revokeObjectURL = vi.fn();

import { CreatorProfileEditPage, type CreatorProfileEditProps } from "./creator-profile-edit-page";

// 크리에이터 프로필 수정 (my-account INV-A9, creator-link INV-E13, design-rules 12절). 저장 경로는 예전 그대로 — 탭마다 무엇을 보내는지 본다.
// 2026-11-13 재분류 → 2026-12-03 세 탭(프로필 · 꾸미기 · 채널, 카드 fankkuk-20261203-1-d1) — 탭마다 자기 구역만 보이는지 본다.
// 2026-12-06 v3(카드 fankkuk-20261205-11-d1): 탭마다 바탕 한 장 · 저장 줄은 바꾼 것이 있을 때만(design-prompt 9-5의 4)). 꾸미기 탭의 칸은 앱 레이어가 넘긴 구역(fandom-section.test.tsx)이 그린다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  fetchMock.mockReset();
  replaceMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const base: CreatorProfileEditProps = {
  name: "하루",
  intro: "느긋한 방송",
  fanName: "달빛지기",
  colors: { personal: "#DCEBFF" },
  photoPath: null,
  bgPath: null,
  symbolUrl: null,
  photoBase: "http://photo.test",
};

async function render(patch: Partial<CreatorProfileEditProps> = {}) {
  act(() => root.render(<CreatorProfileEditPage {...base} {...patch} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}

const button = (text: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text);
const saveButton = () => button("저장")!;
function typeName(value: string) {
  const input = host.querySelector<HTMLInputElement>("#pe-name")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function clickSave(res: Response = new Response(JSON.stringify({ ok: true }), { status: 200 })) {
  fetchMock.mockImplementation(async () => res);
  await act(async () => {
    saveButton().click();
    await new Promise((r) => setTimeout(r, 0));
  });
  return fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(String((init as RequestInit).body))]);
}
/** 탭의 바탕 한 장 */
const pane = () => host.querySelector<HTMLElement>("[data-pe-tab] [data-pane]")!;

describe("프로필 수정 — 세 탭 (2026-12-03 꾸미기 탭 더함 · 11-13 「계정」 탭 없앰, UX 명세 creator-profile)", () => {
  it("탭 줄은 프로필 · 꾸미기 · 채널 셋 — 「계정」 탭이 없다. 주소에 탭을 싣고 지금 탭만 aria-current", async () => {
    await render({ tab: "look" });
    const tabs = [...host.querySelectorAll<HTMLAnchorElement>("nav.tabs a")];
    expect(tabs.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["프로필", "/creator/profile"],
      ["꾸미기", "/creator/profile?tab=look"],
      ["채널", "/creator/profile?tab=channel"],
    ]);
    expect(tabs.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page", null]);
    expect(host.querySelector("a[href*='tab=account']")).toBeNull();
  });

  it("탭이 없으면 프로필 탭 — 프로필 사진 · 닉네임 · 한 줄 소개 · 미리보기, 꾸미기·채널 구역은 없다", async () => {
    await render({ lookSections: <p data-x="look">꾸미기 구역</p>, channelSections: <p data-x="channel">채널 구역</p> });
    for (const id of ["pe-photo", "pe-name", "pe-bio"]) expect(host.querySelector(`#${id}`)).not.toBeNull();
    expect(host.textContent).toContain("프로필 사진 변경");
    expect(host.querySelectorAll("aside [data-creator-head]")).toHaveLength(1);
    expect(host.querySelector("[data-x]")).toBeNull();
  });

  it("꾸미기 탭 — 넘겨받은 꾸미기 구역만 바탕 안에, 닉네임·소개·프로필 사진·채널 구역은 없다", async () => {
    await render({ tab: "look", lookSections: <p data-x="look">꾸미기 구역</p>, channelSections: <p data-x="channel">채널 구역</p> });
    for (const id of ["pe-name", "pe-bio", "pe-photo"]) expect(host.querySelector(`#${id}`)).toBeNull();
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["look"]);
    expect(pane().contains(host.querySelector("[data-x='look']"))).toBe(true);
  });

  it("채널 탭 — 넘겨받은 채널 구역(팬꾹 링크·본인 채널 인증·공지 이미지)만 바탕 안에, 저장 판·미리보기는 없다", async () => {
    await render({ tab: "channel", lookSections: <p data-x="look">꾸미기 구역</p>, lookPreview: <aside data-x="card-preview">카드</aside>, channelSections: <p data-x="channel">채널 구역</p> });
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["channel"]);
    for (const id of ["pe-name", "pe-bio", "pe-photo"]) expect(host.querySelector(`#${id}`)).toBeNull();
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector("aside")).toBeNull();
    expect(pane().contains(host.querySelector("[data-x='channel']"))).toBe(true);
  });

  it("프로필 탭 구역(생일과 기념일)은 프로필 탭에만, 기본 프로필 묶음 뒤 같은 바탕 안에 — 채널 탭에는 없다", async () => {
    const sections = { profileSections: <p data-x="profile">생일과 기념일</p>, channelSections: <p data-x="channel">채널 구역</p> };
    await render(sections);
    const days = host.querySelector("[data-x='profile']")!;
    expect(days).not.toBeNull();
    expect(host.querySelector("#pe-bio")!.compareDocumentPosition(days) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pane().contains(days)).toBe(true);
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["profile"]);
    await render({ tab: "channel", ...sections });
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["channel"]);
  });
});

describe("프로필 수정 — 판 모양 (2026-12-06 v3: 탭마다 바탕 한 장, 묶음은 제목으로)", () => {
  it("프로필 탭은 바탕 한 장 안에 묶음 「기본 프로필」 하나 — 사진·닉네임·한 줄 소개가 늘 펼쳐져 있다, 묶음 부제 문장은 없다", async () => {
    await render();
    expect(host.querySelectorAll("[data-pane]")).toHaveLength(1);
    const groups = [...pane().querySelectorAll<HTMLElement>(":scope > :is(section, form)")];
    expect(groups.map((el) => el.querySelector("h2")?.textContent?.trim())).toEqual(["기본 프로필"]);
    for (const id of ["pe-photo", "pe-name", "pe-bio"]) expect(groups[0].querySelector(`#${id}`)).not.toBeNull();
    expect(host.querySelector("button[aria-expanded]")).toBeNull();
  });

  it("사진은 고르는 즉시 저장 — 「저장」 form 밖. 사진 올리기 안내 목록은 늘 보인다(design-rules 55절)", async () => {
    await render();
    const form = host.querySelector("form")!;
    expect(form.querySelector("#pe-photo")).toBeNull();
    expect(form.querySelector("#pe-name")).not.toBeNull();
    expect(host.querySelectorAll("#pe-photo-hint li").length).toBeGreaterThan(0);
  });

  it("오른쪽 미리보기 아래 안내 문장이 없다 — 미리보기 제목과 프로필 머리뿐", async () => {
    await render();
    const aside = host.querySelector("aside")!;
    expect(aside.querySelector("h2, h3")?.textContent?.trim()).toBe("미리보기");
    expect(aside.querySelectorAll("p:not([data-creator-head] p)")).toHaveLength(0);
  });
});

describe("프로필 사진 — 자르기 창 (2026-12-06)", () => {
  it("프로필 사진을 고르면 둥근 1:1 틀의 「프로필 사진 자르기」 창이 먼저 뜬다 — 바로 보내지 않는다", async () => {
    await render();
    const input = host.querySelector<HTMLInputElement>("#pe-photo")!;
    Object.defineProperty(input, "files", { value: [new File(["x"], "a.jpg", { type: "image/jpeg" })], configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector("dialog h2")?.textContent).toBe("프로필 사진 자르기");
    expect(host.querySelector("[data-fake-cropper]")?.getAttribute("data-fake-cropper")).toBe("1:round");
  });
});

describe("프로필 수정 — 미리보기는 탭마다 하나, 오른쪽 열 (2026-11-13 본체 지적)", () => {
  it("꾸미기 탭 미리보기는 넘겨받은 카드 미리보기 하나 — 프로필 머리 미리보기는 없다, 바탕의 다음 형제", async () => {
    await render({ tab: "look", lookSections: <p data-x="look">꾸미기 구역</p>, lookPreview: <aside data-x="card-preview">카드</aside> });
    expect(host.querySelectorAll("aside")).toHaveLength(1);
    expect(host.querySelector("aside")?.getAttribute("data-x")).toBe("card-preview");
    expect(host.querySelector("[data-creator-head]")).toBeNull();
    expect(pane().parentElement!.nextElementSibling).toBe(host.querySelector("aside"));
  });

  it("프로필 탭 미리보기는 프로필 머리 하나", async () => {
    await render({ lookPreview: <aside data-x="card-preview">카드</aside> });
    expect(host.querySelectorAll("aside")).toHaveLength(1);
    expect(host.querySelectorAll("aside [data-creator-head]")).toHaveLength(1);
  });

  it("사진 없는 크리에이터의 머리 미리보기는 첫 글자가 아니라 기본 얼굴(2026-11-12 결정)", async () => {
    await render();
    const av = host.querySelector("aside [data-avatar]")!;
    expect(av.textContent).toBe("");
    expect(av.querySelector("img")?.getAttribute("src")).toBe("/img/default-face/cat-silhouette.webp");
  });

  it("INV-E13: 미리보기 머리에 테마 색(띠·테두리)과 팬덤 뱃지(테마 색 면)가 보인다", async () => {
    await render();
    expect(host.querySelector<HTMLElement>("[data-creator-head]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(host.querySelector<HTMLElement>("[data-fandom-badge]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
  });

  it("미리보기는 입력하는 대로 바뀐다", async () => {
    await render();
    typeName("새이름");
    expect(host.querySelector("aside [data-creator-head]")?.textContent).toContain("새이름");
  });
});

describe("프로필 수정 — 저장 줄은 바꾼 것이 있을 때만 (design-prompt 9-5의 4), INV-A9 — 서버는 보낸 칸만 바꾼다)", () => {
  it("처음에는 저장 줄이 없다 — 회색 「저장」·「취소」도 없다", async () => {
    await render();
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(button("저장")).toBeUndefined();
    expect([...host.querySelectorAll("a")].some((a) => a.textContent === "취소")).toBe(false);
  });

  it("INV-A9·INV-CN2: 닉네임을 바꾸면 저장 줄 [되돌리기][저장] → 저장은 닉네임·한 줄 소개만 /api/creator/profile 로 → 줄이 닫히고 「저장되었습니다.」가 다음 변경 전까지 남는다", async () => {
    await render();
    typeName("하루하루");
    const bar = host.querySelector("[data-save-bar]")!;
    expect([...bar.querySelectorAll("button, a")].map((el) => el.textContent)).toEqual(["되돌리기", "저장"]);
    expect(host.querySelector("form")!.contains(bar)).toBe(true);
    const calls = await clickSave();
    expect(calls).toEqual([["/api/creator/profile", { nickname: "하루하루", intro: "느긋한 방송" }]]);
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(host.querySelector("#pe-msg")?.textContent).toBe("저장되었습니다.");
    // 누른 「저장」이 사라져도 초점은 결과 한 줄로(body 로 날아가지 않는다)
    expect(document.activeElement).toBe(host.querySelector("#pe-msg"));
    typeName("하루하루하");
    expect(host.querySelector("#pe-msg")?.textContent).toBe("");
    expect(host.querySelector("[data-save-bar]")).not.toBeNull();
  });

  it("(실패경로) 저장이 거부되면 저장 줄과 서버 문구가 그대로 — 결과 한 줄은 없다", async () => {
    await render();
    typeName("하루하루");
    await clickSave(new Response(JSON.stringify({ message: "사용할 수 없는 닉네임입니다." }), { status: 400 }));
    expect(host.querySelector("[data-save-bar]")).not.toBeNull();
    expect(host.querySelector("[data-save-bar] [role='alert']")?.textContent).toBe("사용할 수 없는 닉네임입니다.");
    expect(host.querySelector("#pe-msg")?.textContent).toBe("");
  });

  it("「되돌리기」는 저장된 값으로 돌리고 줄을 닫는다 — 보내지 않는다", async () => {
    await render();
    typeName("하루하루");
    act(() => button("되돌리기")!.click());
    expect(host.querySelector<HTMLInputElement>("#pe-name")?.value).toBe("하루");
    expect(host.querySelector("[data-save-bar]")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("바꾼 값이 없으면 엔터로 제출해도 보내지 않는다", async () => {
    await render();
    await act(async () => host.querySelector("form")!.requestSubmit());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("프로필 수정 — 머리 설명 · 옛 주소", () => {
  it("머리 설명 — 미리보기가 있는 프로필·꾸미기 탭은 두 문장, 미리보기가 없는 채널 탭은 첫 문장만", async () => {
    for (const tab of ["profile", "look"] as const) {
      await render({ tab });
      expect(host.querySelector("header p")?.textContent).toBe("팬에게 공개되는 프로필입니다. 변경할 내용을 미리보기에서 확인해 주세요.");
    }
    await render({ tab: "channel" });
    expect(host.querySelector("header p")?.textContent).toBe("팬에게 공개되는 프로필입니다.");
  });

  it("옛 채널 탭 주소의 #fandom 은 꾸미기 탭의 그 칸으로, #preview-image(없앤 구역)는 꾸미기 탭 맨 위로 바꿔 연다 — 채널 탭에 남은 칸(#verify)은 그대로", async () => {
    for (const [id, to] of [
      ["fandom", "/creator/profile?tab=look#fandom"],
      ["preview-image", "/creator/profile?tab=look"],
    ]) {
      replaceMock.mockReset();
      window.history.replaceState(null, "", `/creator/profile?tab=channel#${id}`);
      act(() => root.unmount());
      root = createRoot(host);
      await render({ tab: "channel" });
      expect(replaceMock.mock.calls).toEqual([[to]]);
    }
    replaceMock.mockReset();
    window.history.replaceState(null, "", "/creator/profile?tab=channel#verify");
    act(() => root.unmount());
    root = createRoot(host);
    await render({ tab: "channel" });
    expect(replaceMock).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });
});
