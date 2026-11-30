import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  adminClient,
  creatorActorOf,
  deleteTestOrders,
  deleteTestSignups,
  ensureApprovalAddress,
  linkTestSignature,
  linkTestSignatureWithoutStamp,
  payTestOrder,
  psql,
  psqlError,
  registerTestOrder,
  signedInClient,
  startSignRpc,
  TEST_SIGNUP_PHONE_PREFIX,
  testLinkAttestation,
  testPhoneHash,
} from "./helpers";
import { createTestCreator, removeTestCreator, TEST_CREATOR } from "./test-creator";

// 승인 서명 연결 도장 — approval-signature INV-S16 「연결 도장」 (S16f·S16h). manual/0041 이 적용돼 있어야 한다(사람이 적용).
// DB 는 도장 값을 검증하지 못한다(비밀 값은 게이트웨이에만) — 여기서 보는 것은 두 가지다:
//   ① 도장 없는 연결은 연결 여부를 읽는 모든 곳에서 미연결과 같다(한 판정 함수) ② 도장은 연결 기록과 한 처리에서만 적히고, 없거나 꼴이 틀리면 연결되지 않는다.
// 도장 값이 맞는지(S16g)는 게이트웨이 시험(sign-gateway/test/link-attestation.test.mjs)이 본다.

const ACTOR = TEST_CREATOR.profileId;
const CREATOR = TEST_CREATOR.creatorId;
const ipHash = () => randomBytes(32).toString("hex");

function envelope(): Record<string, unknown> {
  const b64 = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("base64");
  return { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: b64(256), iv: b64(12), ciphertext: b64(48) };
}

const linkRow = () =>
  psql(`select coalesce((select coalesce(link_request_id::text, '-') || '|' || coalesce(attestation, '-') from pii.signature_links where creator_id = '${CREATOR}'), '')`);

async function myLink(): Promise<boolean> {
  const me = await signedInClient(TEST_CREATOR.loginId);
  const r = await me.rpc("my_signature_link");
  if (r.error) throw new Error(`my_signature_link: ${r.error.message}`);
  return Boolean((r.data as { linked: boolean }[])[0]?.linked);
}
const publicLinked = async () => (await adminClient().rpc("creator_signature_linked", { p_creator: CREATOR })).data;

/** 설정 연결 요청을 만들고 거래 ID 까지(앱 서버와 같은 순서) */
async function startLink() {
  const r = await adminClient().rpc("start_signature_link", { p_actor_id: ACTOR, p_envelope: envelope(), p_method: "fake", p_ip_hash: ipHash() });
  if (r.error) throw new Error(`start_signature_link: ${r.error.message}`);
  const row = (r.data as { result: string; request_id: string; payload: string }[])[0]!;
  expect(row.result).toBe("started");
  const t = await adminClient().rpc("record_signature_link_tx", { p_actor_id: ACTOR, p_request_id: row.request_id, p_tx_id: `fake-${row.request_id}` });
  expect(t.data).toBe("recorded");
  return row;
}

async function settleLink(requestId: string, payload: string, stamp: string | null) {
  const r = await adminClient().rpc("settle_signature_link", {
    p_actor_id: ACTOR,
    p_request_id: requestId,
    p_outcome: "signed",
    p_signed_content: payload,
    p_method: "fake",
    p_link_attestation: stamp,
  });
  if (r.error) throw new Error(`settle_signature_link: ${r.error.message}`);
  return (r.data as { result: string }[])[0]!.result;
}

async function startAddressSign() {
  const r = await adminClient().rpc("start_creator_address_sign", {
    p_actor_id: ACTOR,
    p_envelope: envelope(),
    p_label: "home",
    p_region: "none",
    p_method: "fake",
    p_resend: false,
  });
  if (r.error) throw new Error(`start_creator_address_sign: ${r.error.message}`);
  return (r.data as Record<string, unknown>[])[0]!;
}

const orderTo = () => registerTestOrder(1, { creatorId: CREATOR });

beforeAll(() => {
  deleteTestOrders();
  removeTestCreator();
  createTestCreator();
});
beforeEach(() => {
  psql(`delete from pii.signature_link_requests where creator_id = '${CREATOR}'; delete from pii.creator_address_sign_requests where creator_id = '${CREATOR}'; delete from pii.creator_addresses where creator_id = '${CREATOR}';`);
  linkTestSignature(CREATOR);
});
afterAll(() => {
  deleteTestOrders();
  deleteTestSignups();
  removeTestCreator();
});

