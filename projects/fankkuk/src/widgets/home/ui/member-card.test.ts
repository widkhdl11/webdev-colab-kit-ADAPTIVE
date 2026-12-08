import { describe, expect, it } from "vitest";
import type { ActionItem } from "@/entities/action-item/model/action-items";
import type { CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import type { FanGiftView } from "@/entities/order/model/fan-view";
import { CREATOR_ADDRESS_REGISTER_PATH } from "@/shared/config/creator-paths";
import { creatorMemberCard, fanMemberCard, type MemberCardData } from "./member-card";

// 메인(`/`) 개인 카드의 값(home.md 요소 1-1 · 결정 5 · 상태 todo-none). 화면 모양은 tests/landing-ui.test.tsx 가 본다.

const unpaid = (orderNo: string, dueAt: string): ActionItem => ({ kind: "unpaid", orderNo, creatorName: "하늘별", amountKrw: 5900, dueAt });
const revgift = (orderNo: string, dueAt: string): ActionItem => ({ kind: "revgift", orderNo, creatorName: "구름빵", tier: "small", dueAt });
// 진행 중 판정(fanGiftBucket)이 보는 칸만 채운 선물 — 진행 중 하나, 끝난 것 하나, 거절된 것 하나
const ongoing = { outcome: "in_progress", steps: [{ key: "paid", state: "current" }] } as unknown as FanGiftView;
const ended = { outcome: "delivered", steps: [{ key: "paid", state: "done" }] } as unknown as FanGiftView;
const declined = { outcome: "declined", steps: [] } as unknown as FanGiftView;
const labels = (card: MemberCardData) => card.stats.map((s) => s.label);

describe("fanMemberCard — 팬 개인 카드", () => {
  it("할 일은 가장 급한 줄(기한이 이른 것) 하나 — 할 일 화면과 같은 글, 그 선물 상세의 할 일 칸으로, 건수는 전체 줄 수", () => {
    const card = fanMemberCard({ nickname: "별빛", actions: [revgift("RG-2", "2026-12-20T00:00:00Z"), unpaid("FC-1", "2026-12-09T00:00:00Z")], gifts: [], receivedCount: 0 });
    expect(card.todo).toEqual({ count: 2, line: "결제 대기 · 하늘별님께 보낼 선물", href: "/gifts/FC-1#todo", allHref: "/me/actions" });
  });

  it("todo-none: 할 일 0건이면 할 일 칸이 없다", () => {
    expect(fanMemberCard({ nickname: "별빛", actions: [], gifts: [], receivedCount: 0 }).todo).toBeNull();
  });

  it("(실패경로) 할 일을 못 읽으면(null) 할 일 칸이 없다 — 0건으로 보이지 않는다", () => {
    expect(fanMemberCard({ nickname: "별빛", actions: null, gifts: [], receivedCount: 0 }).todo).toBeNull();
  });

  it("숫자 칸: 진행 중 = 진행 중 선물 수, 받은 선물 = 받은 역조공 수, 보낸 선물 = 선물 내역 전체 — 링크는 팬 화면(결정 5)", () => {
    const card = fanMemberCard({ nickname: "별빛", actions: [], gifts: [ongoing, ended, declined], receivedCount: 4 });
    expect(card.stats.map((s) => [s.label, s.href, s.count])).toEqual([
      ["진행 중", "/gifts", 1],
      ["받은 선물", "/me/revgifts", 4],
      ["보낸 선물", "/gifts", 3],
    ]);
  });

  it("결제를 마치지 않은 선물(결제 대기 줄)은 진행 중·보낸 선물 둘 다에 더한다 — 눌러서 가는 선물 내역(/gifts) 머리·「진행 중」 탭 숫자와 같다(INV-J14)", () => {
    const card = fanMemberCard({ nickname: "별빛", actions: [unpaid("FC-1", "2026-12-09T00:00:00Z"), revgift("RG-2", "2026-12-20T00:00:00Z")], gifts: [ongoing, ended], receivedCount: 0 });
    expect(card.stats.map((s) => s.count)).toEqual([2, 0, 3]);
  });

  it("(실패경로) 선물·받은 선물을 못 읽으면 그 숫자만 null — 칸은 남는다", () => {
    const card = fanMemberCard({ nickname: "별빛", actions: [], gifts: null, receivedCount: null });
    expect(card.stats.map((s) => s.count)).toEqual([null, null, null]);
    expect(card.stats).toHaveLength(3);
  });
});

describe("creatorMemberCard — 크리에이터 개인 카드", () => {
  it("계정 줄(배송지 등록)이 첫 줄이면 제목만, 그 칸으로 가는 주소", () => {
    const card = creatorMemberCard({ nickname: "하늘별", actions: [{ kind: "address_register" }], ongoingCount: 0, receivedCount: 0, sentGifts: [] });
    expect(card.todo?.line).toBe("배송지 등록");
    expect(card.todo?.href).toBe(CREATOR_ADDRESS_REGISTER_PATH);
    expect(card.todo?.allHref).toBe("/creator/actions");
  });

  it("선물 줄이 첫 줄이면 「상태 · 누구」, 지금 할 일 화면으로", () => {
    const approval = { kind: "approval", orderNo: "FC-9", shareId: "s1", nickname: "별빛" } as unknown as CreatorActionItem;
    const card = creatorMemberCard({ nickname: "하늘별", actions: [approval, { kind: "address_register" }], ongoingCount: 0, receivedCount: 0, sentGifts: [] });
    expect(card.todo).toEqual({ count: 2, line: "승인 대기 · 별빛님", href: "/creator/actions", allHref: "/creator/actions" });
  });

  it("todo-none · (실패경로) 못 읽음 — 둘 다 할 일 칸이 없다", () => {
    expect(creatorMemberCard({ nickname: "하늘별", actions: [], ongoingCount: 0, receivedCount: 0, sentGifts: [] }).todo).toBeNull();
    expect(creatorMemberCard({ nickname: "하늘별", actions: null, ongoingCount: 0, receivedCount: 0, sentGifts: [] }).todo).toBeNull();
  });

  it("숫자 칸 이름은 팬과 같고 링크는 크리에이터 화면 — 진행 중 /creator/progress · 받은 선물 /creator/boxes · 보낸 선물 /gifts(결정 5)", () => {
    const card = creatorMemberCard({ nickname: "하늘별", actions: [], ongoingCount: 3, receivedCount: 12, sentGifts: null });
    expect(card.stats.map((s) => [s.label, s.href, s.count])).toEqual([
      ["진행 중", "/creator/progress", 3],
      ["받은 선물", "/creator/boxes", 12],
      ["보낸 선물", "/gifts", null],
    ]);
    expect(labels(card)).toEqual(labels(fanMemberCard({ nickname: "x", actions: [], gifts: [], receivedCount: 0 })));
  });

  it("보낸 선물 = 선물 내역(/gifts) 머리 숫자 — 보낸 선물 수 + 결제 대기 줄 수(INV-J14)", () => {
    const sentUnpaid = { kind: "unpaid", orderNo: "FC-3", creatorName: "구름빵", amountKrw: 5900, dueAt: "2026-12-09T00:00:00Z", sentAt: "2026-12-08T00:00:00Z" } as CreatorActionItem;
    const card = creatorMemberCard({ nickname: "하늘별", actions: [sentUnpaid], ongoingCount: 0, receivedCount: 0, sentGifts: [ongoing, ended] });
    expect(card.stats.find((s) => s.label === "보낸 선물")?.count).toBe(3);
  });
});
