import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
const sendNotify = vi.fn();
vi.mock("@/features/creator-settings-save/api/send-creator-settings", () => ({ sendCreatorNotify: (...args: unknown[]) => sendNotify(...args) }));

import type { MyVerification, MyVerificationState } from "@/entities/creator/model/creator-verification";
import { CREATOR_SETTINGS } from "@/entities/session/model/home-path";
import { CreatorAccountPage, CreatorChannelOwnerRow, CreatorLeaveBody, CreatorSecurityRows } from "@/widgets/creator-account/ui/creator-account-page";
import { SingleOpenProvider } from "@/shared/lib/single-open/single-open";

// 2026-11-13 재분류(UX 명세 creator-profile): /creator/account 는 「알림 설정」 — 알림 묶음만.
// 보안(비밀번호·휴대폰)·회원 탈퇴는 계정 설정(/creator/settings, 같은 날 「계정」 탭을 없애며 옮김 — 2026-12-06부터 「로그인·보안」 카드와 맨 아래 「회원 탈퇴」), 본인 채널 인증은 프로필 수정 「채널」 탭에
// 끼우는 구역 부품이다 — 구역 안 동작은 그대로라 같은 시험을 부품에 건다. 화면 배치는 creator-settings-page.test 가 본다.
// (옛 설명) 계정 설정(크리에이터) /creator/account — 정돈 4파트(design-rules 27절, 카드 d115, 시안 pilot-2026-10-22/creator-account.html).
// 카드 셋 대신 묶음 둘: 보안 → 알림 → 상세 설정 안내 줄 → 회원 탈퇴(맨 끝). 동작(펼치는 칸·즉시 저장·실패 시 되돌림)은 그대로.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const baseState: MyVerificationState = {
  creatorId: "c1",
  name: "하루",
  channelTitle: "하루의 놀이터",
  verified: false,
  platform: null,
  channelUrl: null,
  verifiedAt: null,
  operatorOnly: false,
  handle: null,
  nextRecheckAt: null,
  graceUntil: null,
  recheckRequestedAt: null,
};
const unverified = baseState;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  sendNotify.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** 알림 설정 화면(/creator/account) */
function render() {
  act(() => {
    root.render(<CreatorAccountPage notify={{ kakao: true, email: false, instant: false }} />);
  });
}

/** 계정 설정의 「로그인·보안」 카드 · 맨 아래 「회원 탈퇴」 자리에 끼우는 부품 */
function renderSettingsParts() {
  act(() => {
    root.render(
      <div>
        <CreatorSecurityRows phoneMasked="010-****-9999" />
        <CreatorLeaveBody />
      </div>,
    );
  });
}

/** 「채널 인증」 탭에 끼우는 본인 채널 인증 카드 — 상태별 안쪽은 tests/channel-verify-card-ui.test.tsx 가 본다 */
function renderChannel(state: MyVerificationState = unverified, rows: MyVerification[] = []) {
  act(() => {
    root.render(<CreatorChannelOwnerRow verification={{ state, rows, apiPlatforms: [], loginId: "qa_c1029a" }} />);
  });
}

