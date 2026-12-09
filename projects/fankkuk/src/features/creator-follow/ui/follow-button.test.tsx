import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FollowButton } from "./follow-button";

// 크리에이터 카드 아래 띠의 팔로우 갈래(variant="card") — 2026-10-18 사용자 「팔로우가 안 돼 있을 땐 팔로우 버튼만,
// 팔로우 상태에서만 선물 보내기와 팔로우 취소 버튼」. 카드 밖(row·profile) 버튼 모양·문구는 그대로.

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
const saveFollow = vi.fn();
vi.mock("../api/save-follow", () => ({ saveFollow: (...args: unknown[]) => saveFollow(...args) }));

const ID = "00000000-0000-4000-b000-000000000002";

function dom(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body;
}
/** 띠에 놓이는 버튼·링크(보이는 것만 — 저장 실패 알림·확인 창 제외) */
function cardButtons(host: Element) {
  return Array.from(host.querySelectorAll<HTMLElement>("[data-card-btn]"));
}

describe("카드 띠 팔로우 — 팔로우 상태별 버튼 구성", () => {
  it("팔로우 안 함: 「팔로우」 하나(주 버튼, 빈 하트 · 하늘 채움) — 선물 보내기 없음", () => {
    const host = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    const btns = cardButtons(host);
    expect(btns.map((b) => [b.textContent, b.dataset.cardBtn])).toEqual([["팔로우", "main"]]);
    const svg = btns[0]!.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("data-icon")).toBe("heart");
    expect(btns[0]!.hasAttribute("data-follow-cta")).toBe(true);
    expect(host.textContent).not.toContain("선물 보내기");
  });

  it("로그인 전: 「팔로우」 하나가 로그인으로 간다", () => {
    const host = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="login" receiverVerified />));
    const btns = cardButtons(host);
    expect(btns.length).toBe(1);
    expect(btns[0]!.tagName).toBe("A");
    expect(btns[0]!.getAttribute("href")).toBe("/login");
    expect(btns[0]!.textContent).toBe("팔로우");
    expect(btns[0]!.querySelector("svg[data-icon='heart']")).not.toBeNull();
    expect(btns[0]!.hasAttribute("data-follow-cta")).toBe(true);
  });

  it("팔로우 중: 왼쪽 「선물 보내기」(주, 선물 상자, 그 크리에이터를 고른 화면) · 오른쪽 「팔로우 취소」(보조, 하늘로 채운 하트 — A안)", () => {
    const host = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing variant="card" mode="save" receiverVerified />));
    const btns = cardButtons(host);
    // DOM 순서 = 보이는 순서 = 키보드 순서(2026-10-18 사용자 「선물하기 버튼이랑 취소버튼 순서 반대로」)
    expect(btns.map((b) => [b.textContent, b.dataset.cardBtn])).toEqual([
      ["선물 보내기", "main"],
      ["팔로우 취소", "sub"],
    ]);
    expect(btns[0]!.querySelector("svg[data-icon='gift']")?.getAttribute("aria-hidden")).toBe("true");
    expect(btns[0]!.getAttribute("href")).toBe(`/gifts/new?creator=${ID}`);
    expect(btns[1]!.querySelector("svg[data-icon='heart']")?.getAttribute("aria-hidden")).toBe("true");
    expect(btns[1]!.hasAttribute("data-following")).toBe(true);
    // 「팔로우 취소」는 늘 아이콘만(2026-10-18 「로그인 후 팔로우 취소는 아이콘만」) — 글자는 화면 낭독기용, 마우스를 올리면 title
    expect(btns[1]!.getAttribute("title")).toBe("팔로우 취소");
    expect(btns[1]!.querySelector(".sr-only")?.textContent).toBe("팔로우 취소");
    expect(btns[1]!.getAttribute("aria-label")).toBe("모모 팔로우 취소");
  });

  it("선물 보내기를 그리지 않을 때(canSend=false · 크리에이터끼리 선물이 닫힌 크리에이터 로그인): 팔로우 중은 「♥ 팔로우 중」 알약 하나 — 하트 칸만 남으면 띠가 비어 보인다(2026-12-09 사용자)", () => {
    const host = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing variant="card" mode="save" receiverVerified canSend={false} />));
    const btns = cardButtons(host);
    expect(btns.map((b) => [b.getAttribute("aria-label"), b.dataset.cardBtn, b.hasAttribute("data-following"), b.hasAttribute("data-following-pill")])).toEqual([["모모 팔로우 중", "main", true, true]]);
    // 글자는 보이게(숨김 글자 아님) — 이름과 같은 말, 누르면 풀린다는 것은 title
    expect(btns[0]!.textContent).toBe("팔로우 중");
    expect(btns[0]!.querySelector(".sr-only")).toBeNull();
    expect(btns[0]!.querySelector("svg[data-icon='heart']")).not.toBeNull();
    expect(btns[0]!.getAttribute("title")).toBe("팔로우 취소");
    expect(host.querySelector("a[href^='/gifts/new']")).toBeNull();
    // 띠에 버튼이 이것 하나 — 띠 폭만큼(data-solo, 2026-12-09 사용자 「팔로우 버튼을 띠 폭만큼」). 팔로우 전 「팔로우」도 같다
    expect(btns[0]!.hasAttribute("data-solo")).toBe(true);
    const notFollowing = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified canSend={false} />));
    expect(notFollowing.querySelector("[data-follow-cta]")!.hasAttribute("data-solo")).toBe(true);
    // 선물 버튼이 있는 카드(팬)의 「팔로우」는 작은 알약 그대로
    const fanNotFollowing = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    expect(fanNotFollowing.querySelector("[data-follow-cta]")!.hasAttribute("data-solo")).toBe(false);
    // 선물을 그릴 때(canSend=true)는 알약이 아니라 하트 칸 — 두 모양이 같이 나오지 않는다
    const withGift = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing variant="card" mode="save" receiverVerified />));
    expect(withGift.querySelector("[data-following-pill]")).toBeNull();
    expect(withGift.querySelectorAll("[data-following]")).toHaveLength(1);
  });

  it("카드 밖(row·profile)은 그대로 — 「팔로우」「팔로우 중」 글자, 아이콘·선물 보내기 없음", () => {
    for (const variant of ["row", "profile"] as const) {
      for (const following of [false, true]) {
        const host = dom(renderToStaticMarkup(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={following} variant={variant} mode="save" receiverVerified />));
        const btn = host.querySelector("button")!;
        expect(btn.textContent).toBe(following ? "팔로우 중" : "팔로우");
        expect(host.querySelector("svg, [data-card-btn]")).toBeNull();
        expect(host.textContent).not.toContain("선물 보내기");
      }
    }
  });
});

