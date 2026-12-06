import { describe, expect, it } from "vitest";
import { CREATOR_SIGNATURE_LINK } from "@/entities/session/model/home-path";
import { CREATOR_CHANNEL_CREATE_PATH } from "@/shared/config/creator-paths";
import { creatorActionHref } from "@/entities/action-item/model/creator-action-items";
import { readCreatorActionItems, readCreatorActionItemsOrNull, readMyChannelTodo } from "./read-creator-action-items";

// 크리에이터 처리할 일 읽기 — 승인 서명 연결 줄(signup INV-U20 「크리에이터 홈 할 일」·approval-signature INV-S16, action-center INV-J5·J6).
// 줄은 이 읽기 한 번의 결과에 들어가야 사이드바 숫자·홈 한 줄·처리할 일 목록이 같은 수를 말한다(J6).

type Reply = { data: unknown; error: { code: string } | null };
const ROW = {
  request_id: null, share_id: "s1", box_id: null, box_seq: null, box_count: null, box_label: null, nickname: "별빛",
  item_kind: null, tier: "medium", measured_tier: null, amount_krw: null, has_electronics_or_metal: null, bluetooth: null, rf: null,
  choice: null, sent_at: "2026-11-01T00:00:00.000Z", received_at: null, due_at: null,
  prior_gift_count: null, prior_passed_count: null, prior_returned_count: null, kind: "unconfirmed", board: "sent",
};
const TWO_ROWS = [{ ...ROW, order_no: "RG-1" }, { ...ROW, order_no: "RG-2", share_id: "s2" }];

const ADDRESS_ON: Reply = { data: [{ creator_id: "11111111-2222-4333-8444-555555555555", registered: true, label: "home", updated_at: "2026-11-01T00:00:00Z" }], error: null };
const ADDRESS_OFF: Reply = { data: [{ creator_id: "11111111-2222-4333-8444-555555555555", registered: false, label: null, updated_at: null }], error: null };

/** profile: 본인 계정 칸(my_profile) — 기본은 채널을 만든 크리에이터(닉네임 있음) · address: 주소 상태 — 기본은 등록됨 */
/** 채널 확인 상태(my_creator_verification_state) — 기본은 확인된 크리에이터(채널 확인 요청 줄 없음) */
const STATE = { creator_id: "11111111-2222-4333-8444-555555555555", name: "별빛크리", channel_title: "", verified: true, platform: "youtube", channel_url: "https://www.youtube.com/@star", verified_at: "2026-11-01T00:00:00Z", operator_only: false, handle: "star", next_recheck_at: null, grace_until: null, recheck_requested_at: null };
const VERIFIED: Reply = { data: [STATE], error: null };
const UNVERIFIED: Reply = { data: [{ ...STATE, verified: false, platform: null, channel_url: null, verified_at: null }], error: null };
const APP = { id: "a1", platform: "youtube", channel_url: "https://www.youtube.com/@star", link_handle: "star", method: "link", issued_at: "2026-11-02T00:00:00Z", reason_code: null, remaining_count: 9 };

function client(link: Reply, items: Reply = { data: TWO_ROWS, error: null }, profile: Reply = { data: [{ role: "creator", nickname: "별빛크리", login_id: "starlight" }], error: null }, address: Reply = ADDRESS_ON, verification: Reply = VERIFIED, applications: Reply = { data: [], error: null }) {
  const calls: string[] = [];
  return {
    calls,
    rpc: async (fn: string) => {
      calls.push(fn);
      if (fn === "my_creator_action_items") return items;
      if (fn === "my_signature_link") return link;
      if (fn === "my_profile") return profile;
      if (fn === "my_creator_address_status") return address;
      if (fn === "my_creator_verification_state") return verification;
      if (fn === "my_creator_verifications") return applications;
      throw new Error(fn);
    },
  };
}
const orderNos = (items: Awaited<ReturnType<typeof readCreatorActionItems>>) => items.map((i) => ("orderNo" in i ? i.orderNo : i.kind));

