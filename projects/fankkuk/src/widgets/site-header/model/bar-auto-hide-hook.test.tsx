// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BAR_HIDE_AFTER, BAR_STOP_MS, useBarAutoHide } from "./bar-auto-hide";

function Probe() {
  useBarAutoHide();
  return (
    <header className="site-header">
      <input aria-label="검색" />
      <div className="mobile-menu" hidden />
    </header>
  );
}

const root = document.documentElement;
const hidden = () => root.hasAttribute("data-bar-hidden");
function scrollTo(y: number) {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  window.dispatchEvent(new Event("scroll"));
}

describe("상단 바 숨김 훅", () => {
  let host: HTMLDivElement;
  let app: Root;
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    host = document.createElement("div");
    document.body.append(host);
    app = createRoot(host);
    act(() => app.render(<Probe />));
    scrollTo(0); // 첫 알림은 위치만 맞춘다
  });
  afterEach(() => {
    act(() => app.unmount());
    host.remove();
    root.removeAttribute("data-open");
    vi.useRealTimers();
  });

  it("내리면 숨기고, 멈추면 정한 시간 뒤 돌려놓는다", () => {
    scrollTo(BAR_HIDE_AFTER + 200);
    expect(hidden()).toBe(true);
    vi.advanceTimersByTime(BAR_STOP_MS - 1);
    expect(hidden()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hidden()).toBe(false);
  });

  it("올리면 바로 돌려놓는다", () => {
    scrollTo(BAR_HIDE_AFTER + 400);
    expect(hidden()).toBe(true);
    scrollTo(BAR_HIDE_AFTER + 300);
    expect(hidden()).toBe(false);
  });

  it("조금씩 천천히 올려도 쌓이면 돌려놓는다", () => {
    scrollTo(BAR_HIDE_AFTER + 400);
    expect(hidden()).toBe(true);
    for (let y = BAR_HIDE_AFTER + 398; y >= BAR_HIDE_AFTER + 390; y -= 2) scrollTo(y);
    expect(hidden()).toBe(false);
  });

  it("첫 스크롤 알림이 큰 내림이어도(위치 복원) 숨기지 않는다", () => {
    act(() => app.unmount());
    app = createRoot(host);
    act(() => app.render(<Probe />));
    scrollTo(BAR_HIDE_AFTER + 900);
    expect(hidden()).toBe(false);
  });

  it("휴대폰 메뉴가 열려 있으면 내려도 숨기지 않는다", () => {
    host.querySelector(".mobile-menu")!.removeAttribute("hidden");
    scrollTo(BAR_HIDE_AFTER + 200);
    expect(hidden()).toBe(false);
  });

  it("로그인 뒤 서랍이 열려 있으면 내려도 숨기지 않는다", () => {
    root.setAttribute("data-open", "1");
    scrollTo(BAR_HIDE_AFTER + 200);
    expect(hidden()).toBe(false);
  });

  it("바 안에 초점이 있으면 숨기지 않고, 숨은 뒤 초점이 들어오면 돌려놓는다", () => {
    scrollTo(BAR_HIDE_AFTER + 200);
    expect(hidden()).toBe(true);
    act(() => host.querySelector("input")!.focus());
    expect(hidden()).toBe(false);
    scrollTo(BAR_HIDE_AFTER + 500);
    expect(hidden()).toBe(false);
  });

  it("떼어 내면 표시를 지운다", () => {
    scrollTo(BAR_HIDE_AFTER + 200);
    expect(hidden()).toBe(true);
    act(() => app.unmount());
    expect(hidden()).toBe(false);
    app = createRoot(host);
  });
});
