// 게이트웨이 도장 — 승인 도장(address-protection INV-P4 (a)) · 연결 도장(approval-signature INV-S16), 2026-11-30.
//
// 카카오 인증기관 인증서 없이도 「DB 를 고쳐서는 주소가 열리지 않고 서명 대상이 바뀌지 않게」 하는 장치다.
// 게이트웨이 서버에만 있는 비밀 값(GATEWAY_ATTEST_KEY)으로 HMAC-SHA256 을 계산해 앱에 돌려주고, 앱은 DB 에 같이 저장한다.
// 비밀 값은 DB·앱 서버(Vercel)에 두지 않는다 — DB 에 쓸 수 있어도 맞는 도장은 만들 수 없다.
// 도장은 되돌려 풀 수 있는 암호문이 아니다. 확인은 다시 계산해 비교하는 것뿐이다.
//
// 용도가 둘이고 같은 비밀 값을 쓴다 — 재료 맨 앞에 용도를 넣어 서로의 자리에서 맞지 않게 한다.
//   승인 도장 = HMAC(key, 판 · "approval" · 서명 요청 ID · 원문 · 서명값)  — 승인 서명 결과를 확인한 순간. 송장 출력 때 다시 계산.
//   연결 도장 = HMAC(key, 판 · "link" · 크리에이터 ID · 연결 요청 ID · 봉투 해시) — 연결 서명(설정 연결·가입 3단계) 결과를 확인한 순간.
//              승인·주소 등록 서명 요청을 받을 때마다 다시 계산한다(봉투를 바꿔 넣은 연결로는 카카오톡이 나가지 않는다).
// 재료는 칸마다 「바이트 길이:값」으로 이어 붙인다 — 구분 문자를 값 안에 넣어 칸 경계를 옮기는 방법이 없다.
// 봉투 해시 = 봉투를 정규 JSON(키 정렬·공백 없음)으로 만든 SHA-256 — DB(jsonb)를 거치면 키 순서가 바뀌므로 정규화가 필요하다.

import crypto from "node:crypto";

/** 계산 꼴이 바뀌면 이 값을 올린다 — 옛 도장은 맞지 않게 된다(v1 = 용도 없는 승인 도장, 2026-11-30 폐기 · 운영 0건) */
export const ATTEST_VERSION = "fankkuk-attest-v2";

export const PURPOSE_APPROVAL = "approval";
export const PURPOSE_LINK = "link";

function hmac(key, parts) {
  const message = [ATTEST_VERSION, ...parts].map((p) => `${Buffer.byteLength(p, "utf8")}:${p}`).join("");
  return crypto.createHmac("sha256", key).update(message, "utf8").digest("base64url");
}

function sameText(a, b) {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const nonEmpty = (v) => typeof v === "string" && v.length > 0;

/** 키를 정렬하고 공백 없이 — 배열 순서는 그대로. JSON 으로 나타낼 수 없는 값은 TypeError. */
export function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("유한한 수가 아니다");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  throw new TypeError("JSON 값이 아니다");
}

/** 봉투 해시 — 정규 JSON 의 SHA-256(16진 64자) */
export function envelopeHash(envelope) {
  return crypto.createHash("sha256").update(canonicalJson(envelope), "utf8").digest("hex");
}

/**
 * 승인 도장(용도 approval).
 * @param {string} key GATEWAY_ATTEST_KEY
 * @param {{ requestId: string, plaintext: string, signature: string }} input
 * @returns {string} base64url 43자
 */
export function attest(key, { requestId, plaintext, signature }) {
  return hmac(key, [PURPOSE_APPROVAL, requestId, plaintext, signature]);
}

/** 저장된 승인 도장이 다시 계산한 값과 같은가. 값이 하나라도 없거나 꼴이 틀리면 false. 비교는 시간이 일정하다. */
export function attestationHolds(key, { requestId, plaintext, signature, attestation }) {
  if (!nonEmpty(key)) return false;
  for (const v of [requestId, plaintext, signature, attestation]) {
    if (!nonEmpty(v)) return false;
  }
  return sameText(attestation, attest(key, { requestId, plaintext, signature }));
}

/**
 * 연결 도장(용도 link).
 * @param {string} key GATEWAY_ATTEST_KEY
 * @param {{ creatorId: string, requestId: string, envelope: object }} input requestId = 연결(또는 가입 3단계) 서명 요청 ID
 * @returns {string} base64url 43자
 */
export function linkAttest(key, { creatorId, requestId, envelope }) {
  return linkAttestFromHash(key, creatorId, requestId, envelopeHash(envelope));
}

/** 봉투 해시를 이미 가진 때(요청 때 기억한 값) — linkAttest 와 같은 계산 */
export function linkAttestFromHash(key, creatorId, requestId, hash) {
  return hmac(key, [PURPOSE_LINK, creatorId, requestId, hash]);
}

/** 연결 기록의 도장이 (크리에이터 · 연결 요청 ID · 봉투)로 다시 계산한 값과 같은가. 하나라도 없거나 꼴이 틀리면 false. */
export function linkAttestationHolds(key, { creatorId, requestId, envelope, attestation }) {
  if (!nonEmpty(key)) return false;
  for (const v of [creatorId, requestId, attestation]) {
    if (!nonEmpty(v)) return false;
  }
  if (envelope === null || typeof envelope !== "object" || Array.isArray(envelope)) return false;
  let want;
  try {
    want = linkAttest(key, { creatorId, requestId, envelope });
  } catch {
    return false;
  }
  return sameText(attestation, want);
}
