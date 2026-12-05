import { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoCropDialog } from "./photo-crop-dialog";

// 자르기 창이 고른 사진의 임시 주소(blob:)를 살아 있는 채로 쓰는가.
// 개발 서버는 StrictMode 라 화면을 붙였다 떼었다 다시 붙인다 — 첫 떼기에서 주소를 버리고 다시 만들지 않으면
// 라이브러리가 사진을 못 읽어 「이미지를 열 수 없습니다」가 뜬다(2026-12-06 로컬 화면에서 발견).
vi.mock("react-easy-crop", () => ({
  default: ({ image }: { image: string }) => <img alt="" data-crop-img="" src={image} />,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom 에는 <dialog>.showModal·close 가 없다 — 브라우저처럼 열고 닫는다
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

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const file = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
const props = { title: "프로필 사진 자르기", frame: { aspect: 1 }, onDone: () => {}, onCancel: () => {} };

function shownSrc(): string {
  return document.querySelector("[data-crop-img]")?.getAttribute("src") ?? "";
}

describe("PhotoCropDialog 사진 임시 주소", () => {
  it("StrictMode 에서 다시 붙어도 그리는 주소는 버려지지 않은 주소다", () => {
    let n = 0;
    const revoked = new Set<string>();
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:test-${++n}`);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((u: string) => {
      revoked.add(u);
    });
    act(() =>
      root.render(
        <StrictMode>
          <PhotoCropDialog file={file} {...props} />
        </StrictMode>,
      ),
    );
    const shown = shownSrc();
    expect(shown.startsWith("blob:")).toBe(true);
    expect(revoked.has(shown)).toBe(false);
  });

  it("창을 닫으면(파일 없음) 쓰던 주소를 버린다", () => {
    const revoked: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:only");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((u: string) => {
      revoked.push(u);
    });
    act(() => root.render(<PhotoCropDialog file={file} {...props} />));
    expect(shownSrc()).toBe("blob:only");
    act(() => root.render(<PhotoCropDialog file={null} {...props} />));
    expect(revoked).toContain("blob:only");
  });
});
