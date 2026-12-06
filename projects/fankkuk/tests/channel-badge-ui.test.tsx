import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import type { CreatorCard } from "@/entities/creator/model/creator-card";
import type { ChannelBadge } from "@/entities/creator/model/channel-badge";
import { CreatorProfilePage } from "@/widgets/creator-profile/ui/creator-profile-page";
import { GiftRegisterPage } from "@/widgets/gift-register/ui/gift-register-page";
import { TogetherPage } from "@/widgets/together/ui/together-page";
import type { TogetherPageProps } from "@/widgets/together/api/load-together";

// 추가분 4-1·4-3·4-4·4-5 — 화면에 실제로 그려지는 자리를 DOM 으로 본다.
// 링크 페이지: 감사 문장(팬덤 이름) · 닉네임 아래 채널 아이콘(새 탭, 풀이) · 「채널 인증 완료」 뱃지 풀이.
// 선물 보내기: 미리 고른 크리에이터의 맨 위 한 줄. 함께한 시간: 제목 옆 인증 표시.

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

const card: CreatorCard = {
  id: "00000000-0000-4000-b000-000000000001",
  name: "하루",
  platform: "유튜브",
  tags: [],
  channelTitle: "하루 채널",
  intro: "안녕하세요",
  alias: "",
  approvalMinutes: 60,
  faceTone: "var(--face-1)",
  following: true,
  handle: "haru",
  photoPath: null,
  verified: true,
};
const prices = { small: { priceKrw: 6900, revgiftPriceKrw: 5400, returnShippingKrw: 4000 }, medium: { priceKrw: 8900, revgiftPriceKrw: 6900, returnShippingKrw: 5000 }, large: { priceKrw: 10900, revgiftPriceKrw: 8400, returnShippingKrw: 6500 } };
const channel: ChannelBadge = { platform: "youtube", channelKey: "haru_ch", channelUrl: "https://www.youtube.com/@haru_ch", verifiedOn: "2026-10-14" };
const TITLE = "@haru_ch · 2026.10.14 확인";

function renderLink(extra: { fanName?: string | null; channel?: ChannelBadge | null }) {
  act(() =>
    root.render(
      <CreatorProfilePage
        creator={{ ...card, photoUrl: null }}
        others={[]}
        followMode="login"
        send="open"
        prices={prices}
        prohibited={[]}
        monthFans={0}
        today={{ year: 2026, month: 10, day: 14 }}
        {...extra}
      />,
    ),
  );
}

describe("링크 페이지 — 감사 문장 없음 (2026-12-04 사용자 지시로 뺌)", () => {
  it("팬덤 이름이 있어도 없어도 「마음 늘 감사해요」 문장이 나오지 않는다", () => {
    for (const fanName of ["꿀벌단", null]) {
      renderLink({ fanName });
      expect(host.textContent).not.toContain("마음 늘 감사해요");
    }
  });
});

describe("링크 페이지 — 채널 아이콘 링크 (추가분 4-3)", () => {
  it("이름 줄(이름 + 팬덤 뱃지 옆, design-rules 31절)에 채널 아이콘 하나가 새 탭으로 채널을 열고, 올리면 「@핸들 · 날짜 확인」", () => {
    renderLink({ channel });
    // 2026-10-25 재디자인: 이름 + 팬덤 뱃지 + 채널 아이콘이 한 줄
    const name = host.querySelector("h1#creator-name");
    const row = name?.closest("[data-name-line]");
    const links = row?.querySelectorAll("a") ?? [];
    expect(links).toHaveLength(1);
    const a = links[0] as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe(channel.channelUrl);
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.getAttribute("title")).toBe(TITLE);
    expect(a.getAttribute("aria-label")).toContain(TITLE);
  });

  // 2026-12-06 재배치: 인증 표시는 태그 줄 글자가 아니라 이름 줄의 체크(INV-V22 ② 「이름 옆」) — 풀이는 마우스 설명(title)과 읽히는 이름에
  it("이름 옆 인증 표시(체크)에도 같은 풀이", () => {
    renderLink({ channel });
    const mark = host.querySelector("[data-name-line] [role=\"img\"]");
    expect(mark?.getAttribute("title")).toBe(TITLE);
    expect(mark?.getAttribute("aria-label")).toContain("채널 인증 완료");
  });

  it("(실패경로) 확인된 채널 값이 없으면 아이콘이 없고 인증 표시는 채널 풀이 없이 「채널 인증 완료」만", () => {
    renderLink({ channel: null });
    expect(host.querySelector('a[target="_blank"]')).toBeNull();
    const mark = host.querySelector("[data-name-line] [role=\"img\"]");
    expect(mark?.getAttribute("title")).toBe("채널 인증 완료");
    expect(mark?.getAttribute("aria-label")).toBe("채널 인증 완료");
  });
});

