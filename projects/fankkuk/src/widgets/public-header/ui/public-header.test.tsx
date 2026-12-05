import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PublicHeader } from "./public-header";

// 공개 소개 페이지 상단바(/fan-send · /pricing) — 메뉴는 모두 다른 페이지로 가고, 오른쪽 버튼만 로그인 여부로 바뀐다.
function draw(homeHref: string | null, current?: string) {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<PublicHeader homeHref={homeHref} current={current} />));
  const links = [...host.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
  act(() => root.unmount());
  return links;
}

describe("공개 소개 페이지 상단바", () => {
  it("손님에게는 로그인, 메뉴는 다른 페이지로", () => {
    expect(draw(null)).toEqual([
      ["팬꾹", "/"],
      ["팬꾹 소개", "/about"],
      ["크리에이터 찾기", "/creators"],
      ["요금 안내", "/pricing"],
      ["자주 묻는 질문", "/faq"],
      ["로그인", "/login"],
    ]);
  });

  it("로그인한 사람에게는 로그인 대신 내 홈", () => {
    const links = draw("/home");
    expect(links.at(-1)).toEqual(["내 홈", "/home"]);
    expect(links.some(([t]) => t === "로그인")).toBe(false);
  });

  it("지금 페이지 메뉴에만 현재 위치 표시", () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<PublicHeader homeHref={null} current="/pricing" />));
    const marked = [...host.querySelectorAll('a[aria-current="page"]')].map((a) => a.getAttribute("href"));
    act(() => root.unmount());
    expect(marked).toEqual(["/pricing"]);
  });
});