describe("INV-U20·S16: 승인 서명 연결 줄", () => {
  it("INV-U20 (S20): 연결 전이면 [연결 줄, 원래 줄 둘 그대로] — 줄 수(숫자)에 들어가고 원래 줄의 순서는 바뀌지 않는다", async () => {
    const c = client({ data: [{ linked: false, linked_at: null }], error: null });
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["signature_link", "RG-1", "RG-2"]);
    expect(c.calls.sort()).toEqual(["my_creator_action_items", "my_creator_address_status", "my_creator_verification_state", "my_creator_verifications", "my_profile", "my_signature_link"]);
  });

  it("INV-S16: 연결 뒤에는 원래 줄 둘 그대로 — 연결 줄이 없다", async () => {
    const c = client({ data: [{ linked: true, linked_at: "2026-11-10T01:00:00Z" }], error: null });
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["RG-1", "RG-2"]);
  });

  it("INV-J6 (실패경로): 연결 여부를 못 읽으면 줄을 지어내지 않는다 — 목록 전체가 실패(숫자·한 줄이 함께 빠진다)", async () => {
    const c = client({ data: null, error: { code: "PGRST202" } });
    await expect(readCreatorActionItems(c as never)).rejects.toThrow();
    expect(await readCreatorActionItemsOrNull(c as never)).toBeNull();
    const odd = client({ data: [{ linked: "no" }], error: null });
    await expect(readCreatorActionItems(odd as never)).rejects.toThrow();
  });

  it("INV-U20: 연결 줄을 누르면 승인 서명 연결 화면(설정의 「승인 서명」 줄이 여는 곳)으로 간다", () => {
    expect(creatorActionHref({ kind: "signature_link" })).toBe(CREATOR_SIGNATURE_LINK);
    expect(CREATOR_SIGNATURE_LINK).toBe("/creator/settings/signature");
  });
});

describe("INV-U21: 채널 만들기 줄", () => {
  const LINKED: Reply = { data: [{ linked: true, linked_at: "2026-11-10T01:00:00Z" }], error: null };
  const NO_CHANNEL: Reply = { data: [{ role: "creator", nickname: null, login_id: "honeypot" }], error: null };

  it("INV-U21 (S21): 닉네임이 없는(채널 없는) 크리에이터에게는 맨 위에 채널 만들기 줄 — 원래 줄 순서는 그대로", async () => {
    const c = client(LINKED, undefined, NO_CHANNEL);
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["channel_create", "RG-1", "RG-2"]);
  });

  it("INV-U21: 승인 서명 연결 전이기도 하면 채널 만들기 줄이 연결 줄보다 위", async () => {
    const c = client({ data: [{ linked: false, linked_at: null }], error: null }, undefined, NO_CHANNEL);
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["channel_create", "signature_link", "RG-1", "RG-2"]);
  });

  it("INV-U21 (S21c): 채널을 만든 크리에이터에게는 채널 만들기 줄이 없다", async () => {
    expect(orderNos(await readCreatorActionItems(client(LINKED) as never))).toEqual(["RG-1", "RG-2"]);
  });

  it("INV-J6 (실패경로): 계정 칸을 못 읽으면 줄을 지어내지 않는다 — 목록 전체가 실패", async () => {
    const c = client(LINKED, undefined, { data: null, error: { code: "PGRST202" } });
    await expect(readCreatorActionItems(c as never)).rejects.toThrow();
    expect(await readCreatorActionItemsOrNull(c as never)).toBeNull();
    const odd = client(LINKED, undefined, { data: [{ role: "creator", nickname: 3 }], error: null });
    await expect(readCreatorActionItems(odd as never)).rejects.toThrow();
  });

  it("INV-U21: 채널 만들기 줄을 누르면 가입 4단계 화면(/signup/creator)으로 간다", () => {
    expect(creatorActionHref({ kind: "channel_create" })).toBe(CREATOR_CHANNEL_CREATE_PATH);
    expect(CREATOR_CHANNEL_CREATE_PATH).toBe("/signup/creator");
  });
});

