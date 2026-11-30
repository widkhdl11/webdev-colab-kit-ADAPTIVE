// 연결 도장 — approval-signature INV-S16 (S16g·S16h) · 승인 도장 용도 — address-protection INV-P4 (a). node --test test/*.test.mjs

import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { createAdapter } from "../lib/adapters/index.mjs";
import { createHandler } from "../lib/app.mjs";
import { attest, attestationHolds, canonicalJson, envelopeHash, linkAttest, linkAttestationHolds } from "../lib/attestation.mjs";
import { loadConfig } from "../lib/config.mjs";

const TOKEN = "t".repeat(40);
const KEY = "k".repeat(48);
const env = { SIGN_ADAPTER: "test", GATEWAY_TOKEN: TOKEN, GATEWAY_ATTEST_KEY: KEY, LISTEN_HOST: "127.0.0.1", LISTEN_PORT: "8443" };

const CREATOR_A = "c0000000-0000-4000-8000-00000000000a";
const CREATOR_B = "c0000000-0000-4000-8000-00000000000b";
const LINK_REQ = "11111111-2222-4333-8444-555555555555";
const envelopeA = { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: "QUFB", iv: "QkJC", ciphertext: "Q0ND" };
const envelopeB = { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: "WFhY", iv: "WVlZ", ciphertext: "Wlpa" };
// DB(jsonb)를 거치면 키 순서가 바뀐다
const envelopeAReordered = { ciphertext: "Q0ND", alg: "RSA-OAEP-256+A256GCM", iv: "QkJC", v: 1, wrappedKey: "QUFB" };

/** 어댑터를 감싸 서명 요청(카카오톡 보내기)이 몇 번 불렸는지 센다 */
function countingAdapter(config) {
  const inner = createAdapter(config);
  const counter = { requested: 0 };
  return {
    counter,
    adapter: {
      ...inner,
      async requestSignature(input) {
        counter.requested++;
        return inner.requestSignature(input);
      },
      fetchResult: inner.fetchResult,
    },
  };
}

function start(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

describe("도장 계산 (INV-S16 연결 도장 · INV-P4 (a) 승인 도장)", () => {
  it("INV-S16: 봉투 해시는 키 순서와 상관없다 — 정규 JSON(키 정렬·공백 없음)의 SHA-256", () => {
    assert.equal(canonicalJson(envelopeAReordered), canonicalJson(envelopeA));
    assert.equal(canonicalJson({ b: [2, { d: 1, c: "x" }], a: null }), '{"a":null,"b":[2,{"c":"x","d":1}]}');
    assert.equal(envelopeHash(envelopeAReordered), envelopeHash(envelopeA));
    assert.match(envelopeHash(envelopeA), /^[0-9a-f]{64}$/);
    assert.notEqual(envelopeHash(envelopeA), envelopeHash(envelopeB));
  });

  it("INV-S16: 연결 도장은 base64url 43자이고 크리에이터·요청·봉투가 하나라도 다르면 달라진다", () => {
    const a = linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA });
    assert.match(a, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeAReordered }), a);
    assert.notEqual(linkAttest(KEY, { creatorId: CREATOR_B, requestId: LINK_REQ, envelope: envelopeA }), a);
    assert.notEqual(linkAttest(KEY, { creatorId: CREATOR_A, requestId: "other", envelope: envelopeA }), a);
    assert.notEqual(linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeB }), a);
    assert.notEqual(linkAttest("x".repeat(48), { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA }), a);
  });

  it("INV-S16 (실패경로): 구분자를 옮겨 붙여 같은 도장을 만들 수 없다(길이 접두)", () => {
    const a = attest(KEY, { requestId: "r1", plaintext: "a|b", signature: "c" });
    assert.notEqual(attest(KEY, { requestId: "r1", plaintext: "a", signature: "b|c" }), a);
    assert.notEqual(attest(KEY, { requestId: "r1|a", plaintext: "b", signature: "c" }), a);
  });

  it("INV-S16·INV-P4 (a) (실패경로): 용도 섞기 — 같은 재료라도 연결 도장과 승인 도장은 서로의 자리에서 맞지 않는다", () => {
    const link = linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA });
    const approval = attest(KEY, { requestId: LINK_REQ, plaintext: CREATOR_A, signature: envelopeHash(envelopeA) });
    assert.notEqual(link, approval);
    assert.equal(attestationHolds(KEY, { requestId: LINK_REQ, plaintext: CREATOR_A, signature: envelopeHash(envelopeA), attestation: link }), false);
    assert.equal(linkAttestationHolds(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA, attestation: approval }), false);
    assert.equal(linkAttestationHolds(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA, attestation: link }), true);
  });

  it("INV-S16·INV-P4 (a) (실패경로): 재료 칸을 겹치게 맞춰도(승인 재료 = 크리에이터·요청·봉투 해시) 용도가 달라 같은 도장이 나오지 않는다", () => {
    const hash = envelopeHash(envelopeA);
    const link = linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA });
    const lookalike = attest(KEY, { requestId: CREATOR_A, plaintext: LINK_REQ, signature: hash });
    assert.notEqual(lookalike, link);
    assert.equal(attestationHolds(KEY, { requestId: CREATOR_A, plaintext: LINK_REQ, signature: hash, attestation: link }), false);
  });

  it("INV-S16·INV-P4 (a): 계산식 고정 — HMAC-SHA256(판 · 용도 · 재료, 칸마다 「바이트 길이:값」) base64url", () => {
    const expected = (parts) =>
      crypto
        .createHmac("sha256", KEY)
        .update(["fankkuk-attest-v2", ...parts].map((p) => `${Buffer.byteLength(p, "utf8")}:${p}`).join(""), "utf8")
        .digest("base64url");
    assert.equal(linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA }), expected(["link", CREATOR_A, LINK_REQ, envelopeHash(envelopeA)]));
    assert.equal(attest(KEY, { requestId: "r1", plaintext: "원문", signature: "sig" }), expected(["approval", "r1", "원문", "sig"]));
    assert.equal(
      envelopeHash(envelopeA),
      crypto.createHash("sha256").update('{"alg":"RSA-OAEP-256+A256GCM","ciphertext":"Q0ND","iv":"QkJC","v":1,"wrappedKey":"QUFB"}', "utf8").digest("hex"),
    );
  });

  it("INV-S16 (실패경로): 비밀 값·도장·요청 ID 가 없으면 맞지 않는다", () => {
    const link = linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA });
    assert.equal(linkAttestationHolds(null, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA, attestation: link }), false);
    assert.equal(linkAttestationHolds(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA, attestation: undefined }), false);
    assert.equal(linkAttestationHolds(KEY, { creatorId: CREATOR_A, requestId: "", envelope: envelopeA, attestation: link }), false);
    assert.equal(linkAttestationHolds(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: null, attestation: link }), false);
  });
});

