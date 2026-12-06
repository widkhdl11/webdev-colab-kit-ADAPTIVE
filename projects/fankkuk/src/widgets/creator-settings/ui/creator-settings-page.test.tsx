import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
// 차단 해제는 서버에 저장됐다고 답하고, 주소 창은 「저장됨」만 부르는 버튼 하나로 세운다 — 창이 닫힌 뒤 초점만 본다
vi.mock("@/features/creator-unblock/api/send-unblock", () => ({ sendUnblock: vi.fn(async () => ({ kind: "ok" })) }));
vi.mock("@/features/creator-address/ui/address-change-form", async () => {
  const { createElement } = await import("react");
  return {
    AddressChangeForm: ({ onSaved }: { onSaved: (label: string | null) => void }) =>
      createElement("button", { type: "button", "data-x": "save-address", onClick: () => onSaved("home") }, "저장 대역"),
  };
});

import { CREATOR_CHANNEL_CREATE_PATH, CREATOR_CHANNEL_VERIFY_PATH } from "@/shared/config/creator-paths";
import { CREATOR_SIGNATURE_LINK } from "@/entities/session/model/home-path";
import { useSingleOpen } from "@/shared/lib/single-open/single-open";
import { CreatorSettingsPage } from "./creator-settings-page";

// 계정 설정 /creator/settings — 2026-12-06 사용자 지시로 배치를 다시 짰다(UX 명세 docs/ux/pages/creator-settings.md).
// 접이식 묶음과 머리 부제를 없애고: 구역 1 「선물을 받으려면 먼저 해 주세요」(남은 일 타일) → 구역 2 「선물 받기」(줄 카드) → 구역 3 「로그인·보안」 → 맨 아래 「회원 탈퇴」 글자 버튼.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom 에는 <dialog>.showModal 이 없다 — 브라우저처럼 열린 상태로만 만든다
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
}
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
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
  window.location.hash = "";
});

type Props = ComponentProps<typeof CreatorSettingsPage>;
const fan = { blockId: "b1", fanNickname: "별빛", blockedAt: "2026-12-01T03:00:00+00:00" } as Props["blockedFans"][number];

function render(over: Partial<Props> = {}) {
  const props: Props = {
    address: { creatorId: "00000000-0000-4000-a000-000000000009", registered: false, label: null, updatedAt: null },
    sealingKeyPem: null,
    blockedFans: [],
    receiving: { resumeOn: null, birthday: null, anniversaries: [] },
    hardItems: null,
    today: { year: 2026, month: 12, day: 6 },
    signatureLink: { linked: false, linkedAt: null },
    channelTodo: { kind: "channel_verify", stage: "idle" },
    security: <div data-x="security">보안 줄</div>,
    // 탈퇴 칸 대역 — 비밀번호 칸 하나(닫으면 입력이 남지 않는지 본다)
    leave: (
      <div data-x="leave">
        <input type="password" aria-label="현재 비밀번호" />
      </div>
    ),
    ...over,
  };
  act(() => root.render(<CreatorSettingsPage {...props} />));
}

const done: Partial<Props> = {
  channelTodo: null,
  signatureLink: { linked: true, linkedAt: "2026-12-01T03:00:00+00:00" },
  address: { creatorId: "00000000-0000-4000-a000-000000000009", registered: true, label: "home", updatedAt: "2026-12-02T03:00:00+00:00" },
};

const todo = () => host.querySelector("[data-settings-todo]");
const tileKeys = () => [...host.querySelectorAll("[data-todo]")].map((t) => t.getAttribute("data-todo"));
const ROW = { "카카오톡 인증 알림": "signature", 주소: "address", "받기 설정": "receiving", "차단한 팬": "blocked" } as const;
const rowOf = (name: keyof typeof ROW) => {
  const row = host.querySelector<HTMLElement>(`[data-row='${ROW[name]}']`)!;
  expect(row.textContent!.startsWith(name)).toBe(true);
  return row;
};
const click = (el: Element | null | undefined) => act(() => (el as HTMLElement).click());
const button = (scope: ParentNode, text: string) => [...scope.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text));

