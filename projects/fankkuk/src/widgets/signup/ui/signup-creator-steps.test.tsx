import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { SignupCreatorSteps } from "./signup-creator-steps";

// 크리에이터 3단계 서명 완료(kakao_done) — 계정이 생겨 로그인된 라우트(/signup/creator?step=3)에서 그린다(UX 명세 signup.md 2026-11-10).
// 머리글은 서버가 로그인 상태로 그리고, 가입 화면(/signup)을 다시 그리다 첫 화면으로 넘어가 4단계를 건너뛰는 일이 없다.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

describe("kakao_done (signup INV-U19)", () => {
  it("INV-U19 ①·INV-U22: 완료 상자 · 단계 막대 다섯 칸 중 1~3 완료(3 이 지금 단계, 「3/5 · 카카오톡 연결」) · 「다음」 하나가 4단계로 — 「이전」 없음", () => {
    act(() => root.render(<SignupCreatorSteps view="kakao-done" />));
    expect(host.textContent).toContain("카카오톡 인증 알림 연결이 완료되었습니다.");
    const steps = [...host.querySelectorAll("[aria-label='가입 단계'] li")];
    expect(steps.map((li) => li.textContent?.endsWith(" 완료"))).toEqual([true, true, true, false, false]);
    expect(steps[2]?.getAttribute("aria-current")).toBe("step");
    expect(host.querySelector("[aria-label='가입 단계'] p [aria-hidden=true]")?.textContent).toBe("3/5");
    expect(host.querySelector("[aria-label='가입 단계'] p b")?.textContent).toContain(" · 카카오톡 연결");
    const actions = [...host.querySelectorAll(".card a, .card button")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(actions).toEqual([["다음", "/signup/creator"]]);
  });
});

// 5단계 채널 만들기 (signup INV-U21 · UX 명세 「2026-11-11 크리에이터 4단계 채널 만들기」 · 시안 creator-channel-create-20261111)
// 2026-12-04: 채널 인증은 가입에서 빠졌다(시안 channel-verify-after-signup-20261204) — 만들면 바로 가입 완료.
const TAGS = [
  { id: "11111111-1111-4111-8111-000000000001", name: "유튜브" },
  { id: "11111111-1111-4111-8111-000000000002", name: "게임" },
];
const PANEL_TITLE = "본인 채널 인증";

describe("channel_new / channel_made (signup INV-U21)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("INV-U21 (channel_new): 채널이 없으면 제목 「채널 만들기」 · 닉네임 · 팬덤 이름 · 태그 · 「채널 만들기」 버튼 — 본인 채널 인증은 그리지 않는다. 단계 줄 5는 「채널 만들기」", () => {
    act(() => root.render(<SignupCreatorSteps channel={{ kind: "none", tagOptions: TAGS }} />));
    expect(host.querySelector(".card h2")?.textContent).toBe("내 팬꾹 만들기");
    const labels = [...host.querySelectorAll(".card label")].map((l) => l.textContent?.trim());
    expect(labels.slice(0, 2)).toEqual(["닉네임", "팬덤 이름 (선택)"]);
    expect([...host.querySelectorAll(".card button")].map((b) => b.textContent)).toEqual(expect.arrayContaining(["유튜브", "게임", "내 팬꾹 만들기", "가입 완료"]));
    expect(host.textContent).not.toContain(PANEL_TITLE);
    expect(host.querySelector("[aria-label='가입 단계'] [aria-current=step]")?.textContent).toContain("내 팬꾹 만들기");
    expect(host.querySelector("[aria-label='가입 단계'] p")?.textContent).toContain("마지막 단계");
    // 아래 버튼 줄은 그대로 — 「나중에 하기」 링크 + 꺼진 「가입 완료」
    expect(host.querySelector(".card a")?.textContent).toBe("나중에 하기");
  });

  it("INV-U21 (channel_made, 2026-12-04): 만든 뒤에는 초록 요약 줄 하나와 켜진 「가입 완료」(홈으로) — 본인 채널 인증·「나중에 하기」는 없다", () => {
    act(() => root.render(<SignupCreatorSteps channel={{ kind: "made", nickname: "꿀단지", fanName: "꿀벌단" }} />));
    const made = host.querySelector("[role=status]");
    expect(made?.querySelector("svg")).not.toBeNull();
    expect(made?.textContent).toBe("내 팬꾹을 만들었습니다꿀단지 · 꿀벌단");
    expect(host.textContent).not.toContain(PANEL_TITLE);
    expect(host.textContent).not.toContain("팬꾹 링크");
    expect(host.querySelector("input")).toBeNull();
    const actions = [...host.querySelectorAll(".card a, .card button")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-disabled")]);
    expect(actions).toEqual([["가입 완료", "/creator", null]]);
  });

  it("INV-U21 (channel_made): 팬덤 이름이 없으면 요약 줄에 닉네임만", () => {
    act(() => root.render(<SignupCreatorSteps channel={{ kind: "made", nickname: "꿀단지", fanName: null }} />));
    expect(host.querySelector("[role=status]")?.textContent).toBe("내 팬꾹을 만들었습니다꿀단지");
  });

  it("INV-U21 (실패경로): 빈 닉네임으로 「채널 만들기」를 누르면 서버에 보내지 않고 닉네임 칸 아래에 안내", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    act(() => root.render(<SignupCreatorSteps channel={{ kind: "none", tagOptions: TAGS }} />));
    const make = [...host.querySelectorAll("button")].find((b) => b.textContent === "내 팬꾹 만들기")!;
    await act(async () => make.click());
    const nick = host.querySelector<HTMLInputElement>("input[autocomplete=nickname]")!;
    expect(nick.getAttribute("aria-invalid")).toBe("true");
    const msg = document.getElementById(nick.getAttribute("aria-describedby")!.split(" ").at(-1)!);
    expect(msg?.textContent).toBe("닉네임은 1~12자로 입력해 주세요.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("INV-U21 (실패경로): 서버가 칸 오류(이미 쓰는 닉네임 409)를 주면 그 칸 아래에 서버 문구 — 본인 채널 인증으로 넘어가지 않는다", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/signup/check") return new Response(JSON.stringify({ result: "available" }), { status: 200 });
      return new Response(JSON.stringify({ field: "nickname", message: "이미 사용 중인 닉네임입니다." }), { status: 409 });
    });
    vi.stubGlobal("fetch", fetchMock);
    act(() => root.render(<SignupCreatorSteps channel={{ kind: "none", tagOptions: TAGS }} />));
    const nick = host.querySelector<HTMLInputElement>("input[autocomplete=nickname]")!;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(nick, "꿀단지");
      nick.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const chip = [...host.querySelectorAll("button")].find((b) => b.textContent === "유튜브")!;
    act(() => chip.click());
    const make = [...host.querySelectorAll("button")].find((b) => b.textContent === "내 팬꾹 만들기")!;
    await act(async () => {
      make.click();
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/creator/channel");
    expect(nick.getAttribute("aria-invalid")).toBe("true");
    expect(host.querySelector("[role=alert]")?.textContent).toBe("이미 사용 중인 닉네임입니다.");
    expect(host.textContent).not.toContain(PANEL_TITLE);
  });
});

