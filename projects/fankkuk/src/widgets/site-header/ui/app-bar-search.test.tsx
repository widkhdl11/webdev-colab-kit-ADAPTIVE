import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: () => {}, push }) }));

import { SUGGEST_CACHE_TTL_MS, SUGGEST_DEBOUNCE_MS, SUGGEST_LIMIT, type SuggestLine } from "@/entities/creator/model/creator-suggest";
import type { SuggestDirectoryFetcher, SuggestFetcher } from "../model/use-creator-suggest";
import { AppBarSearch } from "./app-bar-search";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 상단 바 검색칸 자동완성(스펙 sidebar-follow-autocomplete INV-CQ6·CQ7·CQ8, UX 명세 signed-in-shell 상태표).
// 읽기 함수만 시험용으로 바꾸고, 입력칸에 글자를 넣고 키를 눌러 화면에 보이는 것을 본다.

const line = (id: string, name: string, extra: Partial<SuggestLine> = {}): SuggestLine => ({
  id,
  name,
  href: `/creators/${id}`,
  photoUrl: null,
  faceTone: "var(--face-1)",
  alias: "",
  tags: [],
  platform: "",
  verified: false,
  ...extra,
});

let host: HTMLDivElement;
let root: Root;
/** directory = 검색칸 초점 때 받는 찾기 목록 전체(INV-CQ11). null 이면 받지 않는다 — 서버에 묻는 길만 보는 시험 */
function render(fetcher: SuggestFetcher, directory: SuggestDirectoryFetcher | null = null) {
  act(() => root.render(<AppBarSearch mobileOpen={false} onMobileClose={() => {}} fetcher={fetcher} directoryFetcher={directory} />));
}
const input = () => host.querySelector<HTMLInputElement>("#app-bar-q")!;
function type(text: string) {
  const el = input();
  act(() => {
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function key(k: string) {
  act(() => {
    input().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  });
}
async function settle(ms = SUGGEST_DEBOUNCE_MS) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
  });
}
const optionTexts = () => [...host.querySelectorAll('[role="option"]')].map((o) => o.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  push.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("INV-CQ6: 입력 지연 · 최소 글자 수", () => {
  it("INV-CQ6 (S6): 「하」 「하루」를 100ms 간격으로 치고 멈추면 마지막 입력 SUGGEST_DEBOUNCE_MS 뒤 한 번만 부른다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => []);
    render(fetcher);
    type("하");
    await settle(100);
    type("하루");
    await settle(SUGGEST_DEBOUNCE_MS - 1);
    expect(fetcher).not.toHaveBeenCalled();
    await settle(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]![0]).toBe("하루");
  });

  it("INV-CQ6 (S6): 한 글자도 부른다 / INV-CQ3 (S3b, 실패경로): 공백만이면 부르지 않고 목록이 없다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => []);
    render(fetcher);
    type("   ");
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
    expect(host.querySelector('[role="listbox"]')).toBeNull();
    type("달");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("INV-CQ6: 같은 검색어 · 화면을 떠날 때", () => {
  it("INV-CQ6 (실패경로): 앞뒤 공백만 더 치면(잘라 낸 검색어가 같으면) 다시 부르지 않고 결과도 그대로", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => [line("a", "하루")]);
    render(fetcher);
    type("하루");
    await settle();
    type("하루 ");
    await settle();
    type(" 하루\u3000");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(optionTexts()[0]).toContain("하루");
    expect(host.textContent).not.toContain("찾는 중입니다");
  });

  it("INV-CQ6 (실패경로): 지연 시간이 지나기 전에 검색칸이 사라지면 읽기를 부르지 않는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => []);
    render(fetcher);
    type("하루");
    act(() => root.render(<></>));
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("INV-CQ7: 늦게 온 응답은 버린다", () => {
  it("INV-CQ7 (S7, 실패경로): 「하루」 요청이 느리고 「달」 요청이 빠르면 「달」 결과만 보이고, 뒤늦은 「하루」 응답은 버려진다", async () => {
    let resolveHaru: (v: readonly SuggestLine[]) => void = () => {};
    const fetcher: SuggestFetcher = (q) =>
      q === "하루" ? new Promise((r) => (resolveHaru = r)) : Promise.resolve([line("d1", "달무리")]);
    render(fetcher);
    type("하루");
    await settle();
    type("달");
    await settle();
    expect(optionTexts()[0]).toContain("달무리");
    await act(async () => {
      resolveHaru([line("h1", "하루")]);
      await Promise.resolve();
    });
    expect(optionTexts().join("|")).not.toContain("하루");
    expect(optionTexts()[0]).toContain("달무리");
  });

  it("INV-CQ7: 기다리는 동안은 「찾는 중입니다」 — 앞 검색어의 결과를 남기지 않는다", async () => {
    const fetcher: SuggestFetcher = async (q) => [line("x", q === "하루" ? "하루" : "달무리")];
    render(fetcher);
    type("하루");
    await settle();
    expect(optionTexts()[0]).toContain("하루");
    type("달");
    expect(host.textContent).toContain("찾는 중입니다");
    expect(host.querySelector('[role="listbox"]')!.getAttribute("aria-busy")).toBe("true");
    expect(optionTexts()).toEqual([]);
  });
});

describe("INV-CQ10: 받은 결과로 바로 보여 주기", () => {
  it("INV-CQ10: 「하」 결과가 상한보다 적으면 「하루」는 기다리지 않고 그 안에서 거른 결과를 바로 보이고, 서버를 다시 부르지 않는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => [line("a", "하루"), line("b", "하늘"), line("c", "하양", { platform: "하루tv" })]);
    render(fetcher);
    type("하");
    await settle();
    type("하루");
    expect(host.textContent).not.toContain("찾는 중입니다");
    expect(optionTexts()).toEqual(["하루", "하양", "‘하루’ 검색"]);
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("INV-CQ10 (실패경로): 「하」 결과가 상한만큼이면 거르지 않고 「찾는 중」 뒤 서버에 다시 묻는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => Array.from({ length: SUGGEST_LIMIT }, (_, i) => line(`f${i}`, `하${i}`)));
    render(fetcher);
    type("하");
    await settle();
    type("하루");
    expect(host.textContent).toContain("찾는 중입니다");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]![0]).toBe("하루");
  });

  it("INV-CQ10: 「하루」→「달」→「하루」로 돌아오면 받아 둔 「하루」 결과를 바로 보이고 다시 부르지 않는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async (q) => [line(q, q === "하루" ? "하루" : "달무리")]);
    render(fetcher);
    type("하루");
    await settle();
    type("달");
    await settle();
    type("하루");
    expect(optionTexts()[0]).toContain("하루");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("INV-CQ10: 결과가 상한만큼 꽉 찬 검색어(좁힐 수 없는 결과)도 돌아오면 받아 둔 결과를 바로 보인다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async (q) =>
      q === "하" ? Array.from({ length: SUGGEST_LIMIT }, (_, i) => line(`f${i}`, `하${i}`)) : [line("d", "달무리")],
    );
    render(fetcher);
    type("하");
    await settle();
    type("달");
    await settle();
    type("하");
    expect(host.textContent).not.toContain("찾는 중입니다");
    expect(optionTexts()).toHaveLength(SUGGEST_LIMIT + 1);
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("INV-CQ10 (실패경로): 받아 둔 지 SUGGEST_CACHE_TTL_MS 가 지나면 쓰지 않고 다시 부른다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async (q) => [line(q, q === "하루" ? "하루" : "달무리")]);
    render(fetcher);
    type("하루");
    await settle();
    type("달");
    await settle(SUGGEST_CACHE_TTL_MS);
    type("하루");
    expect(host.textContent).toContain("찾는 중입니다");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("INV-CQ10 (실패경로): 읽기 실패는 기억하지 않는다 — 같은 검색어로 돌아오면 다시 부른다", async () => {
    let fail = true;
    const fetcher = vi.fn<SuggestFetcher>(async (q) => {
      if (q === "하루" && fail) throw new Error("x");
      return [line(q, q)];
    });
    render(fetcher);
    type("하루");
    await settle();
    fail = false;
    type("달");
    await settle();
    type("하루");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(optionTexts()[0]).toContain("하루");
  });
});

describe("INV-CQ11: 검색칸 초점 때 받아 둔 찾기 목록으로 바로 보여 주기", () => {
  const all = [line("a", "하루", { verified: true }), line("b", "달무리"), line("c", "하늘"), line("d", "새벽", { platform: "하루tv" })];
  const focus = () => act(() => input().focus());
  const blur = () => act(() => input().blur());

  it("INV-CQ11: 초점이 가면 글자를 치기 전에 목록을 한 번 받는다(자동완성 서버 호출은 없다)", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => []);
    const directory = vi.fn<SuggestDirectoryFetcher>(async () => ({ items: all, complete: true }));
    render(fetcher, directory);
    focus();
    await settle();
    expect(directory).toHaveBeenCalledTimes(1);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("INV-CQ11: 목록을 받은 뒤에는 첫 글자부터 「찾는 중」 없이 바로 받은 순서대로 보이고 서버를 부르지 않는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => []);
    render(fetcher, async () => ({ items: all, complete: true }));
    focus();
    await settle();
    type("하");
    expect(host.textContent).not.toContain("찾는 중입니다");
    expect(optionTexts()).toEqual(["하루", "하늘", "새벽", "‘하’ 검색"]);
    type("하루");
    expect(optionTexts()).toEqual(["하루", "새벽", "‘하루’ 검색"]);
    type("쿠키");
    expect(host.textContent).toContain("‘쿠키’에 맞는 크리에이터가 없습니다");
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("INV-CQ11: 목록이 오기 전에 친 글자는 「찾는 중」이었다가, 목록이 오면 서버 응답을 기다리지 않고 바로 결과로 바뀐다", async () => {
    let resolveDir: (v: { items: SuggestLine[]; complete: boolean }) => void = () => {};
    const fetcher = vi.fn<SuggestFetcher>(() => new Promise(() => {}));
    render(fetcher, () => new Promise((r) => (resolveDir = r)));
    type("하루");
    expect(host.textContent).toContain("찾는 중입니다");
    await act(async () => {
      resolveDir({ items: all, complete: true });
      await Promise.resolve();
    });
    expect(optionTexts()).toEqual(["하루", "새벽", "‘하루’ 검색"]);
  });

  it("INV-CQ11 (실패경로): 목록이 잘렸고(complete=false) 그 안에서 맞는 사람이 상한보다 적으면 서버에 묻는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => [line("z", "하루끝")]);
    render(fetcher, async () => ({ items: all, complete: false }));
    focus();
    await settle();
    type("하루");
    expect(host.textContent).toContain("찾는 중입니다");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(optionTexts()).toEqual(["하루끝", "‘하루’ 검색"]);
  });

  it("INV-CQ11 (실패경로): 목록 읽기가 실패하면 지금처럼 서버에 묻고, 다음 초점 때 다시 받는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(async () => [line("a", "하루")]);
    const directory = vi.fn<SuggestDirectoryFetcher>(async () => {
      throw new Error("down");
    });
    render(fetcher, directory);
    focus();
    await settle();
    type("하루");
    expect(host.textContent).toContain("찾는 중입니다");
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(directory).toHaveBeenCalledTimes(1); // 실패한 뒤 글자마다 다시 받지 않는다
    blur();
    focus();
    await settle();
    expect(directory).toHaveBeenCalledTimes(2);
  });

  it("INV-CQ11 (실패경로): 받은 지 SUGGEST_CACHE_TTL_MS 가 지난 목록은 쓰지 않고 다시 받는다", async () => {
    const fetcher = vi.fn<SuggestFetcher>(() => new Promise(() => {}));
    const directory = vi.fn<SuggestDirectoryFetcher>(async () => ({ items: all, complete: true }));
    render(fetcher, directory);
    focus();
    await settle();
    await settle(SUGGEST_CACHE_TTL_MS);
    directory.mockImplementation(() => new Promise(() => {}));
    type("하");
    expect(host.textContent).toContain("찾는 중입니다");
    expect(directory).toHaveBeenCalledTimes(2);
  });
});

describe("INV-CQ8: 읽기 실패와 결과 없음은 다르다", () => {
  it("INV-CQ8 (S8, 실패경로): 읽기 실패면 「맞는 크리에이터가 없습니다」를 쓰지 않고 「‘q’ 검색」 줄만 남는다", async () => {
    render(async () => {
      throw new Error("down");
    });
    type("하루");
    await settle();
    expect(host.textContent).not.toContain("없습니다");
    expect(optionTexts()).toEqual(["‘하루’ 검색"]);
  });

  it("INV-CQ8: 결과 없음이면 「‘q’에 맞는 크리에이터가 없습니다」 + 「‘q’ 검색」 줄", async () => {
    render(async () => []);
    type("쿠키몬스터");
    await settle();
    expect(host.textContent).toContain("‘쿠키몬스터’에 맞는 크리에이터가 없습니다");
    expect(optionTexts()).toEqual(["‘쿠키몬스터’ 검색"]);
  });
});

describe("결과 줄 · 키보드 (UX 명세 results · keyboard)", () => {
  const two = [line("a", "하루", { verified: true, tags: ["노래"] }), line("b", "하루달", { alias: "harudal" })];

  it("줄은 받은 순서 그대로, 맞은 글자는 굵게, 인증된 사람은 인증 표시(찾기 카드와 같은 표시), 마지막 줄은 「‘q’ 검색」", async () => {
    render(async () => two);
    type("하루");
    await settle();
    const opts = [...host.querySelectorAll('[role="option"]')];
    expect(opts.map((o) => o.querySelector(".ab-ac-name")?.textContent ?? o.textContent)).toEqual(["하루", "하루달", "‘하루’ 검색"]);
    expect(opts[0]!.querySelector(".ab-ac-name b")!.textContent).toBe("하루");
    expect(opts[0]!.querySelector('[role="img"][aria-label]')).not.toBeNull();
    expect(opts[1]!.querySelector('[role="img"][aria-label]')).toBeNull();
  });

  it("↓ 로 고르면 aria-activedescendant 가 그 줄을 가리키고, 끝에서 처음으로 돈다. Enter 는 고른 줄로 간다", async () => {
    render(async () => two);
    type("하루");
    await settle();
    key("ArrowDown");
    expect(input().getAttribute("aria-activedescendant")).toBe(host.querySelectorAll('[role="option"]')[0]!.id);
    key("ArrowDown");
    key("ArrowDown");
    expect(host.querySelector('[role="option"][aria-selected="true"]')!.textContent).toBe("‘하루’ 검색");
    key("ArrowDown");
    expect(host.querySelector('[role="option"][aria-selected="true"]')!.textContent).toContain("하루");
    key("ArrowUp");
    key("Enter");
    expect(push).toHaveBeenCalledWith(`/creators?q=${encodeURIComponent("하루")}`);
  });

  it("Esc 는 목록만 닫고 글자는 남긴다 — 고른 줄 없이 Enter 는 폼 그대로(/creators?q=)", async () => {
    render(async () => two);
    type("하루");
    await settle();
    expect(input().getAttribute("aria-expanded")).toBe("true");
    key("Escape");
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(input().value).toBe("하루");
    const form = host.querySelector("form")!;
    expect([form.getAttribute("action"), input().name]).toEqual(["/creators", "q"]);
  });
});