describe("계정 설정 머리 — 제목만, 항목 이름 부제 없음", () => {
  it("제목은 「계정 설정」이고 그 아래 「·」로 이은 부제가 없다", () => {
    render();
    expect(host.querySelector("h1")?.textContent).toBe("계정 설정");
    expect(host.querySelector("header p")).toBeNull();
  });

  it("접이식 묶음(details)이 없다", () => {
    render();
    expect(host.querySelector("details")).toBeNull();
  });

  it("구역 제목은 화면 순서대로 선물을 받으려면 먼저 해 주세요 → 선물 받기 → 로그인·보안", () => {
    render();
    expect([...host.querySelectorAll("h2")].filter((h) => !h.closest("dialog")).map((h) => h.textContent)).toEqual(["선물을 받으려면 먼저 해 주세요", "선물 받기", "로그인·보안"]);
  });
});

describe("구역 1 — 아직 하지 않은 일", () => {
  it("셋 다 남으면 채널 인증 → 카카오톡 연결 → 주소 등록, 「3개 남음」, 채워진 버튼은 타일에만", () => {
    render();
    expect(tileKeys()).toEqual(["channel", "signature", "address"]);
    expect(todo()!.textContent).toContain("3개 남음");
    const filled = [...host.querySelectorAll(".btn:not(.btn--line):not(.btn--text)")];
    expect(filled).toHaveLength(3);
    for (const b of filled) expect(b.closest("[data-todo]")).not.toBeNull();
  });

  it("채널 인증 타일은 「내 팬꾹 설정 > 채널 인증」으로, 카카오톡 타일은 연결 화면으로 간다", () => {
    render();
    expect(host.querySelector("[data-todo='channel'] a")?.getAttribute("href")).toBe(CREATOR_CHANNEL_VERIFY_PATH);
    expect(host.querySelector("[data-todo='signature'] a")?.getAttribute("href")).toBe(CREATOR_SIGNATURE_LINK);
  });

  it("주소 등록 타일의 버튼은 지금의 주소 등록 창을 연다", () => {
    render();
    click(host.querySelector("[data-todo='address'] button"));
    expect(document.body.textContent).toContain("주소를 등록할까요?");
  });

  it("채널이 없으면 채널 타일 자리에 「내 팬꾹 만들기」(가입 단계로)", () => {
    render({ channelTodo: { kind: "channel_create" } });
    const t = host.querySelector("[data-todo='channel']")!;
    expect(t.querySelector("h3")?.textContent).toBe("내 팬꾹 만들기");
    expect(t.querySelector("a")?.getAttribute("href")).toBe(CREATOR_CHANNEL_CREATE_PATH);
  });

  it("확인 중인 채널 타일은 버튼 없이 「확인 중」만 있고 남은 개수에 세지 않는다", () => {
    render({ channelTodo: { kind: "channel_verify", stage: "waiting" } });
    const t = host.querySelector("[data-todo='channel']")!;
    expect(t.querySelector("a, button")).toBeNull();
    expect(t.textContent).toContain("확인 중");
    expect(todo()!.textContent).toContain("2개 남음");
  });

  it("남은 일이 없고 확인 중만 있으면 제목이 기다리는 일을 말하고 개수를 적지 않는다", () => {
    render({ ...done, channelTodo: { kind: "channel_verify", stage: "waiting" } });
    expect(todo()!.querySelector("h2")?.textContent).toBe("본인 채널 인증만 남았어요");
    expect(todo()!.textContent).not.toContain("남음");
  });

  it("신청 마감이면 채널 타일이 버튼 없이 남고 남은 개수에 세지 않는다(결정 fankkuk-20261206-18-d1)", () => {
    render({ channelTodo: { kind: "channel_locked" } });
    const t = host.querySelector("[data-todo=channel]")!;
    expect(t.querySelector("a, button")).toBeNull();
    expect(t.textContent).toContain("신청 마감");
    expect(t.textContent).toContain("1:1 문의");
    expect(todo()!.textContent).toContain("2개 남음");
  });

  it("남은 일이 신청 마감뿐이어도 구역이 사라지지 않고 제목이 선물을 못 받는 이유를 말한다", () => {
    render({ ...done, channelTodo: { kind: "channel_locked" } });
    expect(todo()!.querySelector("h2")?.textContent).toBe("채널 인증을 마쳐야 선물을 받을 수 있어요");
    expect(todo()!.textContent).not.toContain("남음");
  });

  it("끝난 일의 타일은 없다 — 하나 끝나면 둘만", () => {
    render({ channelTodo: null });
    expect(tileKeys()).toEqual(["signature", "address"]);
    expect(todo()!.textContent).toContain("2개 남음");
  });

  it("(25) 할 일이 모두 끝나면 제목까지 구역 전체가 없다", () => {
    render(done);
    expect(todo()).toBeNull();
    expect(host.textContent).not.toContain("선물을 받으려면 먼저 해 주세요");
    expect(host.querySelector("[data-todo]")).toBeNull();
  });
});