// 4단계 배송지 등록 (signup INV-U22 · UX 명세 「2026-11-17 크리에이터 4단계 배송지 등록」)
const CREATOR_ID = "11111111-2222-4333-8444-555555555555";
const PEM = "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE\n-----END PUBLIC KEY-----";

describe("address_new (signup INV-U22)", () => {
  it("INV-U22 (S22): 주소가 없으면 4단계 「배송지 등록」 — 주소 입력 칸과 저장 버튼, 「다음」·「나중에 하기」·「이전」 없음, 단계 줄 다섯 칸", () => {
    act(() => root.render(<SignupCreatorSteps view="address" creatorId={CREATOR_ID} sealingKeyPem={PEM} />));
    expect(host.querySelector(".card h2")?.textContent).toBe("배송지 등록");
    const steps = [...host.querySelectorAll("[aria-label='가입 단계'] li")];
    expect(steps.map((li) => li.textContent?.replace(/ 완료$/, ""))).toEqual(["유형 선택", "정보 입력", "카카오톡 연결", "배송지 등록", "내 팬꾹 만들기"]);
    expect(host.querySelector("[aria-label='가입 단계'] [aria-current=step]")?.textContent).toContain("배송지 등록");
    expect(host.querySelector("[aria-label='가입 단계'] p")?.textContent).toContain("다음: 내 팬꾹 만들기");
    const texts = [...host.querySelectorAll(".card a, .card button")].map((b) => b.textContent ?? "");
    // 2026-11-30 사용자 지시: 가입 직후엔 카카오톡 없이 바로 저장되므로(INV-P22 ④) 노란 「카카오톡 서명」이 아니라 일반 「배송지 등록」
    expect(texts).toContain("배송지 등록");
    expect(texts.some((t) => t.includes("카카오톡 서명"))).toBe(false);
    for (const banned of ["다음", "나중에 하기", "이전", "취소"]) expect(texts).not.toContain(banned);
    expect(host.querySelector("form")).not.toBeNull();
  });

  it("INV-U22 (실패경로): 봉인 공개키가 없으면 입력 칸 대신 안내와 「나중에 하기」(크리에이터 홈) — 막힌 화면에 갇히지 않는다", () => {
    act(() => root.render(<SignupCreatorSteps view="address" creatorId={CREATOR_ID} sealingKeyPem={null} />));
    expect(host.querySelector("form")).toBeNull();
    const later = [...host.querySelectorAll(".card a")].find((a) => a.textContent === "나중에 하기");
    expect(later?.getAttribute("href")).toBe("/creator");
  });
});
