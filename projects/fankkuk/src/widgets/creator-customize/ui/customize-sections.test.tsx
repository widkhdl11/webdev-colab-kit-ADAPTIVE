import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTICE_SIZES } from "@/entities/creator/model/link-images";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import * as sections from "./customize-sections";
import { NoticeSection, type NoticeSectionProps } from "./customize-sections";

// 공지 이미지 다운로드 (creator-link INV-E10). 프로필 수정 「채널」 탭 구역 — 채널 탭의 순서는 서버 화면(app/(site)/creator/profile page.tsx)이 정한다.
// 2026-12-06 v3(UX 명세 creator-profile 「2026-12-05 바뀌는 것 — v3」): 링크 미리보기 이미지 고르기 구역을 없앴다(미리보기는 늘 프로필 사진 — INV-E10 S10b).
// 공지 이미지는 크기 고르기 + 고른 크기의 그림 하나 + 다운로드 · 링크 복사, 스토리 링크 스티커 안내는 세로를 골랐을 때만.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "00000000-0000-4000-b000-000000000001";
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
});

const base: NoticeSectionProps = { creatorId: ID, verified: true, handle: "haru", siteOrigin: "http://app.test", linkPlace: "link" };
const STICKER = "스토리에서는 이미지 속 주소를 누를 수 없으니 링크 스티커를 추가해 주세요.";