describe("구역 2 — 선물 받기 줄", () => {
  it("(24) 아무것도 열지 않아도 줄마다 지금 값이 보인다", () => {
    render({ ...done, blockedFans: [fan] });
    expect(rowOf("카카오톡 인증 알림").textContent).toContain("연결됨");
    expect(rowOf("주소").textContent).toContain("집");
    expect(rowOf("받기 설정").textContent).toContain("받는 중");
    expect(rowOf("차단한 팬").textContent).toContain("1명");
    expect(host.querySelector("[aria-expanded='true']")).toBeNull();
  });

  it("값이 없을 때: 연결 전 · 등록 전 · 없음 — 타일이 보이는 동안 줄에는 같은 버튼을 두지 않는다(2026-12-06 「추천대로」)", () => {
    render();
    expect(rowOf("카카오톡 인증 알림").textContent).toContain("연결 전");
    expect(rowOf("카카오톡 인증 알림").querySelector("a, button")).toBeNull();
    expect(rowOf("주소").textContent).toContain("등록 전");
    expect(rowOf("주소").querySelector("a, button")).toBeNull();
    expect(rowOf("차단한 팬").textContent).toContain("없음");
    // 버튼은 위 타일에 하나씩
    expect(host.querySelector("[data-todo='signature'] a")?.textContent).toBe("연결");
    expect(button(host.querySelector<HTMLElement>("[data-todo='address']")!, "주소 등록")).toBeTruthy();
  });

  it("연결됐고 등록됐으면 타일 없이 줄에 「다시 연결」 · 「주소 변경」", () => {
    render(done);
    expect(host.querySelector("[data-todo]")).toBeNull();
    const link = rowOf("카카오톡 인증 알림").querySelector("a");
    expect(link?.textContent).toBe("다시 연결");
    expect(link?.getAttribute("href")).toBe(CREATOR_SIGNATURE_LINK);
    expect(button(rowOf("주소"), "주소 변경")).toBeTruthy();
  });

  it("줄의 조작은 모두 선 버튼이다", () => {
    render({ ...done, blockedFans: [fan] });
    const card = host.querySelector("#address")!.parentElement!;
    for (const b of card.querySelectorAll("a, button")) expect(b.classList.contains("btn--line")).toBe(true);
  });

  it("(26) 차단한 팬이 0명이면 그 줄에 누를 수 있는 요소가 없다", () => {
    render();
    expect(rowOf("차단한 팬").querySelector("a, button, [tabindex], summary")).toBeNull();
  });

  it("차단한 팬이 1명 이상이면 「목록 보기」로 그 줄 아래에 목록이 열리고, 다시 누르면 닫힌다", () => {
    render({ blockedFans: [fan] });
    const row = rowOf("차단한 팬");
    const b = button(row, "목록 보기")!;
    click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(row.textContent).toContain("별빛");
    expect(row.querySelector("button[aria-label='별빛님 차단 해제']")).not.toBeNull();
    click(b);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(row.textContent).not.toContain("별빛");
  });

  it("받기 설정만 「설정 보기」로 그 줄 아래에 지금의 패널(선물 받기 · 받기 어려운 선물)이 열리고, 다시 누르면 닫힌다", () => {
    render();
    const row = rowOf("받기 설정");
    const b = button(row, "설정 보기")!;
    click(b);
    expect(row.querySelector("#recv")).not.toBeNull();
    expect(document.getElementById(b.getAttribute("aria-controls")!)).not.toBeNull();
    click(b);
    expect(row.querySelector("#recv")).toBeNull();
  });

  it("열리는 칸은 한 번에 하나 — 차단 목록을 열면 받기 설정이 닫힌다", () => {
    render({ blockedFans: [fan] });
    click(button(rowOf("받기 설정"), "설정 보기"));
    click(button(rowOf("차단한 팬"), "목록 보기"));
    expect(rowOf("받기 설정").querySelector("#recv")).toBeNull();
    expect(rowOf("차단한 팬").textContent).toContain("별빛");
  });

  it("카드 아래에 주소를 요청하지 않는다는 안내가 늘 보인다", () => {
    render(done);
    expect(host.textContent).toContain("팬꾹은 채팅·이메일·전화로 주소를 요청하지 않아요.");
  });

  it("받기 설정 칸에는 생일·기념일과 팬당 한도가 없다", () => {
    render();
    click(button(rowOf("받기 설정"), "설정 보기"));
    expect(host.querySelector("#days")).toBeNull();
    expect(host.textContent).not.toContain("생일");
    expect(host.querySelector("#recv-limit")).toBeNull();
  });
});