const page = () => host.firstElementChild as HTMLElement;
const sectionTitles = () => [...host.querySelectorAll("section")].map((sec) => sec.querySelector("h2")?.textContent?.trim());
const buttonByText = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const switches = () => [...host.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
const flush = () => act(async () => { await Promise.resolve(); });

describe("알림 설정(옛 계정 설정) — 알림만 남는다 (2026-11-13 재분류)", () => {
  it("제목은 「알림 설정」, 묶음은 알림 하나 — 보안(비밀번호·휴대폰 번호)·본인 채널 인증·회원 탈퇴가 없다", () => {
    render();
    expect(host.querySelector("h1")?.textContent).toBe("알림 설정");
    expect(sectionTitles()).toEqual(["알림"]);
    const text = page().textContent ?? "";
    for (const gone of ["비밀번호", "휴대폰 번호", "본인 채널 인증", "회원 탈퇴", "탈퇴 안내"]) expect(text).not.toContain(gone);
    expect(host.querySelector("#verify")).toBeNull();
  });

  it("페이지 자식은 머리 → 알림 둘뿐 — 상세 설정 안내 줄을 두지 않는다(알림 설정은 알림만)", () => {
    render();
    const kids = [...page().children] as HTMLElement[];
    expect(kids).toHaveLength(2);
    expect(kids[0].tagName).toBe("HEADER");
    expect(kids[1].querySelector("h2")?.textContent?.trim()).toBe("알림");
    expect(host.querySelector(`a[href^="${CREATOR_SETTINGS}"]`)).toBeNull();
  });
});

describe("계정 설정 「보안」·「회원 탈퇴」 칸 안쪽 (2026-11-13 프로필 수정 「계정」 탭에서 옮김)", () => {
  it("보안 줄은 비밀번호 → 휴대폰 번호 둘뿐(본인 채널 인증은 채널 탭) — 제목·카드는 계정 설정 화면이 그린다", () => {
    renderSettingsParts();
    const security = host.querySelector("[data-ca-group='security']")!;
    const rows = [...security.children] as HTMLElement[];
    const keys = ["비밀번호", "휴대폰 번호"];
    expect(rows).toHaveLength(keys.length);
    rows.forEach((row, i) => expect(row.textContent!.startsWith(keys[i])).toBe(true));
    expect(rows[1].textContent).toContain("010-****-9999");
    expect(security.querySelector("h2, section")).toBeNull();
    expect(host.querySelector("#verify")).toBeNull();
  });

  it("비밀번호 「변경」을 누르면 그 줄 아래에 칸이 펼쳐진다", () => {
    renderSettingsParts();
    const btn = host.querySelector<HTMLButtonElement>("[data-ca-group='security'] button")!;
    expect(btn.textContent?.trim()).toBe("변경");
    act(() => btn.click());
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(btn.getAttribute("aria-controls")!)).not.toBeNull();
  });

  it("계정 설정 안에서는 화면이 넘긴 열림 상태를 쓴다 — 다른 칸(탈퇴)이 열려 있으면 둘 다 닫힌 채, 「변경」은 화면의 상태를 바꾼다", () => {
    const toggle = vi.fn();
    act(() => {
      root.render(
        <SingleOpenProvider value={{ open: "leave", toggle }}>
          <CreatorSecurityRows phoneMasked="010-****-9999" />
        </SingleOpenProvider>,
      );
    });
    const [pw, tel] = [...host.querySelectorAll<HTMLButtonElement>("[data-ca-group='security'] button")];
    expect(pw.getAttribute("aria-expanded")).toBe("false");
    expect(tel.getAttribute("aria-expanded")).toBe("false");
    act(() => tel.click());
    expect(toggle).toHaveBeenCalledWith("phone");
    act(() => {
      root.render(
        <SingleOpenProvider value={{ open: "password", toggle }}>
          <CreatorSecurityRows phoneMasked="010-****-9999" />
        </SingleOpenProvider>,
      );
    });
    expect(pw.getAttribute("aria-expanded")).toBe("true");
  });

  it("비밀번호 · 휴대폰 번호 칸은 한 번에 하나 — 다른 쪽을 누르면 바뀌고, 같은 쪽을 다시 누르면 닫힌다. 닫힌 칸은 없는 id 를 가리키지 않는다", () => {
    renderSettingsParts();
    const [pw, tel] = [...host.querySelectorAll<HTMLButtonElement>("[data-ca-group='security'] button")];
    expect(pw.getAttribute("aria-label")).toBe("비밀번호 변경");
    expect(tel.getAttribute("aria-label")).toBe("휴대폰 번호 변경");
    expect(pw.hasAttribute("aria-controls")).toBe(false);
    expect(tel.hasAttribute("aria-controls")).toBe(false);
    act(() => tel.click());
    expect(tel.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(tel.getAttribute("aria-controls")!)).not.toBeNull();
    act(() => pw.click());
    expect(pw.getAttribute("aria-expanded")).toBe("true");
    expect(tel.getAttribute("aria-expanded")).toBe("false");
    expect(tel.hasAttribute("aria-controls")).toBe(false);
    act(() => pw.click());
    expect(pw.getAttribute("aria-expanded")).toBe("false");
  });

  it("INV-A17: 회원 탈퇴 칸 안쪽은 본인 탈퇴 칸(현재 비밀번호·「탈퇴」) — 계정 설정 맨 아래 「회원 탈퇴」 글자 버튼이 옛 「탈퇴 안내」 버튼을 대신한다", () => {
    renderSettingsParts();
    const leave = host.querySelector("[data-ca-group='leave']")!;
    expect(leave.querySelector("a")).toBeNull();
    expect(leave.querySelector('input[type="password"]')).not.toBeNull();
    expect(leave.querySelector('form > div button[type="submit"]')?.textContent?.trim()).toBe("탈퇴");
    expect(leave.textContent).toContain("채널 정보");
  });

  it("본인 채널 인증 판은 공용 판 모양이고 제목은 h2 하나", () => {
    act(() => root.render(<CreatorChannelOwnerRow verification={{ state: unverified, rows: [], apiPlatforms: [], loginId: "qa_c1029a" }} />));
    const channel = host.querySelector("section")!;
    // 닫힌 확인 창(dialog) 안의 제목은 판 제목이 아니다
    expect([...channel.querySelectorAll("h2")].filter((h) => !h.closest("dialog"))).toHaveLength(1);
    expect(channel.querySelector("h2")?.textContent?.trim()).toBe("본인 채널 인증");
  });
});

