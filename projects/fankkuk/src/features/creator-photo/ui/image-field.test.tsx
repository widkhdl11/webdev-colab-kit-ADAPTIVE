import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PHOTO_PROBLEM_MESSAGE } from "@/shared/lib/image/photo-problem";
import { ImageField, type ImageSendResult } from "./image-field";

// 사진 칸 — crop 을 넘긴 칸은 고른 사진을 자르기 창에 먼저 띄우고 「저장」에서만 보낸다(2026-12-06 사용자 지시). 없으면 고르는 즉시 보낸다.
// 자르기 라이브러리는 jsdom 에서 사진 크기를 잴 수 없어 「구역이 정해졌다」만 알리는 가짜로 바꾸고, 캔버스로 자르는 함수도 가짜로 둔다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const area = { x: 10, y: 20, width: 300, height: 300 };
vi.mock("react-easy-crop", () => ({
  default: function FakeCropper(p: { aspect: number; cropShape: string; onCropComplete: (a: typeof area, b: typeof area) => void }) {
    useEffect(() => p.onCropComplete(area, area), []); // eslint-disable-line react-hooks/exhaustive-deps
    return <div data-fake-cropper={`${p.aspect}:${p.cropShape}`} />;
  },
}));
const cropPhoto = vi.fn();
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

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  cropPhoto.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const ok: ImageSendResult = { kind: "ok", path: "p/new.webp" };

function draw(upload: (f: File) => Promise<ImageSendResult>, crop?: { title: string; aspect: number; shape?: "rect" | "round" }) {
  act(() =>
    root.render(
      <ImageField id="t" label="프로필 사진" hasImage={false} pickLabel="사진 변경" help={[]} crop={crop} upload={upload} onSaved={() => {}} onLogin={() => {}} savedText="변경되었습니다." />,
    ),
  );
}

async function pick(name = "a.jpg") {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File(["x"], name, { type: "image/jpeg" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  return file;
}

const dialog = () => host.querySelector("dialog");
const button = (text: string) => [...host.querySelectorAll("dialog button")].find((b) => b.textContent === text) as HTMLButtonElement;
const msg = () => host.querySelector("#t-msg")?.textContent;

describe("ImageField 자르기", () => {
  it("crop 이 있으면 고른 사진을 바로 보내지 않고, 틀 비율·모양대로 자르기 창을 연다", async () => {
    const upload = vi.fn(async () => ok);
    draw(upload, { title: "프로필 사진 자르기", aspect: 1, shape: "round" });
    await pick();
    expect(upload).not.toHaveBeenCalled();
    expect(dialog()?.hasAttribute("open")).toBe(true);
    expect(dialog()?.querySelector("h2")?.textContent).toBe("프로필 사진 자르기");
    expect(host.querySelector("[data-fake-cropper]")?.getAttribute("data-fake-cropper")).toBe("1:round");
  });

  it("「저장」을 누르면 고른 구역으로 자른 파일을 보낸다", async () => {
    const upload = vi.fn(async () => ok);
    const cut = new File(["y"], "a.jpg", { type: "image/jpeg" });
    cropPhoto.mockResolvedValue(cut);
    draw(upload, { title: "배경 사진 자르기", aspect: 2 });
    const original = await pick();
    await act(async () => button("저장").click());
    expect(cropPhoto).toHaveBeenCalledWith("blob:picked", area, { name: original.name, type: original.type }, 1600);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith(cut);
    expect(dialog()).toBeNull();
    expect(msg()).toBe("변경되었습니다.");
  });

  it("「취소」면 아무것도 보내지 않고 창을 닫는다", async () => {
    const upload = vi.fn(async () => ok);
    draw(upload, { title: "자르기", aspect: 1 });
    await pick();
    await act(async () => button("취소").click());
    expect(upload).not.toHaveBeenCalled();
    expect(cropPhoto).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it("자르지 못하면 보내지 않고 「열 수 없다」를 알린다", async () => {
    const upload = vi.fn(async () => ok);
    cropPhoto.mockResolvedValue(null);
    draw(upload, { title: "자르기", aspect: 1 });
    await pick();
    await act(async () => button("저장").click());
    expect(upload).not.toHaveBeenCalled();
    expect(msg()).toBe(PHOTO_PROBLEM_MESSAGE.unreadable);
  });

  it("crop 이 없으면 지금처럼 고른 사진을 바로 보낸다(창 없음)", async () => {
    const upload = vi.fn(async () => ok);
    draw(upload);
    const original = await pick();
    expect(upload).toHaveBeenCalledWith(original);
    expect(dialog()).toBeNull();
  });
});

// 올리기·지우기가 끝나면 초점은 사진 고르기 칸으로 — 그동안 칸이 꺼져 있어, 자르기 창을 닫으며 돌려준 초점·사라진 「삭제」 버튼의 초점이
// 문서 맨 앞으로 빠졌다(2026-12-06 ux-reviewer, 키보드로 「저장」). 그사이 다른 곳에 초점을 두었으면 옮기지 않는다.
describe("ImageField 끝난 뒤 초점", () => {
  const input = () => host.querySelector<HTMLInputElement>('input[type="file"]')!;
  const later = () => {
    let done: (r: ImageSendResult) => void = () => {};
    const promise = new Promise<ImageSendResult>((r) => (done = r));
    return { fn: vi.fn(() => promise), done };
  };

  it("자르기 창에서 「저장」을 누른 뒤 올리기가 끝나면 사진 고르기 칸에 초점이 온다", async () => {
    const up = later();
    cropPhoto.mockResolvedValue(new File(["y"], "a.jpg", { type: "image/jpeg" }));
    draw(up.fn, { title: "프로필 사진 자르기", aspect: 1 });
    input().focus();
    await pick();
    button("저장").focus();
    await act(async () => button("저장").click());
    expect(up.fn).toHaveBeenCalledTimes(1);
    await act(async () => up.done(ok));
    expect(document.activeElement).toBe(input());
  });

  it("사진을 지운 뒤(「삭제」 버튼이 사라짐) 사진 고르기 칸에 초점이 온다", async () => {
    function Field() {
      const [has, setHas] = useState(true);
      return (
        <ImageField id="t" label="팬마크" hasImage={has} pickLabel="사진 변경" removeLabel="삭제" help={[]} upload={async () => ok} remove={async () => ({ kind: "ok", path: null })} onSaved={(p) => setHas(p !== null)} onLogin={() => {}} savedText="변경되었습니다." removedText="삭제되었습니다." />
      );
    }
    act(() => root.render(<Field />));
    const del = [...host.querySelectorAll("button")].find((b) => b.textContent === "삭제")!;
    del.focus();
    await act(async () => del.click());
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "삭제")).toBe(false);
    expect(document.activeElement).toBe(input());
  });

  it("(실패경로) 올리는 동안 다른 곳에 초점을 두었으면 끝나도 옮기지 않는다", async () => {
    const up = later();
    cropPhoto.mockResolvedValue(new File(["y"], "a.jpg", { type: "image/jpeg" }));
    draw(up.fn, { title: "프로필 사진 자르기", aspect: 1 });
    await pick();
    await act(async () => button("저장").click());
    const elsewhere = document.createElement("button");
    document.body.appendChild(elsewhere);
    elsewhere.focus();
    await act(async () => up.done(ok));
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });
});