describe("구역 3 · 회원 탈퇴", () => {
  it("「로그인·보안」 카드 안에 보안 줄이 들어간다", () => {
    render();
    expect(host.querySelector("#security [data-x='security']")).not.toBeNull();
  });

  it("회원 탈퇴는 카드 밖 맨 아래 글자 버튼 — 누르면 그 자리에 열리고 다시 누르면 닫힌다", () => {
    render();
    const b = host.querySelector<HTMLButtonElement>("#leave > button")!;
    expect(b.textContent).toBe("회원 탈퇴");
    expect(b.classList.contains("btn--text")).toBe(true);
    expect(host.querySelector("[data-x='leave']")).toBeNull();
    click(b);
    expect(host.querySelector("#leave [data-x='leave']")).not.toBeNull();
    click(b);
    expect(host.querySelector("[data-x='leave']")).toBeNull();
  });

  it("(27) 회원 탈퇴를 열어 비밀번호를 적고 닫았다 다시 열면 입력이 남아 있지 않다", () => {
    render();
    const b = host.querySelector<HTMLButtonElement>("#leave > button")!;
    click(b);
    const input = host.querySelector<HTMLInputElement>("#leave input[type='password']")!;
    input.value = "secret-123";
    click(b);
    expect(host.querySelector("#leave input")).toBeNull();
    click(b);
    expect(host.querySelector<HTMLInputElement>("#leave input[type='password']")!.value).toBe("");
  });
});

describe("옛 주소 #이름", () => {
  it("#leave 로 오면 탈퇴 칸이 열린 채로 그린다(로그인이 끊겼다 돌아온 때)", () => {
    window.location.hash = "#leave";
    Element.prototype.scrollIntoView = vi.fn();
    render();
    expect(host.querySelector("#leave [data-x='leave']")).not.toBeNull();
  });

  it("#receiving 으로 오면 받기 설정이 열린다", () => {
    window.location.hash = "#receiving";
    Element.prototype.scrollIntoView = vi.fn();
    render();
    expect(host.querySelector("#recv")).not.toBeNull();
  });

  it("카카오톡 연결 화면이 돌아오는 #more 자리가 있다", () => {
    render();
    expect(host.querySelector("#more")).not.toBeNull();
  });
});

describe("#address — 처리할 일 「배송지 등록」·홈 한 줄이 여는 주소 (2026-12-06 리뷰)", () => {
  const scrolledTo = () => {
    const seen: Element[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      seen.push(this);
    });
    return seen;
  };

  it("등록 전에는 「주소 등록」 타일로 내려간다 — 줄에는 버튼이 없어 그 자리가 아니다", () => {
    window.location.hash = "#address";
    const seen = scrolledTo();
    render();
    const tile = host.querySelector("[data-todo='address']");
    expect(seen.length).toBeGreaterThan(0);
    for (const el of seen) expect(el).toBe(tile);
    expect(rowOf("주소").id).toBe("");
  });

  it("등록한 뒤에는 「주소」 줄(「주소 변경」이 있는 자리)로 내려간다", () => {
    window.location.hash = "#address";
    const seen = scrolledTo();
    render(done);
    expect(seen.length).toBeGreaterThan(0);
    for (const el of seen) expect(el).toBe(rowOf("주소"));
  });

  it("#blocked 로 오면 1명 이상이면 목록이 열리고, 0명이면 열 것 없이 그 줄만 보인다", () => {
    window.location.hash = "#blocked";
    scrolledTo();
    render({ blockedFans: [fan] });
    expect(rowOf("차단한 팬").querySelector("button[aria-label='별빛님 차단 해제']")).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    render();
    expect(rowOf("차단한 팬").querySelector("button")).toBeNull();
  });
});

