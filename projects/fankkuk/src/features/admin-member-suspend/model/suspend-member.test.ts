import { describe, expect, it } from "vitest";
import { SUSPEND_MESSAGE, suspendMember, unsuspendMember } from "./suspend-member";

// 이용 정지·해제 요청의 겉 (member-suspension INV-MS1·MS10). 대표 판정·사유 검사의 최종은 DB 다(통합 시험 member-suspension-db).
// 여기서는 DB 앞에서 무엇을 거르고 DB 의 거부를 어떤 안내로 바꾸는지 본다.

const MEMBER = "00000000-0000-4000-a000-000000000001";

function session(access: "owner" | "staff" | "none", rpcError: string | null = null) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args?: unknown) => {
      calls.push({ fn, args });
      if (fn === "is_operator") return { data: access !== "none", error: null };
      if (fn === "is_owner") return { data: access === "owner", error: null };
      return { data: null, error: rpcError ? { code: rpcError } : null };
    },
  };
  return { client: client as never, calls };
}
const written = (calls: { fn: string }[]) => calls.filter((c) => c.fn.startsWith("admin_")).map((c) => c.fn);

describe("이용 정지·해제 요청 (member-suspension INV-MS1)", () => {
  it("INV-MS1 (S1b): 운영자가 아니면 404, 직원이면 403 — DB 정지 함수를 부르지 않는다", async () => {
    for (const [who, status] of [["none", 404], ["staff", 403]] as const) {
      const { client, calls } = session(who);
      expect((await suspendMember(client, { memberId: MEMBER, ground: "payment_abuse", reason: "사유" })).status).toBe(status);
      expect((await unsuspendMember(client, { memberId: MEMBER, reason: "사유" })).status).toBe(status);
      expect(written(calls)).toEqual([]);
    }
  });

  it("INV-MS1·MS7: 대표의 정지는 고른 사유 갈래·사유 글을 그대로 DB 에 넘긴다. 목록 밖 갈래·ID 꼴이 아니면 DB 앞에서 400", async () => {
    const { client, calls } = session("owner");
    expect((await suspendMember(client, { memberId: MEMBER, ground: "payment_abuse", reason: "결제 취소 반복" })).status).toBe(200);
    expect(calls.find((c) => c.fn === "admin_suspend_member")?.args).toEqual({ p_member: MEMBER, p_ground: "payment_abuse", p_reason: "결제 취소 반복" });
    const bad = session("owner");
    expect((await suspendMember(bad.client, { memberId: MEMBER, ground: "rude", reason: "x" })).status).toBe(400);
    expect((await suspendMember(bad.client, { memberId: "abc", ground: "payment_abuse", reason: "x" })).status).toBe(400);
    expect(written(bad.calls)).toEqual([]);
  });

  it("INV-MS10 (S10): DB 가 사유 길이·숫자 10자리로 거부하면 그 안내를 돌려준다", async () => {
    expect((await suspendMember(session("owner", "P0026").client, { memberId: MEMBER, ground: "payment_abuse", reason: "" })).body.message).toBe(SUSPEND_MESSAGE.reasonLength);
    expect((await unsuspendMember(session("owner", "P0027").client, { memberId: MEMBER, reason: "01012345678" })).body.message).toBe(SUSPEND_MESSAGE.reasonDigits);
  });

  it("INV-MS1: 이미 정지·정지 아님은 409, 운영자 계정·없는 회원은 404", async () => {
    expect((await suspendMember(session("owner", "P0023").client, { memberId: MEMBER, ground: "payment_abuse", reason: "x" })).body.message).toBe(SUSPEND_MESSAGE.alreadySuspended);
    expect((await unsuspendMember(session("owner", "P0023").client, { memberId: MEMBER, reason: "x" })).body.message).toBe(SUSPEND_MESSAGE.notSuspended);
    expect((await suspendMember(session("owner", "P0002").client, { memberId: MEMBER, ground: "payment_abuse", reason: "x" })).status).toBe(404);
  });
});
