import { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CROP_MULTI_LONG_SIDE, PhotoCropDialog } from "./photo-crop-dialog";

// 자르기 창이 고른 사진의 임시 주소(blob:)를 살아 있는 채로 쓰는가.
// 개발 서버는 StrictMode 라 화면을 붙였다 떼었다 다시 붙인다 — 첫 떼기에서 주소를 버리고 다시 만들지 않으면
// 라이브러리가 사진을 못 읽어 「이미지를 열 수 없습니다」가 뜬다(2026-12-06 로컬 화면에서 발견).
vi.mock("react-easy-crop", () => ({
  default: ({
    image,
    aspect,
    onCropComplete,
    onMediaLoaded,
    cropperProps,
  }: {
    image: string;
    aspect: number;
    onCropComplete: (a: unknown, p: unknown) => void;
    onMediaLoaded?: (s: { naturalWidth: number; naturalHeight: number; width: number; height: number }) => void;
    cropperProps?: Record<string, string>;
  }) => {
    const whole = { x: 0, y: 0, width: 1, height: 1 };
    return (
      <>
        <img alt="" data-crop-img="" data-aspect={aspect} src={image} />
        {/* 라이브러리처럼 틀(초점을 받는 칸, tabIndex 0)에 cropperProps 를 붙인다 */}
        <div data-crop-area="" tabIndex={0} {...cropperProps} />
        {/* 라이브러리가 구역을 정했다고 알리는 순간 — 시험이 누른다 */}
        <button type="button" data-crop-ready="" onClick={() => onCropComplete(whole, whole)} />
        {/* 사진을 읽어 원본 크기를 알리는 순간(2560×1440) */}
        <button type="button" data-media-ready="" onClick={() => onMediaLoaded?.({ naturalWidth: 2560, naturalHeight: 1440, width: 2560, height: 1440 })} />
        {/* 사용자가 틀 안에서 고른 구역 */}
        <button type="button" data-crop-picked="" onClick={() => onCropComplete(whole, { x: 10, y: 20, width: 300, height: 150 })} />
      </>
    );
  },
}));

