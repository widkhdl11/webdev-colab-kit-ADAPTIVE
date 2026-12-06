import { act } from "react";
import { BACKGROUND_SIZE_LABEL, IMAGE_RIGHTS_NOTICE } from "@/features/creator-photo/model/image-help";
import { photoSpecLines, SQUARE_SIZE_LABEL } from "@/shared/lib/image/photo-help";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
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

import { badgeBorderOf, THEME_COLORS, type ThemeColor } from "@/entities/creator/model/creator-color";
import badgeStyles from "@/entities/creator/ui/creator-head.module.css";
import { approvalTimeText } from "@/entities/creator/ui/approval-time-text";
import { FandomDraftProvider, FandomPreview, LookForm, type FandomPreviewProps, type LookFormProps } from "./fandom-section";

// 프로필 수정 「꾸미기」 탭 (creator-link INV-E12·E13·E14 · creator-tags INV-T3 · my-account INV-A9, design-rules 12절).
// 2026-12-06 v3(UX 명세 creator-profile 「2026-12-05 바뀌는 것 — v3」): 한 판(LookForm) — 배경 사진·팬덤 이름은 늘 펼침, 팬마크·테마 색·태그는 접힌 줄,
// 찾기 노출 한 줄, 저장 줄은 탭에 하나(바뀐 칸만 보내던 곳에 보낸다). 카드 미리보기(FandomPreview)는 FandomDraftProvider 의 입력 중 값을 같이 본다.
// 서버로 보내는 길(fetch)만 가짜로 두고 화면이 무엇을 막고 무엇을 보내는지 본다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "00000000-0000-4000-b000-000000000001";
const SONG = "00000000-0000-4000-a000-000000000001";
const GAME = "00000000-0000-4000-a000-000000000002";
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

type Props = LookFormProps & FandomPreviewProps & { symbolUrl: string | null };
const base: Props = {
  fanName: "달빛지기",
  colors: { personal: null },
  publicName: "하루",
  photoUrl: null,
  bgPath: null,
  symbolUrl: null,
  photoBase: "http://photo.test",
  visibleInSearch: false,
  tagIds: [SONG],
  customTag: "",
  tagOptions: [
    { id: SONG, name: "노래" },
    { id: GAME, name: "게임" },
  ],
  card: { creatorId: ID, channelTitle: "하루의 놀이터", intro: "게임 방송을 해요.", tags: ["치지직"], approvalMinutes: 180, faceTone: "" },
};

async function render(patch: Partial<Props> = {}) {
  const p = { ...base, ...patch };
  act(() =>
    root.render(
      <FandomDraftProvider fanName={p.fanName} colors={p.colors} symbolUrl={p.symbolUrl} backgroundUrl={null}>
        <div data-col="main">
          <LookForm fanName={p.fanName} colors={p.colors} photoBase={p.photoBase} bgPath={p.bgPath} visibleInSearch={p.visibleInSearch} tagIds={p.tagIds} customTag={p.customTag} tagOptions={p.tagOptions} />
        </div>
        <FandomPreview publicName={p.publicName} photoUrl={p.photoUrl} card={p.card} />
        <button type="button" data-outside="">바깥</button>
      </FandomDraftProvider>,
    ),
  );
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}

