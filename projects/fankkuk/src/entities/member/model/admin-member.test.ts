import { describe, expect, it } from "vitest";
import {
  adminMemberDetailFromRows,
  adminMembersFromRows,
  EMPTY_MEMBER_KEYS,
  memberFilterOf,
  memberKeysFromRows,
  memberOwnsPaymentUnit,
  memberParamOf,
  rowsForMember,
  memberRpcArgs,
  memberViewHref,
} from "./admin-member";

const ID = "00000000-0000-4000-a000-000000000001";

const activeRow = {
  id: ID,
  role: "creator",
  login_id: "haru_creator",
  nickname: "하루",
  joined_at: "2026-11-07T13:21:49Z",
  last_sign_in_at: null,
  status: "active",
  withdrawn_at: null,
  verified: true,
  verification_waiting: false,
  signature_linked: true,
  link_handle: "haru",
};

describe("회원 목록 줄 (member-admin INV-MA1·MA4)", () => {
  it("INV-MA1: 정해진 칸만 받는다 — DB 가 다른 칸(이메일 등)을 더 보내도 줄에 실리지 않는다", () => {
    const rows = adminMembersFromRows([{ ...activeRow, email: "x@example.com", phone: "01012345678" }]);
    expect(rows).not.toBeNull();
    expect(JSON.stringify(rows)).not.toMatch(/example\.com|01012345678/);
    expect(rows?.[0]).toEqual({
      status: "active",
      id: ID,
      role: "creator",
      loginId: "haru_creator",
      nickname: "하루",
      joinedAt: "2026-11-07T13:21:49Z",
      lastSignInAt: null,
      creator: { verified: true, verificationWaiting: false, signatureLinked: true, linkHandle: "haru" },
    });
  });

  it("INV-MA4: 탈퇴 줄은 구분·탈퇴일만 남긴다 — 아이디 칸이 와도 버린다", () => {
    const rows = adminMembersFromRows([
      { ...activeRow, id: null, login_id: "withdrawn_abc", nickname: "탈퇴한 회원", status: "withdrawn", withdrawn_at: "2026-12-01T00:00:00Z" },
    ]);
    expect(rows).toEqual([{ status: "withdrawn", role: "creator", withdrawnAt: "2026-12-01T00:00:00Z" }]);
  });

  it("INV-MA1 (실패경로): 꼴이 다른 줄이 있으면 목록 전체가 null — 모르는 구분(operator), 정상 줄에 아이디 없음", () => {
    expect(adminMembersFromRows([{ ...activeRow, role: "operator" }])).toBeNull();
    expect(adminMembersFromRows([{ ...activeRow, login_id: null }])).toBeNull();
    expect(adminMembersFromRows("nope")).toBeNull();
  });

  it("INV-MA1: 상세는 빈 결과면 none, 두 줄이면 형식 오류", () => {
    expect(adminMemberDetailFromRows([])).toBe("none");
    const one = { ...activeRow, creator_id: "c1", order_count: 2, inquiry_count: 1 };
    expect(adminMemberDetailFromRows([one, one])).toBeNull();
    expect(adminMemberDetailFromRows([one])).toMatchObject({ id: ID, orderCount: 2, inquiryCount: 1, creatorId: "c1" });
  });
});

describe("거르기·찾기 (member-admin INV-MA1·MA4)", () => {
  it("INV-MA1: 주소 값을 정해진 꼴로 — 모르는 탭은 전체, 날짜가 아니면 없음, 찾기는 40자까지", () => {
    expect(memberFilterOf({ view: "hack", from: "2026-13-40", to: "2026-12-01", q: `  ${"a".repeat(50)} ` })).toEqual({
      view: "all",
      from: null,
      to: "2026-12-01",
      query: "a".repeat(40),
    });
  });

  it("INV-MA4: 「탈퇴」 탭만 탈퇴 상태로 읽고, 가입일은 넘기지 않는다", () => {
    const f = { view: "withdrawn" as const, from: "2026-01-01", to: "2026-12-31", query: "" };
    expect(memberRpcArgs(f)).toMatchObject({ p_status: "withdrawn", p_joined_from: null, p_joined_to: null });
    expect(memberRpcArgs({ ...f, view: "all" })).toMatchObject({ p_status: "active", p_role: null, p_joined_from: "2026-01-01" });
    expect(memberRpcArgs({ ...f, view: "waiting" })).toMatchObject({ p_status: "active", p_role: "creator", p_waiting_only: true });
    expect(memberViewHref(f, "withdrawn")).toBe("/admin/members?view=withdrawn");
    expect(memberViewHref(f, "fan")).toBe("/admin/members?view=fan&from=2026-01-01&to=2026-12-31");
  });
});

describe("회원으로 거르는 주소 (member-admin INV-MA6)", () => {
  it("INV-MA6: 회원 ID 꼴이면 거르고, 꼴이 아닌 값은 거르기 없음이 아니라 invalid(빈 결과)", () => {
    expect(memberParamOf(undefined)).toEqual({ kind: "none" });
    expect(memberParamOf(ID.toUpperCase())).toEqual({ kind: "member", id: ID });
    expect(memberParamOf("abc")).toEqual({ kind: "invalid" });
    expect(memberParamOf("")).toEqual({ kind: "invalid" });
    expect(memberParamOf([ID, ID])).toEqual({ kind: "invalid" });
  });

  it("INV-MA6 (S6 실패경로): ?member=abc 면 0건 — 거르기 없음(전부)으로 떨어지지 않는다. 주소가 없으면 전부, 회원 ID 면 그 회원 것만", () => {
    const rows = ["a", "b", "c"];
    expect(rowsForMember(memberParamOf("abc"), rows, () => true)).toEqual([]);
    expect(rowsForMember(memberParamOf(undefined), rows, () => false)).toEqual(rows);
    expect(rowsForMember(memberParamOf(ID), rows, (r) => r === "b")).toEqual(["b"]);
  });

  it("INV-MA6: 열쇠로 결제 줄을 고른다 — 상자 환불 줄은 상자 ID 로", () => {
    const keys = memberKeysFromRows([
      { kind: "gift", key: "p1" },
      { kind: "box", key: "b1" },
    ]);
    expect(keys).not.toBeNull();
    if (!keys) return;
    expect(memberOwnsPaymentUnit(keys, "gift", "p1")).toBe(true);
    expect(memberOwnsPaymentUnit(keys, "gift", "p2")).toBe(false);
    expect(memberOwnsPaymentUnit(keys, "gift_box", "b1")).toBe(true);
    expect(memberOwnsPaymentUnit(keys, "revgift", "b1")).toBe(false);
    expect(memberOwnsPaymentUnit(EMPTY_MEMBER_KEYS, "gift", "p1")).toBe(false);
    expect(memberKeysFromRows([{ kind: "email", key: "x" }])).toBeNull();
  });
});