describe("INV-U22: 배송지 등록 줄", () => {
  const LINKED: Reply = { data: [{ linked: true, linked_at: "2026-11-10T01:00:00Z" }], error: null };

  it("INV-U22 (S22b): 주소 없는 크리에이터에게는 맨 위에 배송지 등록 줄 — 원래 줄 순서는 그대로", async () => {
    const c = client(LINKED, undefined, undefined, ADDRESS_OFF);
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["address_register", "RG-1", "RG-2"]);
  });

  it("INV-U22 (S22b): 채널도 연결도 없으면 배송지 등록 · 채널 만들기 · 연결 순서(가입 4단계가 5단계보다 먼저)", async () => {
    const c = client({ data: [{ linked: false, linked_at: null }], error: null }, undefined, { data: [{ role: "creator", nickname: null, login_id: "honeypot" }], error: null }, ADDRESS_OFF);
    expect(orderNos(await readCreatorActionItems(c as never))).toEqual(["address_register", "channel_create", "signature_link", "RG-1", "RG-2"]);
  });

  it("INV-J6 (실패경로): 주소 상태를 못 읽거나 크리에이터 줄이 없으면 줄을 지어내지 않는다 — 목록 전체가 실패", async () => {
    const failed = client(LINKED, undefined, undefined, { data: null, error: { code: "PGRST202" } });
    await expect(readCreatorActionItems(failed as never)).rejects.toThrow();
    expect(await readCreatorActionItemsOrNull(failed as never)).toBeNull();
    const none = client(LINKED, undefined, undefined, { data: [], error: null });
    await expect(readCreatorActionItems(none as never)).rejects.toThrow();
  });
});

describe("INV-U23: 채널 확인 요청 줄(읽기)", () => {
  const LINKED: Reply = { data: [{ linked: true, linked_at: "2026-11-10T01:00:00Z" }], error: null };
  const read = (verification: Reply, applications: Reply = { data: [], error: null }, profile?: Reply) =>
    readCreatorActionItems(client(LINKED, undefined, profile, ADDRESS_ON, verification, applications) as never);

  it("INV-U23 (S23): 채널을 만들고 요청이 없으면(확인 전) 맨 앞에 한 줄, 반려면 반려 표시가 붙은 줄", async () => {
    expect(orderNos(await read(UNVERIFIED))).toEqual(["channel_verify", "RG-1", "RG-2"]);
    const rejected = await read(UNVERIFIED, { data: [{ ...APP, status: "rejected", reason_code: "link_not_found" }], error: null });
    expect(rejected[0]).toEqual({ kind: "channel_verify", stage: "rejected" });
  });

  it("INV-U23 (S23b, 2026-12-04): 보안 줄이라 맨 위 — 주소가 없어도 배송지 등록보다 위", async () => {
    const items = await readCreatorActionItems(client(LINKED, undefined, undefined, ADDRESS_OFF, UNVERIFIED) as never);
    expect(orderNos(items)).toEqual(["channel_verify", "address_register", "RG-1", "RG-2"]);
  });

  it("INV-U23 (S23c, 2026-12-04 오후): 요청을 보내 확인 대기면 줄이 남는다 — 「확인 중」", async () => {
    const waiting = await read(UNVERIFIED, { data: [{ ...APP, status: "posted" }], error: null });
    expect(orderNos(waiting)).toEqual(["channel_verify", "RG-1", "RG-2"]);
    expect(waiting[0]).toEqual({ kind: "channel_verify", stage: "waiting" });
  });

  it("INV-U23 (S23a, 실패경로): 확인됨 · 채널 없음에는 채널 인증 보안 줄이 없다", async () => {
    expect(orderNos(await read(VERIFIED))).toEqual(["RG-1", "RG-2"]);
    const noChannel = await read(UNVERIFIED, undefined, { data: [{ role: "creator", nickname: null, login_id: "starlight" }], error: null });
    expect(orderNos(noChannel)).toEqual(["channel_create", "RG-1", "RG-2"]);
  });

  it("INV-U23 (실패경로): 확인 상태를 못 읽으면 줄을 지어내지도 빼지도 않고 전체가 실패한다", async () => {
    await expect(read({ data: null, error: { code: "PGRST202" } })).rejects.toThrow();
    await expect(read(UNVERIFIED, { data: null, error: { code: "PGRST202" } })).rejects.toThrow();
  });
});

