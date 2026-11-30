// 확인 도장 — address-protection INV-P4 (a), 2026-11-30.
//
// 카카오 인증기관 인증서 없이도 「DB 를 고쳐서는 주소가 열리지 않게」 하는 장치다.
// 승인 서명 결과를 게이트웨이가 확인한 순간, 게이트웨이 서버에만 있는 비밀 값(GATEWAY_ATTEST_KEY)으로
// (요청 ID · 원문 · 서명값)에 HMAC-SHA256 을 계산해 앱에 돌려준다. 앱은 서명 기록에 같이 저장한다.
// 송장 출력 때 게이트웨이가 같은 계산을 다시 해서 저장된 값과 같을 때만 주소를 연다.
// 비밀 값은 DB·앱 서버(Vercel)에 두지 않는다 — DB 에 쓸 수 있어도 맞는 도장은 만들 수 없다.
// 도장은 되돌려 풀 수 있는 암호문이 아니다. 확인은 다시 계산해 비교하는 것뿐이다.

import crypto from "node:crypto";

/** 계산 꼴이 바뀌면 이 값을 올린다 — 옛 도장은 맞지 않게 된다 */
export const ATTEST_VERSION = "fankkuk-approval-attest-v1";

const sha256Hex = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

/**
 * @param {string} key GATEWAY_ATTEST_KEY
 * @param {{ requestId: string, plaintext: string, signature: string }} input
 * @returns {string} base64url 43자
 */
export function attest(key, { requestId, plaintext, signature }) {
  const message = [ATTEST_VERSION, requestId, sha256Hex(plaintext), sha256Hex(signature)].join("\n");
  return crypto.createHmac("sha256", key).update(message, "utf8").digest("base64url");
}

/** 저장된 도장이 다시 계산한 값과 같은가. 값이 하나라도 없거나 꼴이 틀리면 false. 비교는 시간이 일정하다. */
export function attestationHolds(key, { requestId, plaintext, signature, attestation }) {
  if (typeof key !== "string" || key.length === 0) return false;
  for (const v of [requestId, plaintext, signature, attestation]) {
    if (typeof v !== "string" || v.length === 0) return false;
  }
  const want = Buffer.from(attest(key, { requestId, plaintext, signature }), "utf8");
  const got = Buffer.from(attestation, "utf8");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
