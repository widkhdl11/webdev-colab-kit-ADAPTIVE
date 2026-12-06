import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
const sendNotify = vi.fn();
vi.mock("@/features/creator-settings-save/api/send-creator-settings", () => ({ sendCreatorNotify: (...args: unknown[]) => sendNotify(...args) }));

import type { MyVerification, MyVerificationState } from "@/entities/creator/model/creator-verification";
import { CREATOR_SETTINGS } from "@/entities/session/model/home-path";
import { VerificationPanel } from "@/features/creator-verify/ui/verification-panel";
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

/** 인증 완료 한 줄의 「보기」(2026-12-06 v4 — 인증 전에는 안내 판이 펼친 채라 이 버튼이 없다) */
const verifyToggle = () => host.querySelector<HTMLButtonElement>("#verify > p button[aria-expanded]");

/** 프로필 수정 「채널」 탭에 끼우는 본인 채널 인증 — 안쪽 안내를 보는 시험이라 완료 한 줄은 「보기」로 펼친다(open=false 면 처음 모습 그대로) */
function renderChannel(state: MyVerificationState = unverified, rows: MyVerification[] = [], open = true) {
  act(() => {
    root.render(<CreatorChannelOwnerRow verification={{ state, rows, apiPlatforms: [], loginId: "qa_c1029a" }} />);
  });
  const t = verifyToggle();
  if (open && t && t.getAttribute("aria-expanded") === "false") act(() => t.click());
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

describe("프로필 수정 「채널」 탭 구역 — 본인 채널 인증", () => {
  it("INV-V17: 본인 채널 인증 — 채널 인증 전이면 「채널 인증 전」 뱃지, 그 줄 아래에 ① 팬꾹 링크 만들기가 늘 펼쳐져 있고 ②·요청은 링크를 만든 뒤에", () => {
    renderChannel();
    const verify = host.querySelector("#verify")!;
    expect(verify.textContent).toContain("채널 인증 전");
    expect(verify.textContent).toContain("팬꾹 링크를 만들어 주세요");
    expect(verify.textContent).not.toContain("채널 주소를 입력해 주세요");
    expect(verify.textContent).not.toContain("활동 채널 주소");
    expect(buttonByText("채널 인증 요청")).toBeUndefined();
    renderChannel({ ...baseState, handle: "haru" });
    expect(host.querySelector("#verify")!.textContent).toContain("활동 채널에 팬꾹 링크 올리기");
    expect(buttonByText("채널 인증 요청")?.getAttribute("aria-disabled")).toBe("true");
  });

  it("INV-V2: 채널 확인 안내는 1 링크 올리기 → 2 채널 주소 → 3 팬꾹 확인 및 승인 → 요청 버튼 순서, 예시 그림은 하나(플랫폼 탭 없음)", () => {
    renderChannel({ ...baseState, handle: "haru" });
    const verify = host.querySelector("#verify")!;
    const steps = [...verify.querySelectorAll("h3")].map((h) => h.textContent?.replace(/^\d/, "").trim());
    expect(steps).toEqual(["활동 채널에 팬꾹 링크 올리기", "링크를 올린 채널 주소 입력하기", "팬꾹 확인 및 승인"]);
    const step3 = verify.querySelectorAll("h3")[2]!.closest("section")!;
    const request = buttonByText("채널 인증 요청")!;
    // 요청 버튼은 3단계 뒤(문서 순서)
    expect(step3.compareDocumentPosition(request) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(step3.contains(request)).toBe(false);
    const imgs = [...verify.querySelectorAll("img")].filter((i) => !i.closest("dialog"));
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.getAttribute("alt")).toBe("채널 소개 또는 정보의 링크 중 한 곳에 팬꾹 링크를 등록한 예시");
    expect(verify.querySelector('[role="tab"], [role="tablist"]')).toBeNull();
    // 내 팬꾹 링크는 로그인한 크리에이터의 것 — 그림 속 가상 주소(sample)가 아니다
    expect(verify.textContent).toContain("fankkuk.com/haru");
    expect(verify.textContent).not.toContain("fankkuk.com/sample");
  });

  it("INV-V2: 채널 주소 칸에 팬꾹 주소를 넣으면 칸을 떠난 뒤 전용 오류가 보이고 요청이 막히며, 맞는 주소로 고치면 오류가 사라진다", () => {
    renderChannel({ ...baseState, handle: "haru" });
    const input = host.querySelector<HTMLInputElement>("#verify input[inputmode='url']")!;
    const setValue = (v: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const blur = () => act(() => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    const errText = () => (input.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    const FANKKUK = "팬꾹 주소가 아니라, 활동 중인 채널의 주소를 입력해 주세요.";

    // 처음 — 빈 칸, 오류 없음, 버튼 꺼짐
    expect(input.value).toBe("");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(host.textContent).not.toContain(FANKKUK);
    expect(buttonByText("채널 인증 요청")?.getAttribute("aria-disabled")).toBe("true");

    // 입력하는 중에는 아직 숨긴다
    setValue("https://fankkuk.com/sample");
    expect(host.textContent).not.toContain(FANKKUK);
    // 칸을 떠나면 보인다 — 입력칸과 연결되고 버튼은 꺼진 채
    blur();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(errText()).toContain(FANKKUK);
    expect(buttonByText("채널 인증 요청")?.getAttribute("aria-disabled")).toBe("true");

    // 고치는 동안 다시 판별 — 맞는 채널 주소면 오류가 사라지고 버튼이 켜진다
    setValue("https://www.youtube.com/@haru");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(host.textContent).not.toContain(FANKKUK);
    expect(buttonByText("채널 인증 요청")?.getAttribute("aria-disabled")).toBe("false");

    // 다른 도메인에 fankkuk.com 이 들어 있어도 팬꾹 주소 오류가 아니다(기존 문구)
    setValue("https://fankkuk.com.example.org/sample");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(host.textContent).not.toContain(FANKKUK);
    expect(errText()).toContain("지원하지 않는 플랫폼입니다.");

    // 칸을 비우면 처음처럼 — 새 주소를 치는 중간에는 다시 숨기고, 칸을 떠나면 다시 판별한다
    setValue("");
    setValue("https://fankkuk.com/x");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(host.textContent).not.toContain(FANKKUK);
    blur();
    expect(errText()).toContain(FANKKUK);
  });

  it("INV-V22: 채널 인증 전·확인 중이면 안내에 「선물을 받을 수 있는」 조건이 있다 — 인증 완료면 없다(2026-12-04 사용자 「인증을 해야 선물을 받을 수 있다는 문구도 빠졌는데」)", () => {
    renderChannel({ ...baseState, handle: "haru" });
    expect(host.querySelector("#verify")!.textContent).toContain("인증을 마쳐야 선물을 받을 수 있습니다.");
    renderChannel({ ...baseState, handle: "haru" }, [
      { id: "v1", platform: "youtube", channelUrl: "https://www.youtube.com/@haru", linkHandle: "haru", method: "link", status: "posted", issuedAt: "2026-12-04T03:00:00Z", reasonCode: null, remainingCount: 2 },
    ]);
    const waiting = host.querySelector("#verify")!.textContent;
    expect(waiting).toContain("채널 인증 요청을 보냈습니다");
    expect(waiting).toContain("운영자가 채널을 확인하면 채널 인증이 완료되고, 그때부터 선물을 받을 수 있습니다.");
    renderChannel({ ...baseState, handle: "haru", verified: true, channelUrl: "https://www.youtube.com/@haru", verifiedAt: "2026-11-02T03:00:00Z", nextRecheckAt: "2027-01-31T03:00:00Z" });
    expect(host.querySelector("#verify")!.textContent).not.toContain("선물을 받을 수");
  });

  it("INV-V20: 확인됐으면 「채널 인증이 완료되었습니다」·다음 재확인 날, 「채널 변경」을 누르면 같은 ①② 칸이 펼쳐진다", () => {
    renderChannel({
      ...baseState,
      handle: "haru",
      verified: true,
      channelUrl: "https://www.youtube.com/@honeypot",
      verifiedAt: "2026-11-02T03:00:00Z",
      nextRecheckAt: "2027-01-31T03:00:00Z",
    });
    const verify = host.querySelector("#verify")!;
    expect(verify.textContent).toContain("채널 인증 완료");
    expect(verify.textContent).toContain("채널 인증이 완료되었습니다 · 2026.11.02");
    expect(verify.textContent).toContain("다음 재확인 2027.01.31");
    expect(verify.textContent).not.toContain("팬꾹 링크 올리기");
    const btn = buttonByText("채널 변경")!;
    act(() => btn.click());
    const panel = document.getElementById(btn.getAttribute("aria-controls")!)!;
    expect(verify.contains(panel)).toBe(true);
    expect(panel.textContent).toContain("링크를 올린 채널 주소 입력하기");
  });

  it("INV-U14 (S14e, 실패경로): 팬꾹 링크 칸에 로그인 아이디와 같은 값(대소문자만 다름)을 넣으면 서버에 묻지 않고 「로그인 아이디와 다르게 정해 주세요.」", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ result: "available" })));
    vi.stubGlobal("fetch", fetchSpy);
    try {
      renderChannel();
      const input = host.querySelector<HTMLInputElement>("#verify input[placeholder='haru']")!;
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      act(() => {
        setValue.call(input, "QA_C1029A");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        vi.advanceTimersByTime(1000);
        await Promise.resolve();
      });
      // 칸 아래 안내 칸 하나만 본다 — 칸 아래 고정 안내(「로그인 아이디와 다르게 정해 주세요. 만든 뒤…」)가 같은 문장으로 시작해서 카드 전체로 보면 늘 통과한다
      const lineBox = host.querySelector(`[id="${input.getAttribute("aria-describedby")!.split(" ")[0]}"]`)!;
      expect(lineBox.id.endsWith("-link-line")).toBe(true);
      expect(lineBox.textContent).toContain("로그인 아이디와 다르게 정해 주세요.");
      expect(lineBox.textContent).not.toContain("쓸 수 있어요.");
      expect(host.querySelector<HTMLButtonElement>("#verify button.btn")?.textContent).toBe("만들기");
      expect([...host.querySelectorAll("#verify button")].find((b) => b.textContent === "만들기")?.getAttribute("aria-disabled")).toBe("true");
      expect(fetchSpy).not.toHaveBeenCalled();
      // 다른 값이면 서버에 묻는다 — 위 단언이 「아무 값도 묻지 않음」으로 통과하지 않게
      act(() => {
        setValue.call(input, "qalink1029");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        vi.advanceTimersByTime(1000);
        await Promise.resolve();
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("INV-V20: 유예 중이면 「링크 확인 필요」·유예 끝 날·「채널 인증 재요청」 — 남은 요청 횟수는 없다(INV-V15)", () => {
    // 시계를 유예 끝 날 앞으로 고정한다 — 고정하지 않으면 11-16 이 지난 날부터 「유예 끝남」 문구가 나와 실패한다(2026-11-17)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-14T00:00:00Z"));
    try {
      renderChannel({ ...baseState, handle: "haru", verified: true, graceUntil: "2026-11-16T03:00:00Z" });
      const verify = host.querySelector("#verify")!;
      expect(verify.textContent).toContain("링크 확인 필요");
      expect(verify.textContent).toContain("활동 중인 채널에서 팬꾹 링크를 찾지 못했어요. 11월 16일까지 다시 올려 주세요");
      expect(buttonByText("채널 인증 재요청")).toBeDefined();
      expect(verify.textContent).not.toMatch(/남은|[0-9]+ *(번|회)/);
    } finally {
      vi.useRealTimers();
    }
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
    expect(must.textContent).toContain("승인 요청 · 추적 장치 발견 · 선물 수령 여부 확인 · 반송 주소 확인");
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

describe("본인 채널 인증 — 완료면 한 줄, 아니면 펼친 안내 판 (2026-12-06 v4, UX 명세 creator-profile 「v4」, design-rules 58절)", () => {
  const waitingRow: MyVerification = { id: "v1", platform: "youtube", channelUrl: "https://www.youtube.com/@haru", linkHandle: "haru", method: "link", status: "posted", issuedAt: "2026-12-04T03:00:00Z", reasonCode: null, remainingCount: 2 };
  const verifiedState: MyVerificationState = { ...baseState, handle: "haru", verified: true, channelUrl: "https://www.youtube.com/@haru", verifiedAt: "2026-11-02T03:00:00Z", nextRecheckAt: "2027-01-31T03:00:00Z" };

  it("INV-V17: 인증 전이면 처음부터 펼쳐져 있다 — 제목 「본인 채널 인증」 옆에 지금 상태 「채널 인증 전」, 안내 단계가 바로 보이고 여닫는 버튼이 없다", () => {
    renderChannel({ ...baseState, handle: "haru" }, [], false);
    const head = host.querySelector("section h2")!;
    expect(head.textContent?.trim()).toBe("본인 채널 인증");
    expect(head.parentElement!.textContent).toBe("본인 채널 인증채널 인증 전");
    expect(verifyToggle()).toBeNull();
    expect(host.querySelector("#verify")!.textContent).toContain("활동 채널에 팬꾹 링크 올리기");
  });

  it("INV-V17·INV-V20: 할 일이 남았거나 기다리는 상태(인증 전·링크 없음·확인 중)는 펼친 판에 상태 뱃지, 완료만 한 줄 「✓ 본인 채널 인증 완료 · 보기」", () => {
    renderChannel(unverified, [], false);
    expect(verifyToggle()).toBeNull();
    expect(host.querySelector("section h2")!.parentElement!.textContent).toBe("본인 채널 인증채널 인증 전");
    renderChannel({ ...baseState, handle: "haru" }, [waitingRow], false);
    expect(verifyToggle()).toBeNull();
    expect(host.querySelector("section h2")!.parentElement!.textContent).toBe("본인 채널 인증확인 중");
    act(() => root.unmount());
    root = createRoot(host);
    renderChannel(verifiedState, [], false);
    expect(host.querySelector("#verify > p")!.textContent).toBe("✓본인 채널 인증 완료보기");
    expect(verifyToggle()?.getAttribute("aria-expanded")).toBe("false");
    expect(host.textContent).not.toContain("채널 인증이 완료되었습니다");
  });

  it("완료 한 줄을 펼쳐도 제목·상태를 다시 두지 않는다 — 제목 h2 하나, 상태 글자 한 번", () => {
    renderChannel(verifiedState);
    expect(verifyToggle()?.textContent).toBe("닫기");
    expect([...host.querySelectorAll("section h2")].filter((h) => !h.closest("dialog"))).toHaveLength(1);
    expect(host.querySelector("#verify")!.textContent!.split("채널 인증 완료").length - 1).toBe(1);
  });

  it("같은 화면에서 #verify 링크를 눌러 주소가 바뀌면(공지 이미지 안내 링크) 완료 한 줄도 펼친다", () => {
    renderChannel(verifiedState, [], false);
    expect(verifyToggle()?.getAttribute("aria-expanded")).toBe("false");
    try {
      act(() => {
        window.history.replaceState(null, "", "/creator/profile?tab=channel#verify");
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
      expect(verifyToggle()?.getAttribute("aria-expanded")).toBe("true");
      expect(host.querySelector("#verify")!.textContent).toContain("채널 인증이 완료되었습니다");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("주소가 #verify 면 펼친 채 연다(옛 안내 링크) — 인증 전이면 안내 판이 이미 펼쳐져 있다", () => {
    window.history.replaceState(null, "", "/creator/profile?tab=channel#verify");
    try {
      renderChannel(verifiedState, [], false);
      expect(verifyToggle()?.getAttribute("aria-expanded")).toBe("true");
      act(() => root.unmount());
      root = createRoot(host);
      renderChannel({ ...baseState, handle: "haru" }, [], false);
      expect(host.querySelector("#verify")!.textContent).toContain("활동 채널에 팬꾹 링크 올리기");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
});

// 2026-12-06 사용자 「프로필 수정 전체 디자인이 바뀌었기 때문에 인증 탭의 본인 채널 인증 카드도 디자인을 바꿔야 함」 — 시안 profile-edit-v4-20261206 .verify-box,
// design-rules 58절(복사는 밑줄 글자). 프로필 수정 채널 탭(nameless)에서만 바뀌고, 다른 자리(가입·옛 판)는 그대로다
describe("채널 탭 인증 전 판 — v4 모양(안내 한 줄 · 닉네임 상자 없음 · 밑줄 복사)", () => {
  const before = { ...baseState, handle: "haru" };
  it("INV-V22: 채널 탭에서는 제목 아래 안내가 「인증을 마쳐야 선물을 받을 수 있습니다.」 한 줄 · 닉네임 상자 없음 · 링크 복사는 밑줄 글자 버튼", () => {
    renderChannel(before);
    const v = host.querySelector("#verify")!;
    expect(v.textContent).toContain("인증을 마쳐야 선물을 받을 수 있습니다.");
    expect(v.textContent).not.toContain("주로 활동하는 채널 한 곳에");
    expect(v.textContent).not.toContain("닉네임");
    const copy = v.querySelector<HTMLButtonElement>('button[aria-label="팬꾹 링크 복사"]')!;
    expect(copy.className).toContain("btn--text");
    expect(copy.className).not.toContain("btn--line");
  });
  it("INV-V22 (실패경로): 채널 탭이 아닌 판(nameless 아님)은 안내 세 줄 · 닉네임 상자 · 테두리 복사 버튼 그대로", () => {
    act(() => root.render(<VerificationPanel variant="account" state={before} rows={[]} loginId="qa_c1029a" />));
    expect(host.textContent).toContain("주로 활동하는 채널 한 곳에 팬꾹 링크를 올려 주세요.");
    expect(host.textContent).toContain("인증을 마쳐야 선물을 받을 수 있습니다.");
    expect(host.textContent).toContain("닉네임");
    expect(host.querySelector<HTMLButtonElement>('button[aria-label="팬꾹 링크 복사"]')!.className).toContain("btn--line");
  });
});