async function choose(input: HTMLInputElement, file: File) {
  await act(async () => {
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
  });
}

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
const symbolFile = () => host.querySelector<HTMLInputElement>("#fd-sym")!;
const swatches = () => [...host.querySelectorAll<HTMLInputElement>("input[name='fd-theme']")];
const swatch = (value: string) => swatches().find((i) => i.value === value)!;
const button = (text: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text);
const fold = (id: string) => host.querySelector<HTMLElement>(`[data-fold='${id}']`)!;
const toggle = (id: string) => fold(id).querySelector<HTMLButtonElement>("button[aria-expanded]")!;
const bar = () => host.querySelector("[data-save-bar]");
const saveBtn = () => button("저장")!;
const badge = () => host.querySelector<HTMLElement>("aside [data-fandom-badge]");
async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
    await new Promise((r) => setTimeout(r, 0));
  });
}
const openTheme = () => click(toggle("fd-theme"));
const openTags = () => click(toggle("fd-tags"));
const bodies = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(String((init as RequestInit).body))]);
/** 글자 칸에 값을 넣는다 — React 가 듣는 input 사건까지 */
function typeInto(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function pressEsc(el: Element) {
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

describe("꾸미기 탭 한 판 — 늘 펼친 칸과 접힌 줄 (2026-12-06 v3, design-prompt 9-5·9-8)", () => {
  it("묶음은 「카드 꾸미기」·「태그와 공개 설정」 둘 — 링크 미리보기 이미지 구역은 없다", async () => {
    await render();
    expect([...host.querySelectorAll("[data-col='main'] h2")].map((h) => h.textContent)).toEqual(["카드 꾸미기", "태그와 공개 설정"]);
    expect(host.textContent).not.toContain("링크 미리보기");
    expect(host.querySelector("#preview-image, input[name='cz-og']")).toBeNull();
  });

  it("배경 사진·팬덤 이름은 늘 펼쳐 있다 — 배경 사진 올리기 안내 목록이 버튼 아래 늘 보인다(design-rules 55절)", async () => {
    await render();
    expect(host.querySelector("#pe-bg")).not.toBeNull();
    expect(host.querySelector("#fd-name")).not.toBeNull();
    const items = [...host.querySelectorAll("#pe-bg-hint li")].map((li) => li.textContent);
    expect(items.slice(0, 3)).toEqual([...photoSpecLines(BACKGROUND_SIZE_LABEL)]);
  });

  it("팬마크·테마 색·태그는 접힌 줄 — 항목 이름 · 지금 값 · 밑줄 글자 버튼, 처음에는 입력이 없다", async () => {
    await render({ colors: { personal: "#DCEBFF" }, tagIds: [SONG, GAME], customTag: "팝콘TV" });
    expect(fold("fd-sym").textContent).toBe("팬마크없음업로드");
    expect(fold("fd-theme").textContent).toBe("테마 색하늘변경");
    expect(fold("fd-tags").textContent).toBe("태그노래게임팝콘TV태그 편집");
    for (const id of ["fd-sym", "fd-theme", "fd-tags"]) expect(toggle(id).getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("#fd-sym, input[name='fd-theme'], #lk-tags-custom")).toBeNull();
    expect(bar()).toBeNull();
  });

  it("찾기 노출은 한 줄 그대로 — 줄 전체가 누르는 칸", async () => {
    await render();
    const sw = host.querySelector<HTMLInputElement>("#pe-find")!;
    expect(sw.getAttribute("role")).toBe("switch");
    act(() => sw.closest("label")!.querySelector<HTMLElement>("strong")!.click());
    expect(sw.checked).toBe(true);
  });

  it("주소가 #fandom 이면 팬마크 줄을 펼친 채 연다(옛 안내 링크)", async () => {
    window.history.replaceState(null, "", "/creator/profile?tab=look#fandom");
    await render();
    expect(toggle("fd-sym").getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector("#fandom")).not.toBeNull();
    window.history.replaceState(null, "", "/");
  });
});

describe("INV-E12: 팬마크(팬덤 심볼)는 체크 칸 없이 올리고, 버튼 아래 안내 목록 끝에 권리 안내가 늘 보인다", () => {
  it("INV-E12: 펼치면 파일 칸과 안내 목록(크기·용량·형식·권리) — 체크 칸이 없다", async () => {
    await render();
    await click(toggle("fd-sym"));
    expect(toggle("fd-sym").textContent).toBe("닫기");
    expect(fold("fd-sym").querySelector('input[type="checkbox"]')).toBeNull();
    expect(symbolFile().disabled).toBe(false);
    expect((symbolFile().getAttribute("aria-describedby") ?? "").split(" ")).toContain("fd-sym-hint");
    const items = [...host.querySelectorAll("#fd-sym-hint li")].map((li) => li.textContent);
    expect(items).toEqual([...photoSpecLines(SQUARE_SIZE_LABEL), IMAGE_RIGHTS_NOTICE]);
  });

  it("INV-E12 (실패경로): 올릴 때 요청에 체크 값(rights)이 실리지 않는다 · 올린 마크가 미리보기와 줄 값에 들어간다", async () => {
    await render();
    await click(toggle("fd-sym"));
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ path: `${ID}/sym-1.webp` }), { status: 200 }));
    const picked = new File([new Uint8Array([1, 2, 3])], "sym.png", { type: "image/png" });
    cropPhoto.mockResolvedValue(picked);
    await choose(symbolFile(), picked);
    // 고르면 정사각 틀의 자르기 창이 먼저 — 「저장」에서 보낸다
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector("dialog h2")?.textContent).toBe("팬마크 자르기");
    expect(host.querySelector("[data-fake-cropper]")?.getAttribute("data-fake-cropper")).toBe("1:rect");
    await click([...host.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "저장")!);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/creator/image/symbol");
    expect((init.body as FormData).has("rights")).toBe(false);
    expect(host.querySelector("#fd-sym-msg")?.textContent).toBe("팬마크가 등록되었습니다.");
    expect(host.querySelector(`[data-fandom-badge] img[src*="sym-1.webp"]`)).not.toBeNull();
    expect(fold("fd-sym").querySelector("[data-sum-mark] img")?.getAttribute("src")).toContain("sym-1.webp");
    // 즉시 저장 — 저장 줄은 뜨지 않는다
    expect(bar()).toBeNull();
  });
});