describe("(manual/0041 뒤) INV-S16 S16f: 도장 없는 연결은 미연결과 똑같다", () => {
  it("INV-S16 S16f: 도장 있는 연결이면 본인 읽기·공개 읽기 모두 연결됨 — 대조군", async () => {
    expect(linkRow()).toMatch(/^[0-9a-f-]{36}\|[A-Za-z0-9_-]{43}$/);
    expect(await myLink()).toBe(true);
    expect(await publicLinked()).toBe(true);
  });

  it("INV-S16 S16f (실패경로): 본인 연결 여부(설정 「연결됨」·처리할 일 줄)와 공개 연결 여부(링크 페이지)가 미연결", async () => {
    linkTestSignatureWithoutStamp(CREATOR);
    expect(linkRow()).toBe("-|-");
    expect(await myLink()).toBe(false);
    expect(await publicLinked()).toBe(false);
  });

  it("INV-S16 S16f (실패경로): 주문 생성이 FKS16 으로 거부된다 — 도장이 있으면 들어간다", async () => {
    linkTestSignatureWithoutStamp(CREATOR);
    await expect(orderTo()).rejects.toThrow(/승인 서명 연결 전/);
    linkTestSignature(CREATOR);
    await expect(orderTo()).resolves.toMatchObject({ orderNo: expect.stringMatching(/^FC-T/) });
  });

  it("INV-S16 S16f (실패경로): 승인 서명 시작은 not_linked — 서명 요청이 생기지 않는다. 도장이 있으면 started 와 함께 연결 도장을 돌려준다", async () => {
    const o = await orderTo();
    const requestId = await payTestOrder(o);
    ensureApprovalAddress(requestId);
    const actor = creatorActorOf(requestId);
    linkTestSignatureWithoutStamp(CREATOR);
    expect((await startSignRpc(requestId, actor)).result).toBe("not_linked");
    expect(psql(`select count(*) from public.approval_sign_requests where approval_request_id = '${requestId}'`)).toBe("0");

    linkTestSignature(CREATOR);
    const [linkReq, stamp] = linkRow().split("|");
    const started = (await startSignRpc(requestId, actor)) as Record<string, unknown>;
    expect(started.result).toBe("started");
    expect(started.link_request_id).toBe(linkReq);
    expect(started.link_attestation).toBe(stamp);
  });

  it("INV-S16 S16f·INV-P22 (실패경로): 주소 등록 서명 시작은 not_linked — 도장이 있으면 started 와 함께 연결 도장을 돌려준다", async () => {
    linkTestSignatureWithoutStamp(CREATOR);
    expect((await startAddressSign()).result).toBe("not_linked");
    expect(psql(`select count(*) from pii.creator_address_sign_requests where creator_id = '${CREATOR}'`)).toBe("0");

    linkTestSignature(CREATOR);
    const [linkReq, stamp] = linkRow().split("|");
    const started = await startAddressSign();
    expect(started.result).toBe("started");
    expect(started.link_request_id).toBe(linkReq);
    expect(started.link_attestation).toBe(stamp);
  });

  it("INV-S16 S16f: 연결 화면에서 시험 서명을 마치면 도장과 함께 다시 연결된다", async () => {
    linkTestSignatureWithoutStamp(CREATOR);
    const req = await startLink();
    const stamp = testLinkAttestation();
    expect(await settleLink(req.request_id, req.payload, stamp)).toBe("linked");
    expect(linkRow()).toBe(`${req.request_id}|${stamp}`);
    expect(await myLink()).toBe(true);
  });
});

