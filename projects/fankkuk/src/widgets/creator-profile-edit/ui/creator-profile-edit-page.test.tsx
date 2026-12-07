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
// 2026-12-06 v3(카드 fankkuk-20261205-11-d1): 저장 줄은 바꾼 것이 있을 때만(design-prompt 9-5의 4)). 꾸미기 탭의 칸은 앱 레이어가 넘긴 구역(fandom-section.test.tsx)이 그린다.
// 2026-12-06 v4(카드 fankkuk-20261206-12-d1, design-rules 58절): 탭마다 카드 쌓기 · 세 탭 같은 카드 미리보기 · 같은 머리 설명.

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
  card: { faceTone: "", tags: ["노래"], verified: true },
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
/** 탭의 카드 쌓기 */
const pane = () => host.querySelector<HTMLElement>("[data-pe-tab] [data-cards]")!;

describe("프로필 수정 — 세 탭 (2026-12-03 꾸미기 탭 더함 · 11-13 「계정」 탭 없앰, UX 명세 creator-profile)", () => {
  it("화면 이름은 「내 팬꾹 설정」 · 탭 줄은 프로필 · 꾸미기 · 채널 인증 셋(2026-12-06 다시 정함 — 「채널」은 바깥 방송 채널만, 주소는 그대로) — 「계정」 탭이 없다. 주소에 탭을 싣고 지금 탭만 aria-current", async () => {
    await render({ tab: "look" });
    expect(host.querySelector("h1")?.textContent).toBe("내 팬꾹 설정");
    expect(host.querySelector("nav.tabs")?.getAttribute("aria-label")).toBe("내 팬꾹 설정");
    const tabs = [...host.querySelectorAll<HTMLAnchorElement>("nav.tabs a")];
    expect(tabs.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["프로필", "/creator/profile"],
      ["꾸미기", "/creator/profile?tab=look"],
      ["채널 인증", "/creator/profile?tab=channel"],
    ]);
    expect(tabs.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page", null]);
    expect(host.querySelector("a[href*='tab=account']")).toBeNull();
  });

  it("탭이 없으면 프로필 탭 — 프로필 사진 · 닉네임 · 한 줄 소개 · 미리보기, 꾸미기·채널 구역은 없다", async () => {
    await render({ lookSections: <p data-x="look">꾸미기 구역</p>, channelSections: <p data-x="channel">채널 구역</p> });
    for (const id of ["pe-photo", "pe-name", "pe-bio"]) expect(host.querySelector(`#${id}`)).not.toBeNull();
    expect(host.querySelector("label[for='pe-photo']")?.textContent).toBe("사진 변경");
    expect(host.querySelectorAll("aside [data-card-preview]")).toHaveLength(1);
    expect(host.querySelector("[data-x]")).toBeNull();
  });

  it("꾸미기 탭 — 넘겨받은 꾸미기 구역만 카드 쌓기 안에, 닉네임·소개·프로필 사진·채널 구역은 없다", async () => {
    await render({ tab: "look", lookSections: <p data-x="look">꾸미기 구역</p>, channelSections: <p data-x="channel">채널 구역</p> });
    for (const id of ["pe-name", "pe-bio", "pe-photo"]) expect(host.querySelector(`#${id}`)).toBeNull();
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["look"]);
    expect(pane().contains(host.querySelector("[data-x='look']"))).toBe(true);
  });

  it("채널 탭 — 넘겨받은 채널 구역(인증 상태·팬꾹 링크·공지 이미지)만 카드 쌓기 안에, 저장 판은 없고 미리보기는 같은 카드(v4)", async () => {
    await render({ tab: "channel", lookSections: <p data-x="look">꾸미기 구역</p>, lookPreview: <aside data-x="card-preview">카드</aside>, channelSections: <p data-x="channel">채널 구역</p> });
    expect([...host.querySelectorAll("[data-x]")].map((el) => el.getAttribute("data-x"))).toEqual(["channel"]);
    for (const id of ["pe-name", "pe-bio", "pe-photo"]) expect(host.querySelector(`#${id}`)).toBeNull();
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelectorAll("aside")).toHaveLength(1);
    expect(host.querySelectorAll("aside [data-card-preview]")).toHaveLength(1);
    expect(pane().contains(host.querySelector("[data-x='channel']"))).toBe(true);
  });

  it("프로필 탭 구역(생일과 기념일)은 프로필 탭에만, 기본 정보 카드 뒤 같은 카드 쌓기 안에 — 채널 탭에는 없다", async () => {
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

describe("프로필 수정 — 카드 모양 (2026-12-06 v4: 카드 하나 = 함께 정하는 것, design-rules 58절)", () => {
  it("프로필 탭 첫 카드는 「기본 정보」 — 사진 · 닉네임 · 한 줄 소개가 한 카드에, 접힌 줄이 없다", async () => {
    await render();
    const cards = [...pane().querySelectorAll<HTMLElement>(":scope > section")];
    expect(cards.map((el) => el.querySelector("h2")?.textContent?.trim())).toEqual(["기본 정보"]);
    for (const id of ["pe-photo", "pe-name", "pe-bio"]) expect(cards[0].querySelector(`#${id}`)).not.toBeNull();
    expect(host.querySelector("button[aria-expanded]")).toBeNull();
  });

  it("사진 줄이 닉네임·한 줄 소개보다 위 — 사진 줄은 form 밖(고르는 즉시 저장), 사진 옆에 「사진 변경」과 안내 한 줄(2026-12-07)", async () => {
    await render();
    const form = host.querySelector("form")!;
    const photo = host.querySelector("#pe-photo")!;
    expect(form.contains(photo)).toBe(false);
    expect(photo.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(form.querySelector("#pe-name")).not.toBeNull();
    // 사진 줄 = 사진 · (버튼 · 안내 한 줄) — 같은 묶음 안
    const group = photo.closest("[role='group']")!;
    expect(group.getAttribute("aria-labelledby")).toBe("pe-ph");
    expect(group.querySelector("label[for='pe-photo']")?.textContent).toBe("사진 변경");
    expect(group.querySelector("#pe-photo-hint")).not.toBeNull();
    expect(group.querySelector("img, svg")).not.toBeNull();
  });

  it("사진 올리기 안내는 점 목록이 아니라 한 줄 — 형식 · 용량 · 크기(58절), 파일 칸의 설명으로 읽힌다", async () => {
    await render();
    const hint = host.querySelector("#pe-photo-hint")!;
    expect(hint.tagName).toBe("P");
    expect(hint.querySelectorAll("li")).toHaveLength(0);
    expect(hint.textContent).toMatch(/^JPG, PNG, WebP · \d+MB 이하 · \d+×\d+px 정사각형$/);
    expect(host.querySelector("#pe-photo")?.getAttribute("aria-describedby")).toContain("pe-photo-hint");
  });

  it("글자 수는 라벨 줄 오른쪽 — 닉네임 n/최대 · 한 줄 소개 n/최대, 닉네임 도움말 한 줄은 칸 바로 아래이고 칸의 설명으로 이어진다", async () => {
    await render();
    const nameLab = host.querySelector("label[for='pe-name']")!.parentElement!;
    expect(nameLab.textContent).toMatch(/^닉네임\d+\/\d+$/);
    const bioLab = host.querySelector("label[for='pe-bio']")!.parentElement!;
    expect(bioLab.textContent).toMatch(/^한 줄 소개\d+\/\d+$/);
    expect(host.querySelector("#pe-name")?.getAttribute("aria-describedby")).toBe("pe-name-h");
    expect(host.querySelector("#pe-name-h")?.textContent).toContain("팬에게 표시되는 이름");
    expect(host.querySelector("#pe-name")?.nextElementSibling?.id).toBe("pe-name-h");
  });

  it("오른쪽 미리보기 아래 안내 문장이 없다 — 미리보기 제목과 카드뿐", async () => {
    await render();
    const aside = host.querySelector("aside")!;
    expect(aside.querySelector("h2, h3")?.textContent?.trim()).toBe("미리보기");
    expect(aside.querySelectorAll("p:not([data-card-preview] p)")).toHaveLength(0);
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

describe("프로필 수정 — 미리보기는 세 탭 같은 카드, 오른쪽 열 (2026-12-06 v4)", () => {
  it("꾸미기 탭 미리보기는 넘겨받은 카드 미리보기 하나(입력 중 팬덤 값) — 카드 쌓기의 다음 형제", async () => {
    await render({ tab: "look", lookSections: <p data-x="look">꾸미기 구역</p>, lookPreview: <aside data-x="card-preview">카드</aside> });
    expect(host.querySelectorAll("aside")).toHaveLength(1);
    expect(host.querySelector("aside")?.getAttribute("data-x")).toBe("card-preview");
    expect(pane().nextElementSibling).toBe(host.querySelector("aside"));
  });

  it("프로필·채널 탭 미리보기는 크리에이터 카드 하나 — 같은 자리(카드 쌓기의 다음 형제)", async () => {
    for (const tab of ["profile", "channel"] as const) {
      await render({ tab, lookPreview: <aside data-x="card-preview">카드</aside> });
      expect(host.querySelectorAll("aside")).toHaveLength(1);
      expect(host.querySelectorAll("aside [data-card-preview]")).toHaveLength(1);
      expect(pane().nextElementSibling).toBe(host.querySelector("aside"));
    }
  });

  it("카드 미리보기에 넘겨받은 태그와 채널 확인 체크가 보인다", async () => {
    await render();
    const pv = host.querySelector("aside [data-card-preview]")!;
    expect(pv.textContent).toContain("노래");
    await render({ card: { faceTone: "", tags: [], verified: false } });
    expect(host.querySelector("aside [data-card-preview]")!.textContent).not.toContain("노래");
  });

  it("INV-E13: 미리보기 카드에 테마 색과 팬덤 뱃지(테마 색 면)가 보인다", async () => {
    await render();
    expect(host.querySelector<HTMLElement>("aside [data-card-head]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(host.querySelector<HTMLElement>("aside [data-fandom-badge]")?.style.getPropertyValue("--personal")).toBe("#DCEBFF");
  });

  it("미리보기는 입력하는 대로 바뀐다", async () => {
    await render();
    typeName("새이름");
    expect(host.querySelector("aside [data-card-preview]")?.textContent).toContain("새이름");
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
  it("머리 설명 — 세 탭 같은 문장(v4 — 세 탭 모두 미리보기가 있다)", async () => {
    for (const tab of ["profile", "look", "channel"] as const) {
      await render({ tab });
      expect(host.querySelector("header p")?.textContent).toBe("팬에게 공개되는 프로필입니다. 변경할 내용을 미리보기에서 확인해 주세요.");
    }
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
