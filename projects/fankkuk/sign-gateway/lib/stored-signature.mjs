// 송장 출력 때 저장된 카카오 서명을 다시 확인한다 — address-protection INV-P4 (a).
//
// DB 의 서명 기록은 「서명값 칸이 비어 있지 않음 · 방식 kakao · 원문 해시」만으로는 믿지 않는다 — DB 에 method='kakao' 줄을
// 심으면 그것만으로 주소가 열리기 때문이다. 그래서 주소를 열기 전에:
//   1. 확인 도장(lib/attestation.mjs) — 승인 때 이 게이트웨이가 비밀 값(GATEWAY_ATTEST_KEY)으로 (용도 approval · 요청 ID · 원문 · 서명값)에 찍은 값을
//      (같은 비밀 값의 연결 도장·용도 없는 옛 꼴 도장은 맞지 않는다 — 2026-11-30 용도 구분)
//      같은 계산으로 다시 만들어 맞춘다. DB 에 쓸 수 있어도 비밀 값이 없으면 맞는 도장을 만들 수 없다(2026-11-30 — 인증기관 인증서 없이 지키는 방법).
//   2. 전자서명문에서 꺼낸 원문(카카오가 감싼 틀을 벗긴 것, dreamsecurity.cjs 의 unwrapKakaoContent) 중 하나가 그 주문 서명 요청의 원문과 바이트 단위로 같다.
//      카카오 인증기관 인증서(DREAM_CA_FILE, 선택)를 설정했으면 서명 값 · 인증서 체인 · 폐기 여부(OCSP)까지 함께 본다.
// 하나라도 어긋나면 false — 판정은 「유효한 승인 없음」으로 거부한다. 오류도 false 다(fail closed).
// 로그·오류에 서명값·원문·도장을 넣지 않는다.

import fs from "node:fs";
import { createRequire } from "node:module";
import { attestationHolds } from "./attestation.mjs";
import { outboundRequest } from "./outbound.mjs";

const require = createRequire(import.meta.url);
const signedDataLib = require("./signed-data.cjs");
const { unwrapKakaoContent } = require("./adapters/dreamsecurity.cjs");

const MAX_SIGNATURE_LENGTH = 65536; // DB 의 서명값 칸 상한과 같다
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * @param {{ attestKey: string | null, anchors: import("node:crypto").X509Certificate[] | null, ocspPost: (url: string, body: Buffer) => Promise<Buffer>, now?: () => number }} o
 * @returns {(input: { requestId: string, signature: string, plaintext: string, attestation: string }) => Promise<boolean>}
 */
export function createStoredSignatureVerifier({ attestKey, anchors, ocspPost, now = () => Date.now() }) {
  return async function verifyStoredSignature({ requestId, signature, plaintext, attestation }) {
    if (typeof signature !== "string" || signature.length === 0 || signature.length > MAX_SIGNATURE_LENGTH || !BASE64.test(signature)) return false;
    if (typeof plaintext !== "string" || plaintext.length === 0) return false;
    if (!attestationHolds(attestKey, { requestId, plaintext, signature, attestation })) return false;
    let content;
    try {
      const signedData = Buffer.from(signature, "base64");
      content =
        Array.isArray(anchors) && anchors.length > 0
          ? (await signedDataLib.verifySignedData({ signedData, anchors, now: new Date(now()), ocspPost })).content
          : signedDataLib.readSignedContent(signedData).content;
    } catch {
      return false;
    }
    const want = Buffer.from(plaintext, "utf8");
    return unwrapKakaoContent(content).some((c) => Buffer.from(c, "utf8").equals(want));
  };
}

/**
 * 게이트웨이 설정에서 검증 함수를 만든다. 확인 도장 비밀 값(GATEWAY_ATTEST_KEY)이 없거나, 인증기관 인증서(DREAM_CA_FILE)를 적었는데
 * 못 읽으면 { ok: false } — 그러면 송장 출력 함수에 검증 함수를 넣지 않고, 묶음은 kakao 서명 기록을 전부 거부한다.
 */
export function loadStoredSignatureVerifier(config, { request = outboundRequest } = {}) {
  if (!config.attestKey) return { ok: false, reason: "GATEWAY_ATTEST_KEY 비어 있음 — 카카오 서명 송장은 거부" };
  const caFile = config.dreamsecurity?.caFile;
  let anchors = null;
  if (caFile) {
    try {
      anchors = signedDataLib.parsePemBundle(fs.readFileSync(caFile, "utf8"));
    } catch {
      return { ok: false, reason: "카카오 인증기관 인증서를 읽지 못함 (DREAM_CA_FILE) — 카카오 서명 송장은 거부" };
    }
    if (anchors.length === 0) return { ok: false, reason: "카카오 인증기관 인증서가 없음 (DREAM_CA_FILE) — 카카오 서명 송장은 거부" };
  }
  async function ocspPost(ocspUrl, body) {
    const res = await request(ocspUrl, {
      allowedHosts: config.allowedHosts,
      method: "POST",
      headers: { "content-type": "application/ocsp-request", accept: "application/ocsp-response" },
      body,
    });
    if (res.status !== 200 || !res.rawBody) throw new Error("ocsp http");
    return res.rawBody;
  }
  return { ok: true, verify: createStoredSignatureVerifier({ attestKey: config.attestKey, anchors, ocspPost }) };
}