async function render(patch: Partial<NoticeSectionProps> = {}) {
  act(() => root.render(<NoticeSection {...base} {...patch} />));
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
}
const select = () => host.querySelector<HTMLSelectElement>("#cz-size")!;
function pick(value: string) {
  act(() => {
    select().value = value;
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const download = () => host.querySelectorAll<HTMLAnchorElement>("a[download]");

describe("INV-E10 S10b: 링크 미리보기 이미지 고르기는 없다 (2026-12-06 v3)", () => {
  it("INV-E10 S10b: 고르기 구역(PreviewPickSection)을 내보내지 않는다 — 화면에 고르는 라디오·#preview-image 가 없다", async () => {
    expect("PreviewPickSection" in sections).toBe(false);
    await render();
    expect(host.querySelector("#preview-image, input[name='cz-og'], [data-share-card]")).toBeNull();
    expect(host.textContent).not.toContain("링크 미리보기");
  });
});

describe("INV-E10: 공지 이미지 다운로드 — 크기 하나를 골라 받는다", () => {
  it("INV-E10 S10: 처음은 정사각 — 고른 크기의 그림 하나와 다운로드 · 링크 복사 하나씩, 주소는 공개 공지 이미지 주소", async () => {
    await render();
    expect(select().value).toBe("square");
    expect([...download()].map((a) => a.getAttribute("href"))).toEqual([`/api/notice/${ID}?size=square&download=1`]);
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "링크 복사")).toHaveLength(1);
    const img = host.querySelector<HTMLImageElement>("[data-notice-preview] img")!;
    expect(img.getAttribute("src")).toBe(`/api/notice/${ID}?size=square`);
    expect([img.getAttribute("width"), img.getAttribute("height")]).toEqual([String(NOTICE_SIZES.square.width), String(NOTICE_SIZES.square.height)]);
  });

  it("INV-E10: 크기 고르기는 세 가지 — 이름과 크기(정본 NOTICE_SIZES)가 함께 보인다", async () => {
    await render();
    const label = host.querySelector(`label[for='cz-size']`);
    expect(label?.textContent).toBe("크기");
    expect([...select().options].map((o) => [o.value, o.textContent])).toEqual([
      ["square", `정사각 · ${NOTICE_SIZES.square.width} × ${NOTICE_SIZES.square.height}`],
      ["story", `세로 · 스토리용 · ${NOTICE_SIZES.story.width} × ${NOTICE_SIZES.story.height}`],
      ["wide", `가로 · ${NOTICE_SIZES.wide.width} × ${NOTICE_SIZES.wide.height}`],
    ]);
  });

  it("INV-E10: 세로를 고르면 그림·받기 주소가 세로로 바뀌고 링크 스티커 안내가 보인다 — 다른 크기에는 없다", async () => {
    await render();
    expect(host.textContent).not.toContain(STICKER);
    pick("story");
    expect([...download()].map((a) => a.getAttribute("href"))).toEqual([`/api/notice/${ID}?size=story&download=1`]);
    expect(host.querySelector("[data-notice-preview] img")?.getAttribute("src")).toBe(`/api/notice/${ID}?size=story`);
    expect(host.textContent).toContain(STICKER);
    pick("wide");
    expect(host.textContent).not.toContain(STICKER);
    expect([...download()].map((a) => a.getAttribute("href"))).toEqual([`/api/notice/${ID}?size=wide&download=1`]);
  });

  it("INV-E10 S10 (실패경로): 링크 주소가 없으면 받기·크기 고르기가 없다", async () => {
    await render({ handle: null });
    expect(download()).toHaveLength(0);
    expect(host.querySelector("#cz-size")).toBeNull();
  });

  it("INV-E10 · creator-verification INV-V22: 본인 확인 전이어도 링크 주소가 있으면 받기가 있다(2026-12-03 확인 전에도 링크가 열린다)", async () => {
    await render({ verified: false });
    expect(download()).toHaveLength(1);
  });
});

describe("배치 (2026-12-06 v3 — 채널 탭 바탕 안 한 묶음)", () => {
  it("카드 하나 「공지 이미지」(2026-12-06 v4) — 옛 주소가 넘어올 자리 id 가 있다, 묶음 부제 문장은 없다", async () => {
    await render();
    expect([...host.querySelectorAll("section")].map((x) => [x.id, x.querySelector("h2")?.textContent])).toEqual([["notice", "공지 이미지"]]);
    expect(host.textContent).not.toContain("내 채널에 내 팬꾹 링크를 알릴 때 사용하는 이미지입니다.");
    expect(host.querySelector("h1")).toBeNull();
  });

  it("다운로드는 채운 버튼, 링크 복사는 선 버튼 — 그림 다음에 둔다", async () => {
    await render();
    const a = download()[0];
    expect(a.className.split(" ")).not.toContain("btn--line");
    const copy = [...host.querySelectorAll("button")].find((b) => b.textContent === "링크 복사")!;
    expect(copy.className.split(" ")).toContain("btn--line");
    const pv = host.querySelector("[data-notice-preview]")!;
    expect(pv.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("design-prompt 1-2: 인증 전에는 다운로드도 테두리 버튼 — 그 탭의 채운 버튼은 「채널 인증 요청」 하나", async () => {
    await render({ verified: false });
    expect(download()[0].className.split(" ")).toContain("btn--line");
  });

  it("공지 이미지를 받을 수 없으면 안내 속 「내 팬꾹 링크」가 같은 채널 탭의 링크 구역으로 가는 링크", async () => {
    await render({ handle: null });
    const a = [...host.querySelectorAll<HTMLAnchorElement>("a")].find((x) => x.textContent === "내 팬꾹 링크");
    expect(a?.getAttribute("href")).toBe("#link");
    expect(a?.closest("p")?.textContent).toBe("‘내 팬꾹 링크’에서 링크 주소를 등록하면 다운로드할 수 있습니다.");
  });

  it("(실패경로) 링크 구역이 빠진 단계(링크용 아이디 없음)에는 안내가 본인 채널 인증으로 간다 — 없는 #link 로 보내지 않는다", async () => {
    await render({ handle: null, linkPlace: "verify" });
    expect(host.querySelector("a[href='#link']")).toBeNull();
    const a = [...host.querySelectorAll<HTMLAnchorElement>("a")].find((x) => x.textContent === "본인 채널 인증");
    expect(a?.getAttribute("href")).toBe("#verify");
    expect(a?.closest("p")?.textContent).toBe("‘본인 채널 인증’에서 팬꾹 링크를 만들면 다운로드할 수 있습니다.");
  });

  it("2026-10-16 옮김: 사진·이름·소개·팬덤 편집 칸이 없다(같은 탭의 다른 구역)", async () => {
    await render();
    expect(host.querySelector("input[type='file']")).toBeNull();
    expect(host.querySelector("input[type='text'], textarea")).toBeNull();
  });
});