/** 「로그인·보안」 줄 대역 — 앱 레이어가 넘기는 보안 줄처럼 화면이 넘긴 열림 상태를 쓴다 */
function FakeSecurity() {
  const { open, toggle } = useSingleOpen();
  return (
    <button type="button" data-x="pw" aria-expanded={open === "password"} onClick={() => toggle("password")}>
      비밀번호 변경
    </button>
  );
}

describe("한 번에 하나만 — 「로그인·보안」 줄의 칸도 같은 상태 (2026-12-06 리뷰)", () => {
  it("보안 줄 칸을 열면 받기 설정이 닫히고, 회원 탈퇴를 열면 보안 줄 칸이 닫힌다", () => {
    render({ security: <FakeSecurity /> });
    const pw = () => host.querySelector("[data-x='pw']")!;
    const recvBtn = () => rowOf("받기 설정").querySelector("button")!;
    click(recvBtn());
    expect(recvBtn().getAttribute("aria-expanded")).toBe("true");
    click(pw());
    expect(pw().getAttribute("aria-expanded")).toBe("true");
    expect(recvBtn().getAttribute("aria-expanded")).toBe("false");
    click(button(host.querySelector("#leave")!, "회원 탈퇴"));
    expect(host.querySelector("#leave [data-x='leave']")).not.toBeNull();
    expect(pw().getAttribute("aria-expanded")).toBe("false");
  });
});

describe("창을 닫은 뒤 초점 — 창을 연 버튼이 사라졌을 때 (2026-12-06 리뷰)", () => {
  it("타일에서 주소를 등록하면 타일이 사라지고 초점은 「주소」 줄의 「주소 변경」으로 간다", async () => {
    render({ sealingKeyPem: "PEM" });
    click(host.querySelector("[data-todo='address'] button"));
    await act(async () => {
      host.querySelector<HTMLElement>("[data-x='save-address']")!.click();
    });
    expect(host.querySelector("[data-todo='address']")).toBeNull();
    expect(document.activeElement).toBe(button(rowOf("주소"), "주소 변경"));
  });

  it("차단을 해제하면 다음 팬의 「차단 해제」로(맨 끝이었으면 그 앞 팬), 마지막 한 명이면 목록이 닫히고 「차단한 팬 — 없음」 줄로 간다", async () => {
    const fan2 = { ...fan, blockId: "b2", fanNickname: "달빛" };
    const fan3 = { ...fan, blockId: "b3", fanNickname: "해빛" };
    render({ blockedFans: [fan, fan2, fan3] });
    click(button(rowOf("차단한 팬"), "목록 보기"));
    const unblock = async (name: string) => {
      click(host.querySelector(`button[aria-label='${name}님 차단 해제']`));
      await act(async () => {
        button(host.querySelector("dialog")!, "차단 해제")!.click();
      });
    };
    const focused = (name: string) => host.querySelector(`button[aria-label='${name}님 차단 해제']`);
    await unblock("달빛"); // 가운데 → 다음 사람
    expect(document.activeElement).toBe(focused("해빛"));
    await unblock("해빛"); // 맨 끝 → 그 앞 사람
    expect(document.activeElement).toBe(focused("별빛"));
    await unblock("별빛"); // 마지막 한 명
    expect(rowOf("차단한 팬").textContent).toContain("없음");
    expect(rowOf("차단한 팬").querySelector("button")).toBeNull();
    expect(document.activeElement).toBe(rowOf("차단한 팬"));
  });
});
