// 송장 출력 때 저장된 카카오 서명 재검증 — address-protection INV-P4 (a).
// DB 에 method='kakao' 줄·서명값·원문을 심어도 주소가 열리지 않아야 한다: 승인 때 게이트웨이가 찍은 확인 도장(GATEWAY_ATTEST_KEY 로 만든 HMAC)이
// 그 요청 ID·원문·서명값으로 다시 계산한 값과 같고, 서명문에서 꺼낸(감싼 틀을 벗긴) 원문이 그 주문 서명 요청의 원문과 같을 때만 true.
// 카카오 인증기관 인증서(DREAM_CA_FILE)를 설정하면 서명 값·체인·폐기까지 함께 본다(선택 — 출시 설정에는 없다, 2026-11-30).

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import crypto from "node:crypto";
import { attest, linkAttestFromHash } from "../lib/attestation.mjs";
import { loadConfig, ConfigError } from "../lib/config.mjs";
import { createStoredSignatureVerifier, loadStoredSignatureVerifier } from "../lib/stored-signature.mjs";
import { makeCert, makeOcspResponse, makePki, makeSignedData } from "./helpers/pki.mjs";

const PLAINTEXT = "팬꾹 선물 수령 승인\n주문번호: FC-AAAAA\n보낸 팬: 별빛\n선물: 꽃 1상자";
const REQUEST_ID = "6f2d1c1e-0000-4000-8000-000000000001";
const KEY = "k".repeat(48);
const kakaoWrapped = (plain) => JSON.stringify({ txId: "tx_1", data: JSON.stringify(Object.fromEntries([["서명원문", plain]])) });