describe("알림 설정(크리에이터) — 알림", () => {
  it("스위치는 줄 전체가 버튼이다 — 이름·설명·막대가 버튼 안에 있다", () => {
    render();
    const [kakao, mail] = switches();
    const label = document.getElementById(kakao.getAttribute("aria-labelledby")!)!;
    expect(kakao.contains(label)).toBe(true);
    expect(label.textContent).toContain("카카오톡 알림");
    expect(label.textContent).toContain("필수 알림 외 소식을 알림톡으로 수신");
    expect(kakao.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(mail.getAttribute("aria-checked")).toBe("false");
  });

  it("스위치 이름 글자를 눌러도 토글되고 즉시 저장한다", async () => {
    sendNotify.mockResolvedValue({ kind: "ok" });
    render();
    const mail = switches()[1];
    const name = document.getElementById(mail.getAttribute("aria-labelledby")!)!.firstElementChild as HTMLElement;
    expect(name.textContent).toBe("이메일 알림");
    act(() => name.click());
    expect(mail.getAttribute("aria-checked")).toBe("true");
    expect(sendNotify).toHaveBeenCalledWith({ kakao: true, email: true, instant: false });
    await flush();
    expect(host.querySelector('[data-ca-group="notify"] [role="status"]')?.textContent).toBe("알림 설정이 저장되었습니다.");
  });

  it("저장에 실패하면 스위치가 저장된 값으로 되돌아가고 실패 문구가 알림 묶음 끝에 나온다", async () => {
    sendNotify.mockResolvedValue({ kind: "failed", message: "저장하지 못했어요." });
    render();
    const kakao = switches()[0];
    act(() => kakao.click());
    expect(kakao.getAttribute("aria-checked")).toBe("false");
    await flush();
    expect(kakao.getAttribute("aria-checked")).toBe("true");
    const notify = host.querySelectorAll("section")[0];
    const alert = notify.querySelector('[role="alert"]')!;
    expect(alert.textContent).toBe("저장하지 못했어요.");
  });

  it("저장하는 동안에는 다른 스위치를 눌러도 다시 보내지 않고 값도 바뀌지 않는다", async () => {
    let finish: (v: { kind: "ok" }) => void = () => {};
    sendNotify.mockReturnValue(new Promise((res) => { finish = res; }));
    render();
    const [kakao, mail] = switches();
    act(() => kakao.click());
    expect(sendNotify).toHaveBeenCalledTimes(1);
    expect(mail.getAttribute("aria-disabled")).toBe("true");
    act(() => mail.click());
    expect(sendNotify).toHaveBeenCalledTimes(1);
    expect(mail.getAttribute("aria-checked")).toBe("false");
    await act(async () => { finish({ kind: "ok" }); await Promise.resolve(); });
    expect(mail.getAttribute("aria-disabled")).toBe("false");
  });

  it("notify-settings: 셋째 스위치 「선물 소식 바로 받기」 — 누르면 즉시 셋 다 보내고, 실패하면 되돌린다", async () => {
    sendNotify.mockResolvedValue({ kind: "ok" });
    render();
    expect(switches()).toHaveLength(3);
    const instant = switches()[2]!;
    const label = document.getElementById(instant.getAttribute("aria-labelledby")!)!;
    expect(label.firstElementChild?.textContent).toBe("선물 소식 바로 받기");
    expect(label.lastElementChild?.textContent).toBe("끄면 하루 한 번 오후 7시에 모아서 보냅니다");
    expect(instant.getAttribute("aria-checked")).toBe("false");
    act(() => instant.click());
    expect(sendNotify).toHaveBeenCalledWith({ kakao: true, email: false, instant: true });
    await flush();
    expect(instant.getAttribute("aria-checked")).toBe("true");

    sendNotify.mockResolvedValue({ kind: "failed", message: "저장하지 못했어요." });
    act(() => instant.click());
    expect(instant.getAttribute("aria-checked")).toBe("false");
    await flush();
    expect(instant.getAttribute("aria-checked")).toBe("true");
  });

  it("필수 알림 안내는 알림 묶음 안에 제목 줄과 목록으로 늘 보이고, 결과 안내 자리는 스위치 카드 끝에 있다(2026-11-14 재디자인 — 안내는 카드 밖 아래)", () => {
    render();
    const notify = host.querySelectorAll("section")[0];
    const must = notify.querySelector("strong")!;
    expect(must.textContent).toContain("필수 알림:");
    expect(must.closest("details")).toBeNull();
    // 2026-12-10 알림 채널 정리 — 꼭 가는 알림 표(notifications INV-N6)에 팬꾹 주소 없이 보낸 상자·1:1 문의 답변이 크리에이터 몫으로 들어갔다
    expect(must.textContent).toContain("승인 요청 · 선물 수령 여부 확인 · 반송 주소 확인") // 2026-12-11 끌 수 없는 알림(notification-preferences INV-NP2);
    const rows = notify.querySelector("h2")!.nextElementSibling as HTMLElement;
    const last = rows.lastElementChild as HTMLElement;
    expect(last.querySelector('[role="status"]')).not.toBeNull();
    expect(last.querySelector('[role="alert"]')).not.toBeNull();
    // 결과 줄 바로 앞은 마지막 스위치, 필수 알림 안내는 스위치 카드 다음(같은 알림 묶음 안)
    expect(last.previousElementSibling?.querySelector('[role="switch"]')).not.toBeNull();
    expect(rows.contains(must)).toBe(false);
    expect(rows.nextElementSibling?.contains(must)).toBe(true);
  });
});

describe("본인 채널 인증 판 — 판 이름은 안쪽 h2 (2026-11-13 ui 리뷰)", () => {
  it("채널이 있든 없든 판(section)이 aria-labelledby 로 안쪽 h2 「본인 채널 인증」을 가리키고, h2 는 p·span 이 아닌 div 안에 있다", () => {
    for (const state of [unverified, { ...baseState, handle: "haru", verified: true }, { ...baseState, name: null }]) {
      renderChannel(state);
      const sec = host.querySelector("section")!;
      const h = document.getElementById(sec.getAttribute("aria-labelledby") ?? "");
      expect(h?.tagName).toBe("H2");
      expect(h?.textContent?.trim()).toBe("본인 채널 인증");
      expect(sec.contains(h)).toBe(true);
      expect(h!.closest("p, span")).toBeNull();
    }
  });
});

describe("채널 없는 크리에이터 (signup INV-U21 · UX 명세 「가입 밖에서 바뀌는 것」)", () => {
  it("INV-U21: 채널이 없으면 본인 채널 인증 줄에 ①②(팬꾹 링크·채널 주소) 대신 「채널 만들기」 링크 하나", () => {
    renderChannel({ ...baseState, name: null });
    const row = host.querySelector("#verify")!;
    expect(row.textContent).toContain("본인 채널 인증");
    expect(row.textContent).toContain("내 팬꾹 만들기 전");
    expect([...row.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["내 팬꾹 만들기", "/signup/creator"]]);
    expect(row.querySelector("input")).toBeNull();
  });

  it("INV-U21 (실패경로): 채널이 있으면 지금 채널 확인 그대로 — 「채널 만들기」 링크가 없다", () => {
    renderChannel();
    expect(host.querySelector("#verify")?.textContent).not.toContain("내 팬꾹 만들기 전");
    expect([...host.querySelectorAll("#verify a")].map((a) => a.textContent)).not.toContain("내 팬꾹 만들기");
  });
});