let finishCrop: (f: File | null) => void = () => {};
const pendingCrops: ((f: File | null) => void)[] = [];
/** true 면 자르기가 바로 끝난다(구역을 이름에 담아 돌려준다) — 틀 여럿 시험용 */
let instantCrop = false;
const cropCalls: { area: { x: number; y: number; width: number; height: number }; maxLongSide: number }[] = [];
vi.mock("@/shared/lib/image/crop-photo", async (orig) => ({
  ...(await orig<typeof import("@/shared/lib/image/crop-photo")>()),
  cropPhoto: (_src: string, area: { x: number; y: number; width: number; height: number }, _s: unknown, maxLongSide: number) => {
    cropCalls.push({ area, maxLongSide });
    if (instantCrop) return Promise.resolve(new File([new Uint8Array([1])], `${area.width}x${area.height}.png`, { type: "image/png" }));
    return new Promise<File | null>((resolve) => {
      finishCrop = resolve;
      pendingCrops.push(resolve);
    });
  },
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
  instantCrop = false;
  cropCalls.length = 0;
  pendingCrops.length = 0;
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const file = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
const props = { title: "프로필 사진 자르기", frame: { aspect: 1 }, onDone: () => {}, onCancel: () => {} };

function shownSrc(): string {
  return document.querySelector("[data-crop-img]")?.getAttribute("src") ?? "";
}

describe("PhotoCropDialog 자르는 중", () => {
  it("(실패경로) 자르는 중에는 「취소」가 창을 닫지 않는다 — 닫힌 뒤 자르기가 끝나 사진이 올라가는 일이 없게, 자르기가 끝나면 결과 하나만 넘긴다", async () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const onDone = vi.fn();
    const onCancel = vi.fn();
    act(() => root.render(<PhotoCropDialog file={file} {...props} onDone={onDone} onCancel={onCancel} />));
    const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;

    act(() => document.querySelector<HTMLButtonElement>("[data-crop-ready]")!.click());
    await act(async () => button("저장").click());
    expect(button("저장 중…")).toBeDefined();
    act(() => button("취소").click());
    expect(onCancel).not.toHaveBeenCalled();

    const out = new File([new Uint8Array([2])], "a.png", { type: "image/png" });
    await act(async () => finishCrop(out));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(out);

    act(() => button("취소").click()); // 끝난 뒤에는 다시 닫힌다
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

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

describe("PhotoCropDialog 틀 여럿(배경 사진 PC · 모바일)", () => {
  const frames = [
    { key: "pc", label: "PC", aspect: 2.8 },
    { key: "m", label: "모바일", aspect: 2 },
  ] as const;
  const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;
  const aspectShown = () => Number(document.querySelector("[data-crop-img]")?.getAttribute("data-aspect"));

  it("틀 버튼으로 틀을 바꾸고, 저장하면 틀 순서대로 두 파일 — 열어 보지 않은 틀은 사진 가운데의 가장 큰 구역", async () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    instantCrop = true;
    const onDone = vi.fn();
    act(() => root.render(<PhotoCropDialog file={file} title="배경 사진 자르기" frames={frames} onDone={onDone} onCancel={() => {}} />));

    expect(button("PC").getAttribute("aria-pressed")).toBe("true");
    expect(button("모바일").getAttribute("aria-pressed")).toBe("false");
    expect(aspectShown()).toBe(2.8);
    act(() => document.querySelector<HTMLButtonElement>("[data-media-ready]")!.click());
    act(() => document.querySelector<HTMLButtonElement>("[data-crop-picked]")!.click()); // PC 틀에서 고른 구역

    await act(async () => button("저장").click());
    expect(onDone).toHaveBeenCalledTimes(1);
    const [files] = onDone.mock.calls[0] as [File[]];
    expect(files.map((f) => f.name)).toEqual(["300x150.png", "2560x1280.png"]); // 모바일은 열어 보지 않음 → 2560×1440 의 가운데 2:1
    expect(cropCalls.every((c) => c.maxLongSide === CROP_MULTI_LONG_SIDE)).toBe(true);
  });

  it("모바일 버튼을 누르면 2:1 틀로 바뀌고, 거기서 고른 구역이 두 번째 파일이 된다 · PC 는 처음 구역", async () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    instantCrop = true;
    const onDone = vi.fn();
    act(() => root.render(<PhotoCropDialog file={file} title="배경 사진 자르기" frames={frames} onDone={onDone} onCancel={() => {}} />));
    act(() => document.querySelector<HTMLButtonElement>("[data-media-ready]")!.click());
    act(() => button("모바일").click());
    expect(button("모바일").getAttribute("aria-pressed")).toBe("true");
    expect(aspectShown()).toBe(2);
    act(() => document.querySelector<HTMLButtonElement>("[data-crop-picked]")!.click());
    await act(async () => button("저장").click());
    const [files] = onDone.mock.calls[0] as [File[]];
    expect(files.map((f) => f.name)).toEqual(["2560x914.png", "300x150.png"]);
  });

  it("(실패경로) 한 틀이라도 자르지 못하면 null 하나만 넘긴다", async () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const onDone = vi.fn();
    act(() => root.render(<PhotoCropDialog file={file} title="배경 사진 자르기" frames={frames} onDone={onDone} onCancel={() => {}} />));
    act(() => document.querySelector<HTMLButtonElement>("[data-media-ready]")!.click());
    act(() => document.querySelector<HTMLButtonElement>("[data-crop-picked]")!.click());
    await act(async () => button("저장").click());
    expect(pendingCrops).toHaveLength(2);
    await act(async () => {
      pendingCrops[0]!(new File([new Uint8Array([1])], "pc.png", { type: "image/png" })); // PC 는 됨
      pendingCrops[1]!(null); // 모바일 자르기 실패
    });
    expect(onDone).toHaveBeenCalledWith(null);
  });

  it("틀이 하나면 틀 버튼이 없다", () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    act(() => root.render(<PhotoCropDialog file={file} {...props} />));
    expect(document.querySelector('[aria-label="자를 화면"]')).toBeNull();
    expect(document.querySelector("button[aria-pressed]")).toBeNull();
  });
});

// 2026-12-06 ui-reviewer(자르기 창) — 틀의 낭독기 이름이 역할 없는 칸에 붙어 있었다 · 사진 칸과 확대 막대가 떨어져 보였다 · PC 에서 「취소」가 맨 왼쪽으로 갈라졌다
describe("PhotoCropDialog 틀·막대·버튼 줄", () => {
  beforeEach(() => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });
  const area = () => document.querySelector<HTMLElement>("[data-crop-area]")!;

  it("틀(초점을 받는 칸)은 이름 있는 묶음이고, 화살표 키 안내를 설명으로 단다", () => {
    act(() => root.render(<PhotoCropDialog file={file} {...props} />));
    expect(area().getAttribute("role")).toBe("group");
    expect(area().getAttribute("aria-label")).toBe("자를 구역");
    const hint = document.getElementById(area().getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe("화살표 키로 사진을 옮길 수 있습니다.");
    expect(hint?.closest("dialog")).not.toBeNull();
  });

  it("틀이 여럿이면 이름에 지금 틀을 붙인다", () => {
    act(() =>
      root.render(
        <PhotoCropDialog
          file={file}
          title="배경 사진 자르기"
          frames={[
            { key: "pc", label: "PC", aspect: 2.8 },
            { key: "mobile", label: "모바일", aspect: 2 },
          ]}
          onDone={() => {}}
          onCancel={() => {}}
        />,
      ),
    );
    expect(area().getAttribute("aria-label")).toBe("자를 구역 — PC");
    expect(area().getAttribute("role")).toBe("group");
  });

  it("사진 칸과 확대 막대는 한 묶음이다(창 본문의 칸 사이 간격을 받지 않는다)", () => {
    act(() => root.render(<PhotoCropDialog file={file} {...props} />));
    const stage = document.querySelector("[data-crop-stage]")!;
    const zoomRow = document.querySelector('input[type="range"]')!.parentElement!;
    expect(stage.parentElement).toBe(zoomRow.parentElement);
    expect(stage.parentElement!.hasAttribute("data-crop-group")).toBe(true);
  });

  it("버튼 줄은 갈라 놓지 않고 오른쪽에 모은다(한 단계 창)", () => {
    act(() => root.render(<PhotoCropDialog file={file} {...props} />));
    const cancel = [...document.querySelectorAll("button")].find((b) => b.textContent === "취소")!;
    expect(cancel.parentElement!.getAttribute("data-align")).toBe("end");
  });
});