describe("HTTP — 용도와 연결 도장 (INV-S16 S16g·S16h)", () => {
  const config = loadConfig(env);
  const { adapter, counter } = countingAdapter(config);
  let server;
  let base;
  let otherServer; // 같은 어댑터, 기억이 빈 다른 처리기 — 재시작 흉내
  let otherBase;
  before(async () => {
    server = await start(createHandler({ config, adapter, log: () => {} }));
    base = `http://127.0.0.1:${server.address().port}`;
    otherServer = await start(createHandler({ config, adapter, log: () => {} }));
    otherBase = `http://127.0.0.1:${otherServer.address().port}`;
  });
  after(() => {
    server.close();
    otherServer.close();
  });

  const call = (path, body, at = base) =>
    fetch(`${at}${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) });

  let seq = 0;
  const newId = () => `req_${Date.now()}_${seq++}`;

  async function request(purpose, signer, requestId = newId()) {
    const res = await call("/v1/sign/requests", { requestId, plaintext: `plain-${requestId}`, requestMessage: "팬꾹 승인 서명 연결", purpose, signer });
    return { res, requestId };
  }
  async function result(requestId, txId, at = base) {
    return call(`/v1/sign/requests/${requestId}/result`, { txId, plaintext: `plain-${requestId}` }, at);
  }
  const stampA = () => linkAttest(KEY, { creatorId: CREATOR_A, requestId: LINK_REQ, envelope: envelopeA });
  const linkedSigner = (over = {}) => ({ envelope: envelopeAReordered, creatorId: CREATOR_A, linkRequestId: LINK_REQ, linkAttestation: stampA(), ...over });

  it("INV-S16 S16h: 연결 서명 결과에 연결 도장(용도 link · 크리에이터 · 요청 ID · 봉투 해시)이 실리고 승인 도장은 없다", async () => {
    const { res, requestId } = await request("link", { envelope: envelopeA, creatorId: CREATOR_A });
    assert.equal(res.status, 201);
    const body = await (await result(requestId, (await res.json()).txId)).json();
    assert.equal(body.state, "signed");
    assert.equal(body.linkAttestation, linkAttest(KEY, { creatorId: CREATOR_A, requestId, envelope: envelopeA }));
    assert.equal(body.attestation, undefined);
  });

  it("INV-S16 S16g: 맞는 연결 도장(키 순서가 바뀐 봉투)이면 승인 요청이 나가고, 결과에는 용도 approval 승인 도장만", async () => {
    const { res, requestId } = await request("approval", linkedSigner());
    assert.equal(res.status, 201);
    const body = await (await result(requestId, (await res.json()).txId)).json();
    assert.equal(body.attestation, attest(KEY, { requestId, plaintext: body.signedPlaintext, signature: body.signature }));
    assert.equal(body.linkAttestation, undefined);
  });

  it("INV-P22·INV-S16: 주소 등록 서명은 연결 도장을 확인하고, 결과에는 도장이 없다(용도 address)", async () => {
    const { res, requestId } = await request("address", linkedSigner());
    assert.equal(res.status, 201);
    const body = await (await result(requestId, (await res.json()).txId)).json();
    assert.equal(body.state, "signed");
    assert.equal(body.attestation, undefined);
    assert.equal(body.linkAttestation, undefined);
  });

  for (const [label, signer] of [
    ["S16g 봉투를 바꿔 넣음", () => linkedSigner({ envelope: envelopeB })],
    ["S16g 다른 크리에이터의 진짜 봉투·도장을 옮겨 적음", () => linkedSigner({ creatorId: CREATOR_B })],
    ["연결 요청 ID 가 다름", () => linkedSigner({ linkRequestId: "99999999-2222-4333-8444-555555555555" })],
    ["도장 없음", () => linkedSigner({ linkAttestation: undefined })],
    ["연결 요청 ID 없음", () => linkedSigner({ linkRequestId: undefined })],
    ["용도 섞기 — 승인 도장을 연결 도장 자리에", () => linkedSigner({ linkAttestation: attest(KEY, { requestId: LINK_REQ, plaintext: "p", signature: "s" }) })],
  ]) {
    for (const purpose of ["approval", "address"]) {
      it(`INV-S16 (실패경로): ${label} — ${purpose} 요청은 409 link_attestation_mismatch, 카카오톡을 보내지 않는다`, async () => {
        const before = counter.requested;
        const { res } = await request(purpose, signer());
        assert.equal(res.status, 409);
        assert.deepEqual(await res.json(), { error: "link_attestation_mismatch" });
        assert.equal(counter.requested, before);
      });
    }
  }

  it("INV-S16 (실패경로): 용도가 없거나 모르는 값이면 400 — 옛 앱 + 새 게이트웨이는 닫힌 쪽", async () => {
    for (const purpose of [undefined, "", "signup", "LINK", 1]) {
      const before = counter.requested;
      const { res } = await request(purpose, { envelope: envelopeA, creatorId: CREATOR_A });
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: "invalid_purpose" });
      assert.equal(counter.requested, before);
    }
  });

  it("INV-S16 (실패경로): 연결 요청에 크리에이터 ID·봉투가 없으면 400 — 도장 재료 없이 서명을 보내지 않는다", async () => {
    for (const signer of [{ envelope: envelopeA }, { creatorId: CREATOR_A }, { creatorId: CREATOR_A, envelope: "x" }]) {
      const before = counter.requested;
      const { res } = await request("link", signer);
      assert.equal(res.status, 400);
      assert.equal(counter.requested, before);
    }
  });

  it("INV-S16 (실패경로): 요청을 기억하지 못하면(재시작) 결과에 도장을 싣지 않는다 — 앱이 연결·승인을 거부한다", async () => {
    for (const [purpose, signer] of [
      ["link", { envelope: envelopeA, creatorId: CREATOR_A }],
      ["approval", linkedSigner()],
    ]) {
      const { res, requestId } = await request(purpose, signer);
      assert.equal(res.status, 201);
      const body = await (await result(requestId, (await res.json()).txId, otherBase)).json();
      assert.equal(body.state, "signed");
      assert.equal(body.linkAttestation, undefined);
      assert.equal(body.attestation, undefined);
    }
  });
});

describe("HTTP — 도장 비밀 값이 없으면 (INV-S16·INV-P4 (a))", () => {
  it("INV-S16 (실패경로): 어떤 용도든 503 adapter_not_ready, 카카오톡을 보내지 않는다", async () => {
    const config = loadConfig({ ...env, GATEWAY_ATTEST_KEY: undefined });
    const { adapter, counter } = countingAdapter(config);
    const server = await start(createHandler({ config, adapter, log: () => {} }));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      for (const purpose of ["link", "approval", "address"]) {
        const res = await fetch(`${base}/v1/sign/requests`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` },
          body: JSON.stringify({ requestId: "r1", plaintext: "p", requestMessage: "m", purpose, signer: { envelope: envelopeA, creatorId: CREATOR_A, linkRequestId: LINK_REQ, linkAttestation: "x".repeat(43) } }),
        });
        assert.equal(res.status, 503);
      }
      assert.equal(counter.requested, 0);
    } finally {
      server.close();
    }
  });
});