function renderSend(opts: { initialCreatorId?: string; followFirst?: { id: string; name: string; platform: string } | null; creators?: CreatorCard[] }) {
  act(() =>
    root.render(
      <GiftRegisterPage
        creators={opts.creators ?? [card]}
        prices={prices}
        initialCreatorId={opts.initialCreatorId}
        clientKey=""
        followFirst={opts.followFirst ?? null}
        today={{ year: 2026, month: 10, day: 14 }}
      />,
    ),
  );
}

describe("선물 보내기 맨 위 한 줄 (추가분 4-4)", () => {
  const LINE = "하루님의 유튜브 채널 인증 완료";

  it("크리에이터 페이지에서 미리 고르고 왔으면 머리말 안에 한 줄", () => {
    renderSend({ initialCreatorId: card.id });
    const line = [...host.querySelectorAll("header p")].find((p) => p.textContent === LINE);
    expect(line).toBeDefined();
  });

  it("팔로우하지 않아 따로 보여 주는 크리에이터도 같은 한 줄", () => {
    renderSend({ creators: [], followFirst: { id: card.id, name: "하루", platform: "유튜브" } });
    expect(host.textContent).toContain(LINE);
  });

  it("(실패경로) 미리 고른 사람이 없거나 플랫폼 값이 없으면 줄을 그리지 않는다", () => {
    renderSend({});
    expect(host.textContent).not.toContain("채널 주인이 확인된 페이지예요");
    act(() => root.unmount());
    root = createRoot(host);
    renderSend({ initialCreatorId: card.id, creators: [{ ...card, platform: "" }] });
    expect(host.textContent).not.toContain("채널 주인이 확인된 페이지예요");
  });
});

function togetherProps(ch: ChannelBadge | null): TogetherPageProps {
  return {
    summary: {
      creatorId: card.id,
      creatorName: "하루",
      creatorHandle: "haru",
      creatorPhotoPath: null,
      giftCount: 0,
      replyCount: 0,
      firstGiftOn: "2026-10-01",
      dayCount: 14,
    },
    creatorPhotoUrl: null,
    path: "/gifts/with/haru",
    anniversary: null,
    send: "open",
    following: true,
    signedIn: true,
    recent: [],
    older: [],
    first: null,
    photoBase: "http://photo.test",
    channel: ch,
  };
}

describe("함께한 시간 확인 아이콘 (추가분 4-5)", () => {
  it("제목 옆에 인증 표시, 올리면 「@핸들 · 날짜 확인」", () => {
    act(() => root.render(<TogetherPage {...togetherProps(channel)} />));
    const h1 = host.querySelector("h1");
    const mark = h1?.nextElementSibling;
    expect(mark?.getAttribute("role")).toBe("img");
    expect(mark?.getAttribute("title")).toBe(TITLE);
    expect(mark?.getAttribute("aria-label")).toContain("채널 인증 완료");
  });

  it("(실패경로) 확인된 채널 값이 없으면 표시가 없다", () => {
    act(() => root.render(<TogetherPage {...togetherProps(null)} />));
    expect(host.querySelector("h1")?.nextElementSibling).toBeNull();
    expect(host.querySelector('[role="img"]')).toBeNull();
  });
});