describe("(manual/0041 뒤) INV-S16 S16h: 연결 기록과 도장은 한 처리에서", () => {
  it("INV-S16 S16h: 설정 연결 — 도장과 함께 settle 하면 연결되고 도장·연결 요청 ID 가 저장된다. 다시 연결하면 봉투와 함께 둘 다 바뀐다", async () => {
    psql(`delete from pii.signature_links where creator_id = '${CREATOR}'`);
    const a = await startLink();
    const stampA = testLinkAttestation();
    expect(await settleLink(a.request_id, a.payload, stampA)).toBe("linked");
    expect(linkRow()).toBe(`${a.request_id}|${stampA}`);
    const envA = psql(`select envelope::text from pii.signature_links where creator_id = '${CREATOR}'`);

    const b = await startLink();
    const stampB = testLinkAttestation();
    expect(await settleLink(b.request_id, b.payload, stampB)).toBe("linked");
    expect(linkRow()).toBe(`${b.request_id}|${stampB}`);
    expect(psql(`select envelope::text from pii.signature_links where creator_id = '${CREATOR}'`)).not.toBe(envA);
  });

  it("INV-S16 S16h (실패경로): 도장이 없거나 꼴이 틀린 settle 은 failed — 연결되지 않고 그 요청은 끝난다", async () => {
    for (const bad of [null, "", "short", `${"A".repeat(42)}+`, "A".repeat(44)]) {
      psql(`delete from pii.signature_links where creator_id = '${CREATOR}'; delete from pii.signature_link_requests where creator_id = '${CREATOR}'`);
      const req = await startLink();
      expect(await settleLink(req.request_id, req.payload, bad), String(bad)).toBe("failed");
      expect(linkRow(), String(bad)).toBe("");
      expect(psql(`select state from pii.signature_link_requests where id = '${req.request_id}'`)).toBe("failed");
      expect(await publicLinked()).toBe(false);
    }
  });

  it("INV-S16 S16h (실패경로): 표가 도장 꼴·짝을 지킨다 — 꼴 틀린 도장, 요청 ID 없는 도장은 적히지 않는다", () => {
    expect(psqlError(`update pii.signature_links set attestation = 'short' where creator_id = '${CREATOR}'`)).toMatch(/signature_links_attestation_shape/);
    expect(psqlError(`update pii.signature_links set link_request_id = null where creator_id = '${CREATOR}'`)).toMatch(/signature_links_attestation_pair/);
  });

  it("INV-S16 S16h (실패경로): 옛 다섯 인자 결과 적기 함수는 없다 — 도장 없이 연결을 적는 길이 남지 않는다", async () => {
    const req = await startLink();
    const old = await adminClient().rpc("settle_signature_link", { p_actor_id: ACTOR, p_request_id: req.request_id, p_outcome: "signed", p_signed_content: req.payload, p_method: "fake" });
    expect(old.error).not.toBeNull();
    const oldSignup = await adminClient().rpc("settle_signup_sign", { p_ticket: crypto.randomUUID(), p_request_id: crypto.randomUUID(), p_outcome: "failed", p_signed_content: null, p_method: "fake" });
    expect(oldSignup.error).not.toBeNull();
  });

  describe("가입 길(가입 3단계 서명)", () => {
    const phone = () => `${TEST_SIGNUP_PHONE_PREFIX}${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;

    async function signupRequest() {
      const ticket = crypto.randomUUID();
      const creatorId = crypto.randomUUID();
      const r = await adminClient().rpc("start_signup_sign", {
        p_ticket: ticket,
        p_prev_ticket: null,
        p_creator_id: creatorId,
        p_phone_hash: testPhoneHash(phone()),
        p_ip_hash: ipHash(),
        p_envelope: envelope(),
        p_method: "fake",
      });
      if (r.error) throw new Error(`start_signup_sign: ${r.error.message}`);
      const row = (r.data as { result: string; request_id: string; payload: string }[])[0]!;
      expect(row.result).toBe("started");
      const t = await adminClient().rpc("record_signup_sign_tx", { p_ticket: ticket, p_request_id: row.request_id, p_tx_id: `fake-${row.request_id}` });
      expect(t.data).toBe("recorded");
      return { ticket, creatorId, requestId: row.request_id, payload: row.payload };
    }
    async function settleSignup(s: { ticket: string; requestId: string; payload: string }, stamp: string | null) {
      const r = await adminClient().rpc("settle_signup_sign", {
        p_ticket: s.ticket,
        p_request_id: s.requestId,
        p_outcome: "signed",
        p_signed_content: s.payload,
        p_method: "fake",
        p_link_attestation: stamp,
      });
      if (r.error) throw new Error(`settle_signup_sign: ${r.error.message}`);
      return (r.data as { result: string }[])[0]!.result;
    }

    it("INV-S16 S16h: 도장과 함께면 verified 이고 도장이 그 요청 줄에 남는다(계정을 만들 때 연결 기록으로 옮긴다)", async () => {
      const s = await signupRequest();
      const stamp = testLinkAttestation();
      expect(await settleSignup(s, stamp)).toBe("verified");
      expect(psql(`select link_attestation from pii.signup_sign_requests where id = '${s.requestId}'`)).toBe(stamp);
    });

    it("INV-S16 S16h (실패경로): 도장이 없거나 꼴이 틀리면 failed — 확인 줄이 생기지 않는다", async () => {
      for (const bad of [null, "short"]) {
        const s = await signupRequest();
        expect(await settleSignup(s, bad), String(bad)).toBe("failed");
        expect(psql(`select count(*) from pii.phone_verifications where id = '${s.ticket}'`)).toBe("0");
      }
    });

    it("INV-S16 S16h (실패경로): 검증된 요청이라도 도장이 없으면 계정 만들기의 연결 단계가 FKU01 로 멈춘다 — 연결 기록이 생기지 않는다", async () => {
      const s = await signupRequest();
      expect(await settleSignup(s, testLinkAttestation())).toBe("verified");
      psql(`update pii.signup_sign_requests set link_attestation = null where id = '${s.requestId}'`);
      expect(psqlError(`select pii.signup_sign_link('${s.creatorId}'::uuid, '${s.ticket}'::uuid)`)).toMatch(/FKU01|본인 확인을 쓸 수 없다/);
      expect(psql(`select count(*) from pii.signature_links where creator_id = '${s.creatorId}'`)).toBe("0");
    });
  });
});