describe("INV-P4 (a): 저장된 카카오 서명 재검증 — 확인 도장", () => {
  const pki = makePki();
  const okPost = async (_url, body) => makeOcspResponse({ request: body, responderKey: pki.ca.key });
  const sign = (content, signer = pki.leaf, extra = {}) =>
    makeSignedData({ content: Buffer.from(content, "utf8"), signer, ...extra }).toString("base64");
  /** 승인 때 게이트웨이가 돌려준 값 그대로의 기록 */
  const record = (over = {}) => {
    const signature = over.signature ?? sign(kakaoWrapped(PLAINTEXT));
    const base = { requestId: REQUEST_ID, plaintext: PLAINTEXT, signature };
    return { ...base, attestation: attest(KEY, base), ...over };
  };

  describe("인증기관 인증서 없음(출시 설정)", () => {
    const verify = createStoredSignatureVerifier({ attestKey: KEY, anchors: null, ocspPost: async () => assert.fail("OCSP 를 묻지 않는다") });

    it("INV-P4 (a): 도장이 맞고 서명문 속 원문이 그 원문과 같으면 true", async () => {
      assert.equal(await verify(record()), true);
      const bare = sign(PLAINTEXT);
      assert.equal(await verify(record({ signature: bare, attestation: attest(KEY, { requestId: REQUEST_ID, plaintext: PLAINTEXT, signature: bare }) })), true);
    });

    it("INV-P4 (실패경로 a): 도장이 없거나 꼴이 틀리면 false — DB 에 심은 줄", async () => {
      for (const attestation of [undefined, null, "", "x", attest("other-key".repeat(5), record())]) {
        assert.equal(await verify(record({ attestation })), false, String(attestation));
      }
    });

    it("INV-P4 (실패경로 a)·INV-S16: 용도가 다른 도장(연결 도장)·용도 없는 옛 꼴(v1) 도장은 승인 도장 자리에서 맞지 않는다", async () => {
      const r = record();
      // 같은 비밀 값으로 찍은 연결 도장 — 용도가 link 라 승인 재료와 같은 값을 넣어도 다르다
      const linkStamp = linkAttestFromHash(KEY, r.plaintext, r.requestId, r.signature);
      assert.equal(await verify({ ...r, attestation: linkStamp }), false);
      // 2026-11-30 이전 꼴: (판 · 요청 ID · 원문 해시 · 서명값 해시)를 줄바꿈으로 이은 HMAC
      const hex = (t) => crypto.createHash("sha256").update(t, "utf8").digest("hex");
      const v1 = crypto
        .createHmac("sha256", KEY)
        .update(["fankkuk-approval-attest-v1", r.requestId, hex(r.plaintext), hex(r.signature)].join("\n"), "utf8")
        .digest("base64url");
      assert.equal(await verify({ ...r, attestation: v1 }), false);
    });

    it("INV-P4 (실패경로 a): 도장은 진짜라도 요청 ID·원문·서명값 중 하나를 바꾸면 false — 다른 상자의 도장을 옮겨 오지 못한다", async () => {
      const r = record();
      assert.equal(await verify({ ...r, requestId: "6f2d1c1e-0000-4000-8000-000000000002" }), false);
      const other = PLAINTEXT.replace("FC-AAAAA", "FC-BBBBB");
      assert.equal(await verify({ ...r, plaintext: other }), false);
      const otherSig = sign(PLAINTEXT); // 같은 원문을 담은 다른 서명문(감싸지 않은 꼴)
      assert.notEqual(otherSig, r.signature);
      assert.equal(await verify({ ...r, signature: otherSig }), false);
    });

    it("INV-P4 (실패경로 a): 도장이 맞게 계산돼도 서명문 속 원문이 다르거나 서명문 꼴이 틀리면 false", async () => {
      const other = PLAINTEXT.replace("FC-AAAAA", "FC-BBBBB");
      assert.equal(await verify(withSig(sign(kakaoWrapped(other)), PLAINTEXT)), false);
      for (const fake of ["x", "fake-signature", "AAAA", Buffer.from("not der").toString("base64"), "!!!"]) {
        assert.equal(await verify(withSig(fake, PLAINTEXT)), false, fake);
      }
    });

    it("INV-P4 (실패경로 a): 도장 비밀 값이 설정되지 않았으면 무엇이든 false", async () => {
      const none = createStoredSignatureVerifier({ attestKey: null, anchors: null, ocspPost: okPost });
      assert.equal(await none(record()), false);
    });
  });

  /** 서명값 sig 로 도장까지 맞게 계산한 기록(원문 대조만 남긴다) */
  function withSig(signature, plaintext) {
    const base = { requestId: REQUEST_ID, plaintext, signature };
    return { ...base, attestation: attest(KEY, base) };
  }

  describe("인증기관 인증서 설정함(선택)", () => {
    const verify = createStoredSignatureVerifier({ attestKey: KEY, anchors: [pki.ca.x509], ocspPost: okPost });

    it("INV-P4 (a): 도장·체인·서명·폐기가 맞으면 true, 도장이 틀리면 체인이 맞아도 false", async () => {
      assert.equal(await verify(record()), true);
      assert.equal(await verify(record({ attestation: "x" })), false);
    });

    it("INV-P4 (실패경로 a): 다른 인증기관·훼손된 서명·폐기·폐기 조회 실패면 false", async () => {
      const otherCa = makeCert({ cn: "Other CA", ca: true });
      const leaf = makeCert({ cn: "signer", issuer: otherCa, ocspUrl: "https://ocsp.kakao.com/ocsp" });
      assert.equal(await verify(withSig(sign(kakaoWrapped(PLAINTEXT), leaf), PLAINTEXT)), false);
      assert.equal(await verify(withSig(sign(kakaoWrapped(PLAINTEXT), pki.leaf, { tamper: "signature" }), PLAINTEXT)), false);
      const revoked = createStoredSignatureVerifier({
        attestKey: KEY,
        anchors: [pki.ca.x509],
        ocspPost: async (_url, body) => makeOcspResponse({ request: body, responderKey: pki.ca.key, status: "revoked" }),
      });
      assert.equal(await revoked(record()), false);
      const down = createStoredSignatureVerifier({ attestKey: KEY, anchors: [pki.ca.x509], ocspPost: async () => assert.fail("x") });
      assert.equal(await down(record()), false);
    });
  });

  it("설정으로 만든다 — 도장 비밀 값(GATEWAY_ATTEST_KEY)이 없으면 ok: false, 인증기관 인증서는 선택(적었는데 못 읽으면 ok: false)", async () => {
    const env = { SIGN_ADAPTER: "test", GATEWAY_TOKEN: "t".repeat(40), LISTEN_HOST: "127.0.0.1", LISTEN_PORT: "8443" };
    const noKey = loadStoredSignatureVerifier(loadConfig(env));
    assert.equal(noKey.ok, false);
    assert.match(noKey.reason, /GATEWAY_ATTEST_KEY/);

    const withKey = loadStoredSignatureVerifier(loadConfig({ ...env, GATEWAY_ATTEST_KEY: KEY }));
    assert.equal(withKey.ok, true);
    assert.equal(await withKey.verify(record()), true);
    assert.equal(await withKey.verify(record({ attestation: "x" })), false);

    assert.equal(loadStoredSignatureVerifier(loadConfig({ ...env, GATEWAY_ATTEST_KEY: KEY, DREAM_CA_FILE: path.join(os.tmpdir(), "no-such-ca.pem") })).ok, false);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stored-sig-"));
    try {
      const caFile = path.join(dir, "ca.pem");
      fs.writeFileSync(caFile, pki.ca.pem);
      const posted = [];
      const r = loadStoredSignatureVerifier(loadConfig({ ...env, GATEWAY_ATTEST_KEY: KEY, DREAM_CA_FILE: caFile }), {
        request: async (url, opts) => {
          posted.push({ url, allowedHosts: opts.allowedHosts });
          return { status: 200, rawBody: makeOcspResponse({ request: opts.body, responderKey: pki.ca.key }) };
        },
      });
      assert.equal(r.ok, true);
      assert.equal(await r.verify(record()), true);
      // 폐기 조회는 허용 목록 통로로 나간다
      assert.equal(posted.length, 1);
      assert.equal(posted[0].url, "https://ocsp.kakao.com/ocsp");
      assert.ok(Array.isArray(posted[0].allowedHosts));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("설정 검사: GATEWAY_ATTEST_KEY 는 32자 이상, 자리표시(__FILL_ME__)는 빈 값", () => {
    const env = { SIGN_ADAPTER: "test", GATEWAY_TOKEN: "t".repeat(40), LISTEN_HOST: "127.0.0.1", LISTEN_PORT: "8443" };
    assert.throws(() => loadConfig({ ...env, GATEWAY_ATTEST_KEY: "short" }), ConfigError);
    assert.equal(loadConfig({ ...env, GATEWAY_ATTEST_KEY: "__FILL_ME__" }).attestKey, null);
    assert.equal(loadConfig({ ...env, GATEWAY_ATTEST_KEY: KEY }).attestKey, KEY);
  });
});