describe("INV-U21·U23: 계정 설정 채널 타일(readMyChannelTodo)은 처리할 일의 채널 줄과 같다", () => {
  // 2026-12-06 코드 리뷰: 같은 판정을 두 읽기에 따로 적어 한쪽만 고쳐도 잡을 시험이 없었다 — 같은 대역으로 둘을 돌려 경우마다 대조한다
  const LINKED: Reply = { data: [{ linked: true, linked_at: "2026-11-10T01:00:00Z" }], error: null };
  const NO_CHANNEL: Reply = { data: [{ role: "creator", nickname: null, login_id: "starlight" }], error: null };
  const NONE: Reply = { data: [], error: null };
  const both = async (verification: Reply, applications: Reply = NONE, profile?: Reply) => {
    const list = await readCreatorActionItems(client(LINKED, undefined, profile, ADDRESS_ON, verification, applications) as never);
    const line = list.find((i) => i.kind === "channel_create" || i.kind === "channel_verify") ?? null;
    const tile = await readMyChannelTodo(client(LINKED, undefined, profile, ADDRESS_ON, verification, applications) as never);
    return { line, tile };
  };
  const CASES: [string, () => ReturnType<typeof both>, unknown][] = [
    ["INV-U21: 채널이 없으면 만들기", () => both(UNVERIFIED, NONE, NO_CHANNEL), { kind: "channel_create" }],
    ["INV-U21: 채널이 없으면 확인 상태가 확인됨이어도 만들기", () => both(VERIFIED, NONE, NO_CHANNEL), { kind: "channel_create" }],
    ["INV-U23: 확인 전이면 인증", () => both(UNVERIFIED), { kind: "channel_verify", stage: "idle" }],
    ["INV-U23: 반려면 반려 표시가 붙은 인증", () => both(UNVERIFIED, { data: [{ ...APP, status: "rejected", reason_code: "link_not_found" }], error: null }), { kind: "channel_verify", stage: "rejected" }],
    ["INV-U23: 확인 대기면 확인 중", () => both(UNVERIFIED, { data: [{ ...APP, status: "posted" }], error: null }), { kind: "channel_verify", stage: "waiting" }],
    ["INV-U23 (실패경로): 확인됐으면 없다", () => both(VERIFIED), null],
    ["INV-U23 (실패경로): 크리에이터 확인 줄이 없으면 없다", () => both(NONE), null],
  ];
  for (const [name, run, want] of CASES) {
    it(name, async () => {
      const { line, tile } = await run();
      expect(tile).toEqual(want);
      expect(line).toEqual(want);
    });
  }

  it("신청 마감(인증 전·운영자 확인 신청 남은 횟수 0): 처리할 일 줄은 없고 타일만 신청 마감으로 남는다(결정 fankkuk-20261206-18-d1)", async () => {
    const { line, tile } = await both(UNVERIFIED, { data: [{ ...APP, status: "rejected", reason_code: "link_not_found", remaining_count: 0 }], error: null });
    expect(line).toBeNull();
    expect(tile).toEqual({ kind: "channel_locked" });
  });

  it("남은 횟수가 있는 반려는 신청 마감이 아니다 — 줄과 타일이 모두 반려 인증", async () => {
    const { line, tile } = await both(UNVERIFIED, { data: [{ ...APP, status: "rejected", reason_code: "link_not_found", remaining_count: 1 }], error: null });
    expect(tile).toEqual({ kind: "channel_verify", stage: "rejected" });
    expect(line).toEqual(tile);
  });

  it("INV-U23 (실패경로): 확인 상태나 신청 목록을 못 읽으면 타일을 지어내지 않고 실패한다", async () => {
    await expect(readMyChannelTodo(client(LINKED, undefined, undefined, ADDRESS_ON, { data: null, error: { code: "PGRST202" } }) as never)).rejects.toThrow();
    await expect(readMyChannelTodo(client(LINKED, undefined, undefined, ADDRESS_ON, UNVERIFIED, { data: null, error: { code: "PGRST202" } }) as never)).rejects.toThrow();
  });
});
