import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  creatorActorOf,
  deleteTestOrders,
  ensureApprovalAddress,
  psql,
  psqlError,
  recordSignTx,
  settleArgs,
  signedInClient,
  startSignRpc,
  testLinkAttestation,
} from "./helpers";
import { fanSetsWaybill, paidGift, receiveAndLabel, waybill } from "./office-helpers";
import { createTestCreator, removeTestCreator, TEST_CREATOR } from "./test-creator";

// 승인 도장 표·함수 — address-protection INV-P4 (a), approval-signature INV-S12 (마이그레이션 20261130000001).
// 게이트웨이가 승인 서명 결과에 찍은 도장을 앱이 승인보다 먼저 적는다. DB 는 도장 값을 검증하지 않고(비밀 값이 없다) 꼴·주인·추가만을 지킨다.
// 송장 출력 때 게이트웨이가 다시 계산할 재료(서명 요청 ID·도장)가 invoice_print_context 에 실린다.

const OTHER_ACTOR = "00000000-0000-4000-a000-000000000012"; // 모모(다른 크리에이터)

beforeAll(() => {
  deleteTestOrders();
  removeTestCreator();
  createTestCreator();
});

afterAll(() => {
  deleteTestOrders();
  removeTestCreator();
});

/** 결제를 마친 시험 크리에이터 주문에 카카오 방식 서명 요청을 만들고 거래 ID 까지 적는다(승인 전) */
async function kakaoSignRequest() {
  const g = await paidGift(1, TEST_CREATOR.creatorId);
  ensureApprovalAddress(g.requestId);
  const actor = creatorActorOf(g.requestId)!;
  const started = await startSignRpc(g.requestId, actor, "kakao");
  expect(started.result).toBe("started");
  const signId = started.sign_request_id!;
  expect(await recordSignTx(signId, actor, `tx_${signId.slice(0, 8)}`)).toBe("recorded");
  return { ...g, actor, signId, plaintext: started.plaintext! };
}

async function record(actor: string | null, signId: string, attestation: string | null) {
  const r = await adminClient().rpc("record_approval_attestation", { p_actor_id: actor, p_sign_request_id: signId, p_attestation: attestation });
  if (r.error) throw new Error(`record_approval_attestation: ${r.error.message}`);
  return r.data as string;
}

describe("INV-P4 (a): 승인 도장 적기 — record_approval_attestation 다섯 결과", () => {
  it("INV-P4 (a): 처음은 recorded, 같은 값이면 already, 다른 값이면 conflict(덮어쓰지 않는다)", async () => {
    const s = await kakaoSignRequest();
    const stamp = testLinkAttestation();
    expect(await record(s.actor, s.signId, stamp)).toBe("recorded");
    expect(await record(s.actor, s.signId, stamp)).toBe("already");
    expect(await record(s.actor, s.signId, testLinkAttestation())).toBe("conflict");
    expect(psql(`select attestation from public.approval_attestations where sign_request_id = '${s.signId}'`)).toBe(stamp);
  });

  it("INV-P4 (실패경로 a): 남의 요청·없는 요청·가짜 방식 요청은 not_found — 적히지 않는다", async () => {
    const s = await kakaoSignRequest();
    expect(await record(OTHER_ACTOR, s.signId, testLinkAttestation())).toBe("not_found");
    expect(await record(null, s.signId, testLinkAttestation())).toBe("not_found");
    expect(await record(s.actor, crypto.randomUUID(), testLinkAttestation())).toBe("not_found");
    const fake = await paidGift(1, TEST_CREATOR.creatorId);
    ensureApprovalAddress(fake.requestId);
    const f = await startSignRpc(fake.requestId, s.actor, "fake");
    expect(await record(s.actor, f.sign_request_id!, testLinkAttestation())).toBe("not_found");
    expect(psql(`select count(*) from public.approval_attestations where sign_request_id in ('${s.signId}', '${f.sign_request_id}')`)).toBe("0");
  });

  it("INV-P4 (실패경로 a): 꼴이 틀린 도장(43자 base64url 아님·빈 값)은 bad_attestation", async () => {
    const s = await kakaoSignRequest();
    for (const bad of [null, "", "short", `${"A".repeat(42)}+`, "A".repeat(44)]) {
      expect(await record(s.actor, s.signId, bad), String(bad)).toBe("bad_attestation");
    }
  });

  it("INV-P4 (실패경로 a): 적힌 도장은 고치거나 지울 수 없다(추가만)", async () => {
    const s = await kakaoSignRequest();
    expect(await record(s.actor, s.signId, testLinkAttestation())).toBe("recorded");
    expect(psqlError(`update public.approval_attestations set attestation = '${testLinkAttestation()}' where sign_request_id = '${s.signId}'`)).toMatch(/추가만/);
    expect(psqlError(`delete from public.approval_attestations where sign_request_id = '${s.signId}'`)).toMatch(/추가만/);
  });

  it("INV-P4 (실패경로 a): 화면 쪽 키(로그인한 크리에이터)로는 표를 읽지도 함수를 부르지도 못한다", async () => {
    const s = await kakaoSignRequest();
    expect(await record(s.actor, s.signId, testLinkAttestation())).toBe("recorded");
    const me = await signedInClient(TEST_CREATOR.loginId);
    expect((await me.from("approval_attestations").select("*")).error?.code).toBe("42501");
    expect((await me.rpc("record_approval_attestation", { p_actor_id: s.actor, p_sign_request_id: s.signId, p_attestation: testLinkAttestation() })).error).not.toBeNull();
  });
});

describe("INV-P4 (a): 송장 출력 재료에 서명 요청 ID 와 도장", () => {
  it("INV-P4 (a): 카카오로 승인된 상자의 invoice_print_context 에 sign_request_id·attestation 이 실린다", async () => {
    const s = await kakaoSignRequest();
    const stamp = testLinkAttestation();
    expect(await record(s.actor, s.signId, stamp)).toBe("recorded");
    const settled = await adminClient().rpc(
      "settle_approval_sign",
      settleArgs(s.signId, s.actor, s.plaintext, { p_method: "kakao", p_signature: Buffer.from("kakao-signed-data").toString("base64") }),
    );
    expect(settled.error).toBeNull();
    expect(settled.data).toBe("approved");
    const no = waybill();
    await fanSetsWaybill(s.boxIds[0]!, no);
    const qr = await receiveAndLabel(await signedInClient("fankkuk_staff"), no);
    const ctx = JSON.parse(psql(`set role address_decryptor; select public.invoice_print_context('${qr}')::text;`).split(/\r?\n/).pop() ?? "null") as Record<string, unknown>;
    expect(ctx.signer_method).toBe("kakao");
    expect(ctx.sign_request_id).toBe(s.signId);
    expect(ctx.attestation).toBe(stamp);
  });
});