describe("카드 띠 팔로우 — 누르면 그 자리에서 바뀐다", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    saveFollow.mockReset();
    saveFollow.mockResolvedValue("ok");
    // jsdom 에는 <dialog>.showModal·close 가 없다 — 브라우저처럼 열고, 닫을 때 close 이벤트를 보내 초점 복귀(onClose)까지 돌게 한다
    const proto = HTMLDialogElement.prototype as unknown as Record<"showModal" | "close", (this: HTMLDialogElement) => void>;
    proto.showModal = function () {
      this.setAttribute("open", "");
    };
    proto.close = function () {
      if (!this.hasAttribute("open")) return;
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("서버가 다시 그려 넘긴 팔로우 여부가 바뀌면 따라간다 — 같은 크리에이터가 한 화면에 둘일 때 다른 쪽에서 바꾼 값이 맞게(초점은 옮기지 않는다)", async () => {
    const draw = (initialFollowing: boolean) =>
      act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={initialFollowing} variant="card" mode="save" receiverVerified canSend={false} />));
    await draw(false);
    expect(host.querySelector("[data-follow-cta]")).not.toBeNull();
    const before = document.activeElement;
    await draw(true);
    expect(host.querySelector("[data-follow-cta]")).toBeNull();
    expect(host.querySelector("[data-following]")!.getAttribute("aria-label")).toBe("모모 팔로우 중");
    expect(document.activeElement).toBe(before);
    await draw(false);
    expect(host.querySelector("[data-follow-cta]")).not.toBeNull();
    expect(saveFollow).not.toHaveBeenCalled();
  });

  it("(실패경로) 따라갈 때 「저장하지 못했습니다」 줄을 지운다 · 저장하는 동안 늦게 도착한 옛 값은 따라가지 않는다(방금 누른 값이 되돌아가지 않게)", async () => {
    const draw = (initialFollowing: boolean) =>
      act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={initialFollowing} variant="card" mode="save" receiverVerified canSend={false} />));
    const msg = () => host.querySelector<HTMLElement>("[role='status'], [role='alert']")!.textContent;
    await draw(false);
    saveFollow.mockResolvedValueOnce("failed");
    await act(async () => (host.querySelector("[data-follow-cta]") as HTMLButtonElement).click());
    expect(msg()).not.toBe("");
    await draw(true);
    expect(host.querySelector("[data-following]")).not.toBeNull();
    expect(msg()).toBe("");

    await draw(false);
    let finish: (v: string) => void = () => {};
    saveFollow.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    await act(async () => (host.querySelector("[data-follow-cta]") as HTMLButtonElement).click());
    expect(host.querySelector("[data-following]")).not.toBeNull();
    // 저장하는 동안 앞서 떠난 새로고침이 옛 값(false)을 다시 넘겨도 누른 값 그대로
    await draw(true);
    await draw(false);
    expect(host.querySelector("[data-following]")).not.toBeNull();
    await act(async () => finish("ok"));
    await draw(true);
    expect(host.querySelector("[data-following]")).not.toBeNull();
  });

  it("「팔로우」 → 「선물 보내기」+「팔로우 취소」 → 확인 창(닫으면 초점 복귀) → 「팔로우 취소」 → 다시 「팔로우」 하나", async () => {
    await act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    await act(async () => cardButtons(host)[0]!.click());
    expect(saveFollow).toHaveBeenLastCalledWith(ID, true);
    expect(cardButtons(host).map((b) => b.textContent)).toEqual(["선물 보내기", "팔로우 취소"]);
    const unfollowBtn = cardButtons(host)[1]!;
    unfollowBtn.focus();
    await act(async () => unfollowBtn.click());
    // 확인 창을 거친다 — 아직 끊지 않았다
    expect(saveFollow).toHaveBeenCalledTimes(1);
    // 「계속 팔로우」로 닫으면 초점은 창을 연 「팔로우 취소」로 돌아온다
    const keep = Array.from(host.querySelectorAll("dialog button")).find((b) => b.textContent === "계속 팔로우") as HTMLButtonElement;
    await act(async () => keep.click());
    expect(document.activeElement).toBe(unfollowBtn);
    await act(async () => unfollowBtn.click());
    const confirm = Array.from(host.querySelectorAll("dialog button")).find((b) => b.textContent === "팔로우 취소") as HTMLButtonElement;
    await act(async () => confirm.click());
    expect(saveFollow).toHaveBeenLastCalledWith(ID, false);
    expect(cardButtons(host).map((b) => b.textContent)).toEqual(["팔로우"]);
  });

  it("팔로우를 누르면 초점이 「선물 보내기」로, 팔로우 취소를 확정하면 「팔로우」로 옮겨 간다(누른 버튼이 사라져도 초점을 잃지 않게)", async () => {
    await act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    cardButtons(host)[0]!.focus();
    await act(async () => cardButtons(host)[0]!.click());
    expect(document.activeElement?.textContent).toBe("선물 보내기");
    await act(async () => cardButtons(host)[1]!.click());
    const confirm = Array.from(host.querySelectorAll("dialog button")).find((b) => b.textContent === "팔로우 취소") as HTMLButtonElement;
    await act(async () => confirm.click());
    expect(document.activeElement).toBe(cardButtons(host)[0]);
    expect(document.activeElement?.textContent).toBe("팔로우");
  });

  it("(실패경로) 저장하는 동안 「선물 보내기」는 누를 수 없다(aria-disabled · 이동 막음), 끝나면 풀린다", async () => {
    let finish: (v: string) => void = () => {};
    saveFollow.mockImplementation(() => new Promise((r) => (finish = r)));
    await act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    await act(async () => cardButtons(host)[0]!.click());
    const gift = cardButtons(host)[0]!;
    expect(gift.getAttribute("aria-disabled")).toBe("true");
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    gift.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    await act(async () => finish("ok"));
    expect(cardButtons(host)[0]!.hasAttribute("aria-disabled")).toBe(false);
  });

  it("팔로우 취소가 저장되면 onUnfollowed 를 부른다(팔로우한 크리에이터 목록에서 빼기) · (실패경로) 실패하면 부르지 않고 두 버튼으로 돌아온다", async () => {
    const onUnfollowed = vi.fn();
    await act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing variant="card" mode="save" onUnfollowed={onUnfollowed} receiverVerified />));
    const unfollowOnce = async () => {
      await act(async () => cardButtons(host)[1]!.click());
      const confirm = Array.from(host.querySelectorAll("dialog button")).find((b) => b.textContent === "팔로우 취소") as HTMLButtonElement;
      await act(async () => confirm.click());
    };
    saveFollow.mockResolvedValueOnce("failed");
    await unfollowOnce();
    expect(onUnfollowed).not.toHaveBeenCalled();
    expect(cardButtons(host).map((b) => b.textContent)).toEqual(["선물 보내기", "팔로우 취소"]);
    await unfollowOnce();
    expect(onUnfollowed).toHaveBeenCalledTimes(1);
  });

  it("(실패경로) 카드 띠에서 저장이 실패하면 화면에도 보이는 문구 한 줄 — 알림 칸은 하나(두 번 읽히지 않게), 버튼은 원래대로", async () => {
    await act(async () => root.render(<FollowButton creatorId={ID} creatorName="모모" initialFollowing={false} variant="card" mode="save" receiverVerified />));
    const regions = () => Array.from(host.querySelectorAll<HTMLElement>("[role='status'], [role='alert']"));
    expect(regions().length).toBe(1);
    expect(regions()[0]!.textContent).toBe("");
    saveFollow.mockResolvedValueOnce("failed");
    await act(async () => cardButtons(host)[0]!.click());
    expect(regions().length).toBe(1);
    const msg = regions()[0]!;
    expect(msg.textContent).toBe("팔로우 설정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    // 화면에 보이는 칸 — 화면 낭독기 전용(sr) 모양이 아니다
    expect(msg.hasAttribute("data-card-notice")).toBe(true);
    expect(cardButtons(host).map((b) => b.textContent)).toEqual(["팔로우"]);
    // 다시 누르면 문구가 지워진다
    await act(async () => cardButtons(host)[0]!.click());
    expect(regions()[0]!.textContent).toBe("");
  });
});