describe("사진 칸 — 자르기 창 · 지우기 버튼 모양", () => {
  it("배경 사진을 고르면 「배경 사진 자르기」 창이 먼저 뜬다 — PC(2.8:1)·모바일(2:1) 틀을 바꿔 고르고, 저장하면 두 파일을 함께 보낸다", async () => {
    await render();
    await choose(host.querySelector<HTMLInputElement>("#pe-bg")!, new File([new Uint8Array([1])], "bg.jpg", { type: "image/jpeg" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector("dialog h2")?.textContent).toBe("배경 사진 자르기");
    const frameBtn = (name: string) => [...host.querySelectorAll<HTMLButtonElement>("dialog button[aria-pressed]")].find((b) => b.textContent === name)!;
    expect(frameBtn("PC").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[data-fake-cropper]")?.getAttribute("data-fake-cropper")).toBe("2.8:rect");
    await click(frameBtn("모바일"));
    expect(frameBtn("모바일").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[data-fake-cropper]")?.getAttribute("data-fake-cropper")).toBe("2:rect");
    const pc = new File([new Uint8Array([1])], "bg-pc.jpg", { type: "image/jpeg" });
    const mobile = new File([new Uint8Array([2])], "bg-m.jpg", { type: "image/jpeg" });
    cropPhoto.mockResolvedValueOnce(pc).mockResolvedValueOnce(mobile);
    await click([...host.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "저장")!);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/creator/image/background");
    const body = init.body as FormData;
    expect((body.get("photo") as File).name).toBe("bg-pc.jpg");
    expect((body.get("photo_m") as File).name).toBe("bg-m.jpg");
  });

  it("팬마크 「삭제」는 칸 안의 밑줄 글자 버튼(design-prompt 1-3) — 테두리 버튼이 아니다", async () => {
    await render({ symbolUrl: "http://photo.test/sym-1.webp" });
    await click(toggle("fd-sym"));
    const del = [...fold("fd-sym").querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "삭제")!;
    expect(del.className.split(" ")).toContain("btn--text");
    expect(del.className.split(" ")).not.toContain("btn--line");
  });
});

describe("INV-E13: 테마 색 — 칩·이름·「변경」 → 견본·직접 고르기 칸(고르면 닫힘), 저장은 바뀐 칸만", () => {
  it("INV-E13 S12: 칸을 열면 견본 8색(정본 순서) + 「직접 고르기」 + 「선택 안 함」 한 무리 라디오 — 고르개는 접혀 있고 팬컬러 칸은 없다", async () => {
    await render();
    expect(fold("fd-theme").textContent).toBe("테마 색선택 안 함변경");
    await openTheme();
    expect(swatches().map((i) => i.value)).toEqual([...THEME_COLORS, "custom", ""]);
    expect(host.querySelector("[role='radiogroup']")?.getAttribute("aria-labelledby")).toBe("fd-theme-name");
    expect(swatch("").checked).toBe(true);
    expect(host.querySelector("#fd-picker")).toBeNull();
    expect(host.textContent).not.toContain("팬컬러");
    expect(host.textContent).not.toContain("퍼스널 컬러");
  });

  it("INV-E13 S12: 견본을 고르면 칸이 닫히고 미리보기에 그 색 → 저장 줄 → 본문은 personalColor 하나(팬컬러·바뀌지 않은 팬덤 이름 없음) · 줄 값은 저장된 값이라 저장한 뒤에 바뀐다", async () => {
    await render();
    await openTheme();
    expect(bar()).toBeNull();
    await click(swatch("#DCEBFF"));
    expect(toggle("fd-theme").getAttribute("aria-expanded")).toBe("false");
    // 접힌 줄의 지금 값은 저장된 값 — 고른 색은 미리보기·저장 줄이 보여 준다(ux 리뷰 2026-12-06)
    expect(fold("fd-theme").textContent).toBe("테마 색선택 안 함변경");
    for (const b of host.querySelectorAll<HTMLElement>("[data-fandom-badge]")) expect(b.style.getPropertyValue("--personal")).toBe("#DCEBFF");
    expect(document.activeElement).toBe(toggle("fd-theme"));
    fetchMock.mockResolvedValue(ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/profile", { personalColor: "#DCEBFF" }]]);
    expect(fold("fd-theme").textContent).toBe("테마 색하늘변경");
  });

  it("INV-E13 S12: 「선택 안 함」은 기본 모양으로 되돌리기(빈 문자열)", async () => {
    await render({ colors: { personal: "#DCEBFF" } });
    await openTheme();
    expect(swatch("#DCEBFF").checked).toBe(true);
    await click(swatch(""));
    fetchMock.mockResolvedValue(ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/profile", { personalColor: "" }]]);
  });

  it("INV-E13 (실패경로): 꼴이 틀린 값(소문자 #dcebff)이 들어와도 견본은 하나도 고르지 않고 미리보기에도 그리지 않는다", async () => {
    await render({ colors: { personal: "#dcebff" as ThemeColor } });
    await openTheme();
    expect(swatches().some((i) => i.checked && i.value !== "")).toBe(false);
    expect(host.innerHTML).not.toContain("#dcebff");
    expect(host.querySelector<HTMLElement>("[data-card-head]")?.style.getPropertyValue("--personal")).toBe("");
  });

  it("INV-E13 S12: 저장된 색이 8색 밖(#2B4C9B)이면 줄 값은 색 코드, 열면 「직접 고르기」가 골라져 펼쳐 있다 · 미리보기 뱃지는 흰 글자(INV-E14)", async () => {
    await render({ colors: { personal: "#2B4C9B" } });
    expect(fold("fd-theme").textContent).toBe("테마 색#2B4C9B변경");
    await openTheme();
    expect(swatch("custom").checked).toBe(true);
    expect(host.querySelector<HTMLInputElement>("#fd-hex")?.value).toBe("#2B4C9B");
    expect(host.querySelector<HTMLInputElement>("#fd-fit")?.checked).toBe(false);
    expect(badge()?.style.getPropertyValue("--personal")).toBe("#2B4C9B");
    expect(badge()?.style.getPropertyValue("--personal-ink")).toBe("#FFFFFF");
    expect([...host.querySelectorAll("#fd-picker [role='slider']")].map((el) => el.getAttribute("aria-label"))).toEqual(["채도와 밝기", "색상"]);
  });

  it("INV-E13 S12: 「직접 고르기」는 칸을 닫지 않는다 — 색 코드를 넣고(소문자·# 없이도) Esc 로 닫으면 저장 줄, 그 색 그대로 저장", async () => {
    await render();
    await openTheme();
    await click(swatch("custom"));
    expect(toggle("fd-theme").getAttribute("aria-expanded")).toBe("true");
    typeInto(host.querySelector<HTMLInputElement>("#fd-hex")!, "e8467c");
    expect(badge()?.style.getPropertyValue("--personal")).toBe("#E8467C");
    // 열린 칸에서 고른 것은 닫힌 뒤에 저장 줄이 뜬다(9-5의 4))
    expect(bar()).toBeNull();
    pressEsc(host.querySelector("#fd-hex")!);
    expect(toggle("fd-theme").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle("fd-theme"));
    fetchMock.mockResolvedValue(ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/profile", { personalColor: "#E8467C" }]]);
  });

  it("INV-E13: 칸 바깥을 누르면 닫힌다 — 칸 안을 누르면 닫히지 않는다", async () => {
    await render();
    await openTheme();
    act(() => {
      host.querySelector("#fd-theme-body")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(toggle("fd-theme").getAttribute("aria-expanded")).toBe("true");
    act(() => {
      host.querySelector("[data-outside]")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(toggle("fd-theme").getAttribute("aria-expanded")).toBe("false");
  });

  it("INV-E13 (실패경로): 색 코드 칸에 꼴이 틀린 값(#12·스타일 문장)을 넣으면 저장될 색은 그대로다", async () => {
    await render({ colors: { personal: "#2B4C9B" } });
    await openTheme();
    const hex = host.querySelector<HTMLInputElement>("#fd-hex")!;
    for (const bad of ["#12", "#2B4C9B; x", "#GGGGGG"]) {
      typeInto(hex, bad);
      expect(badge()?.style.getPropertyValue("--personal"), bad).toBe("#2B4C9B");
    }
  });

  it("INV-E13: 「옅게 맞추기」를 켜면 맞춘 색(#D4DAEA)이 미리보기·「적용 색」·저장 본문에", async () => {
    await render({ colors: { personal: "#2B4C9B" } });
    await openTheme();
    await click(host.querySelector<HTMLInputElement>("#fd-fit")!);
    expect(badge()?.style.getPropertyValue("--personal")).toBe("#D4DAEA");
    expect(badge()?.style.getPropertyValue("--personal-ink")).toBe("#000000");
    expect(host.querySelector("#fd-picker")?.textContent).toContain("적용 색 #D4DAEA");
    pressEsc(host.querySelector("#fd-fit")!);
    fetchMock.mockResolvedValue(ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/profile", { personalColor: "#D4DAEA" }]]);
  });

  it("INV-E13: 저장 값이 없을 때 「직접 고르기」를 누르면 견본 「하늘」에서 시작하고, 펼친 판은 이름 있는 묶음이다", async () => {
    await render();
    await openTheme();
    await click(swatch("custom"));
    expect(host.querySelector<HTMLInputElement>("#fd-hex")?.value).toBe("#DCEBFF");
    const pk = host.querySelector("#fd-picker");
    expect([pk?.getAttribute("role"), pk?.getAttribute("aria-label")]).toEqual(["group", "테마 색 직접 고르기"]);
    expect(pk?.querySelector("[aria-live='polite']")).not.toBeNull();
  });

  it("INV-E13: 「되돌리기」는 저장된 색으로 돌아가고 저장 줄을 닫는다", async () => {
    await render({ colors: { personal: "#FFF1B8" } });
    await openTheme();
    await click(swatch("#E6E0FF"));
    await click(button("되돌리기")!);
    expect(bar()).toBeNull();
    expect(fold("fd-theme").textContent).toBe("테마 색노랑변경");
    await openTheme();
    expect(swatch("#FFF1B8").checked).toBe(true);
  });
});

describe("태그 — 고른 칩만, 「태그 편집」으로 전체 목록·직접 입력, 「완료」로 닫힘 (creator-tags INV-T3)", () => {
  it("INV-T3: 「태그 편집」을 누르면 전체 태그·직접 입력이 열리고 「완료」로 닫힌다 — 열린 동안에는 저장 줄이 없다", async () => {
    await render();
    await openTags();
    expect(host.querySelectorAll("[data-fold='fd-tags'] button.chip")).toHaveLength(2);
    expect(host.querySelector("#lk-tags-custom")).not.toBeNull();
    await click([...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent?.includes("게임"))!);
    expect(bar()).toBeNull();
    await click(button("완료")!);
    expect(toggle("fd-tags").getAttribute("aria-expanded")).toBe("false");
    expect(fold("fd-tags").textContent).toBe("태그노래게임태그 편집");
    expect(bar()).not.toBeNull();
  });

  it("INV-A9·INV-T3: 태그만 바꾸면 태그만 /api/creator/tags 로 — /api/creator/profile 은 부르지 않는다", async () => {
    await render();
    await openTags();
    await click([...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent?.includes("게임"))!);
    await click(button("완료")!);
    fetchMock.mockResolvedValue(ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/tags", { tagIds: [SONG, GAME], customTag: "" }]]);
  });

  it("INV-T3 (실패경로): 태그를 모두 빼면 보내지 않고, 태그 칸을 다시 열어 고칠 칸 옆에 까닭을 보인다 — 「완료」로 닫으면 저장 줄에 남는다", async () => {
    await render();
    await openTags();
    await click([...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent?.includes("노래"))!);
    await click(button("완료")!);
    await click(saveBtn());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(toggle("fd-tags").getAttribute("aria-expanded")).toBe("true");
    const err = host.querySelector("#fd-tags-body #lk-tags-err");
    expect(err?.getAttribute("role")).toBe("alert");
    expect(err?.textContent).not.toBe("");
    expect((host.querySelector("#lk-tags-custom")?.getAttribute("aria-describedby") ?? "").split(" ")).toContain("lk-tags-err");
    await click(button("완료")!);
    expect(host.querySelector("[data-save-bar] [role='alert']")?.textContent).toBe(err?.textContent);
  });

  it("태그 칸은 Esc 로 닫히고 초점은 「태그 편집」으로 — 바깥을 눌러도 닫히지 않는다(여럿 고르는 칸은 「완료」로 닫는다)", async () => {
    await render();
    await openTags();
    act(() => {
      host.querySelector("[data-outside]")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(toggle("fd-tags").getAttribute("aria-expanded")).toBe("true");
    pressEsc(host.querySelector("#lk-tags-custom")!);
    expect(toggle("fd-tags").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle("fd-tags"));
  });
});

describe("꾸미기 탭 저장 줄 — 탭에 하나, 바뀐 칸만 지금 보내는 곳에 (design-prompt 9-5의 4), INV-A9)", () => {
  it("처음에는 저장 줄이 없다", async () => {
    await render();
    expect(bar()).toBeNull();
    expect(button("저장")).toBeUndefined();
  });

  it("INV-A9·INV-T3: 팬덤 이름·찾기 노출·태그를 바꾸면 저장 줄 하나 → 프로필 저장 한 번(바뀐 칸만) + 태그 저장 한 번 → 줄이 닫히고 「저장되었습니다.」", async () => {
    await render();
    typeInto(host.querySelector<HTMLInputElement>("#fd-name")!, "별빛");
    act(() => host.querySelector<HTMLInputElement>("#pe-find")!.click());
    await openTags();
    await click([...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent?.includes("게임"))!);
    await click(button("완료")!);
    expect(host.querySelectorAll("[data-save-bar]")).toHaveLength(1);
    expect([...bar()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["되돌리기", "저장"]);
    fetchMock.mockImplementation(async () => ok());
    await click(saveBtn());
    expect(bodies()).toEqual([
      ["/api/creator/profile", { fanName: "별빛", searchable: true }],
      ["/api/creator/tags", { tagIds: [SONG, GAME], customTag: "" }],
    ]);
    expect(bar()).toBeNull();
    expect(host.querySelector("#lk-msg")?.textContent).toBe("저장되었습니다.");
    expect(document.activeElement).toBe(host.querySelector("#lk-msg"));
    // 다음 변경 전까지 남고, 바꾸면 사라진다
    typeInto(host.querySelector<HTMLInputElement>("#fd-name")!, "별빛단");
    expect(host.querySelector("#lk-msg")?.textContent).toBe("");
    expect(bar()).not.toBeNull();
  });

  it("(실패경로) 한쪽만 실패하면 무엇이 저장되지 않았는지 보이고 줄이 남는다 — 다시 저장하면 남은 쪽(태그)만 보낸다", async () => {
    await render();
    typeInto(host.querySelector<HTMLInputElement>("#fd-name")!, "별빛");
    await openTags();
    await click([...host.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent?.includes("게임"))!);
    await click(button("완료")!);
    fetchMock.mockImplementation(async (url: string) => (url === "/api/creator/tags" ? new Response(JSON.stringify({ message: "태그를 다시 선택해 주세요." }), { status: 400 }) : ok()));
    await click(saveBtn());
    // 실패한 태그 칸을 다시 열고 그 옆에 까닭 — 저장된 팬덤 이름은 결과 한 줄을 띄우지 않는다
    expect(toggle("fd-tags").getAttribute("aria-expanded")).toBe("true");
    const err = host.querySelector("#fd-tags-body #lk-tags-err")?.textContent ?? "";
    expect(err).toContain("태그를 저장하지 못했습니다.");
    expect(err).toContain("태그를 다시 선택해 주세요.");
    expect(host.querySelector("#lk-msg")?.textContent).toBe("");
    await click(button("완료")!);
    expect(bar()).not.toBeNull();
    expect(host.querySelector("[data-save-bar] [role='alert']")?.textContent).toContain("태그를 다시 선택해 주세요.");
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => ok());
    await click(saveBtn());
    expect(bodies()).toEqual([["/api/creator/tags", { tagIds: [SONG, GAME], customTag: "" }]]);
    expect(bar()).toBeNull();
  });

  it("「되돌리기」는 팬덤 이름·찾기 노출·태그를 모두 저장된 값으로", async () => {
    await render();
    typeInto(host.querySelector<HTMLInputElement>("#fd-name")!, "별빛");
    act(() => host.querySelector<HTMLInputElement>("#pe-find")!.click());
    await click(button("되돌리기")!);
    expect(host.querySelector<HTMLInputElement>("#fd-name")?.value).toBe("달빛지기");
    expect(host.querySelector<HTMLInputElement>("#pe-find")?.checked).toBe(false);
    expect(bar()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("입력 판에서 팬덤 이름을 바꾸면 따로 놓인 카드 미리보기 뱃지가 따라 바뀐다(같은 입력 중 값을 본다)", async () => {
    await render();
    typeInto(host.querySelector<HTMLInputElement>("#fd-name")!, "별빛");
    expect(host.querySelector("aside [data-fandom-badge]")?.textContent).toContain("별빛");
  });
});

describe("카드 미리보기 — 찾기 화면 카드 그대로(design-rules 17절)", () => {
  it("미리보기는 카드 하나 — 팬덤 뱃지는 카드 안에 하나뿐, 따로 뱃지 상자를 두지 않는다(2026-10-22 사용자 「카드 3개라 투머치」)", async () => {
    await render();
    const aside = host.querySelector<HTMLElement>("aside[aria-labelledby='pv-t']")!;
    const badges = aside.querySelectorAll("[data-fandom-badge]");
    expect(badges.length).toBe(1);
    expect(aside.querySelector("[data-card-preview]")?.contains(badges[0])).toBe(true);
    // 제목 다음이 곧바로 카드 — 카드를 감싸는 상자가 없다
    expect(aside.querySelector("#pv-t")?.nextElementSibling?.hasAttribute("data-card-preview")).toBe(true);
  });

  it("INV-E13·INV-CN4: 소개(채널 이름 없음) · 아래 띠에 누를 수 없는 「팔로우」 모양(평균 승인 시간 없음), 링크 없음", async () => {
    await render();
    const card = host.querySelector<HTMLElement>("[data-card-preview]")!;
    expect(card.textContent).toContain("게임 방송을 해요.");
    expect(card.textContent).not.toContain("하루의 놀이터");
    expect(card.textContent).toContain("치지직");
    const foot = card.querySelector("[data-card-foot]");
    expect(foot?.textContent).toContain("치지직");
    expect(foot?.textContent).not.toContain("팔로우");
    const acts = foot?.nextElementSibling as HTMLElement | null;
    expect(acts?.hasAttribute("data-card-actions")).toBe(true);
    // 아래 띠가 카드 마지막 자식 — 위 배너와 세트
    expect(card.lastElementChild).toBe(acts);
    expect(acts?.hasAttribute("data-card-band")).toBe(true);
    // 처음 보는 팬에게 보이는 모양 — 「팔로우」 하나(하트 더하기 아이콘)
    expect(Array.from(acts?.children ?? []).map((el) => el.textContent)).toEqual(["팔로우"]);
    expect(acts?.querySelector("svg[data-icon='heart-plus']")).not.toBeNull();
    expect(acts?.hasAttribute("style")).toBe(false);
    expect(card.textContent).not.toContain(approvalTimeText(180));
    expect(card.querySelector("a, button")).toBeNull();
  });

  it("INV-E13: 테마 색이 없으면 실제 카드처럼 기본 회색(색 변수 없음), 고르면 머리에 그 색 — 버튼 줄에는 쓰지 않는다", async () => {
    await render();
    const cover = () => host.querySelector<HTMLElement>("[data-card-preview] [data-card-cover]")!;
    expect(cover().hasAttribute("style")).toBe(false);
    await openTheme();
    await click(swatch("#D3F0EC"));
    expect(host.querySelector<HTMLElement>("[data-card-preview] [data-card-head]")?.style.getPropertyValue("--personal")).toBe("#D3F0EC");
    const acts = host.querySelector<HTMLElement>("[data-card-preview] [data-card-actions]")!;
    expect(acts.outerHTML).not.toContain("#D3F0EC");
  });
});

describe("INV-E14: 팬덤 뱃지는 테마 색 — 글자는 #111827 고정(CSS), 글자색 안내 없음", () => {
  it("INV-E14 S13: 테마 색이 없으면 기본 뱃지, 고르면 미리보기 뱃지 모두 테마 모양(.fbTheme) · 테두리 변수 · 글자색 안내는 없다", async () => {
    await render();
    const badges = () => Array.from(host.querySelectorAll<HTMLElement>("[data-fandom-badge]"));
    expect(badges().length).toBeGreaterThan(0);
    for (const b of badges()) expect(b.classList.contains(badgeStyles.fbTheme)).toBe(false);
    for (const c of ["#FDE2E4", "#F6DFF0"]) {
      await openTheme();
      await click(swatch(c));
      for (const b of badges()) {
        expect(b.classList.contains(badgeStyles.fbTheme), c).toBe(true);
        expect(b.style.getPropertyValue("--personal"), c).toBe(c);
        expect(b.style.getPropertyValue("--personal-line"), c).toBe(badgeBorderOf(c as ThemeColor));
      }
    }
    expect(host.textContent).not.toMatch(/(검정|흰색) 글자 · 대비/);
    expect(host.textContent).not.toContain("저절로 바뀌어요");
  });
});

