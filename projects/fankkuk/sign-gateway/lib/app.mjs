// 요청 처리. Vercel 앱 서버만 부른다 — Authorization: Bearer <GATEWAY_TOKEN>.
//
//   GET  /healthz                              토큰 없이. 살아 있는지만(어댑터 상태는 밖에 알리지 않는다 — 로그에 있다).
//   POST /v1/sign/requests                     { requestId, plaintext, requestMessage, purpose, signer } → { requestId, txId, expiresAt }
//        purpose: link(승인 서명 연결 · 가입 3단계) | approval(선물 승인) | address(주소 등록) — 없거나 다르면 400 invalid_purpose.
//        approval·address 는 signer.linkRequestId·linkAttestation(그 연결의 연결 도장)이 필요하다 — 다시 계산해 다르거나 없으면
//        어댑터(카카오톡)를 부르기 전에 409 link_attestation_mismatch(approval-signature INV-S16 연결 도장).
//   POST /v1/sign/requests/:requestId/result   { txId, plaintext }  → { requestId, state, ... }
//   POST /v1/invoice/label                     { qr, accessToken }  → 송장 출력 결과(앱 송장 출력 함수와 같은 꼴)
//   POST /v1/invoice/return-label              { qr, accessToken }  → 반송 송장 출력 결과
//
// 결과 조회의 도장: 요청 때 기억한 용도로 정한다 — link 면 linkAttestation(연결 도장), approval 이면 attestation(승인 도장), address 면 없음.
// 기억이 없으면(재시작·기한 지남) 도장 없이 돌려준다 — 앱이 연결·승인을 거부한다(닫힌 쪽).
// 결과 조회에서 state 가 signed 이면 어댑터가 서명 값을 직접 검증했고(외부 연결 INV-S3),
// 검증된 서명의 원문이 앱이 보낸 원문과 바이트 단위로 같을 때만 돌려준다(승인 서명 INV-S2 의 이중 확인).
// 같지 않으면 409. 앱 서버는 돌려받은 원문을 자기가 저장한 원문과 다시 대조한다 — 여기서 맞췄다고 건너뛰지 않는다.
// 응답에는 서명자 식별값·인증서를 넣지 않는다(승인 서명 INV-S12 — CI·서명자 식별값은 저장하지 않는다).
//
// 로그에는 원문·서명·서명자 정보를 남기지 않는다. 경로·상태 코드·걸린 시간과, 거부했을 때의 짧은 이유 코드만.

import crypto from "node:crypto";
import {
  AdapterNotReadyError,
  PlaintextMismatchError,
  SignatureInvalidError,
  SignerMismatchError,
  UnknownTransactionError,
  UpstreamError,
} from "./adapters/errors.mjs";
import { attest, envelopeHash, linkAttestFromHash, linkAttestationHolds, PURPOSE_APPROVAL, PURPOSE_LINK } from "./attestation.mjs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_PLAINTEXT_LENGTH = 1024;
const MAX_REQUEST_MESSAGE_LENGTH = 40; // 카카오 지갑에 보이는 요청 구분 문구(예 「팬꾹 선물 수령 승인」)
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const PURPOSES = new Set([PURPOSE_LINK, PURPOSE_APPROVAL, "address"]);
// 요청 때 기억한 도장 재료 — 어댑터 거래 표처럼 시간이 지나면 버린다(결과 유효 5분 + 여유)
const REMEMBER_MS = 15 * 60 * 1000;
const REMEMBER_MAX = 5000;
const RESULT_PATH = /^\/v1\/sign\/requests\/([A-Za-z0-9_-]{1,128})\/result$/;

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function digest(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function tokenMatches(header, tokens) {
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const given = digest(header.slice("Bearer ".length));
  // 길이를 같게 만든 뒤 비교해 응답 시간으로 토큰을 추측하지 못하게 한다
  let matched = false;
  for (const token of tokens) {
    if (crypto.timingSafeEqual(given, digest(token))) matched = true;
  }
  return matched;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const type = req.headers["content-type"] ?? "";
    if (!type.startsWith("application/json")) {
      reject(new HttpError(415, "json_only"));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, "body_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (body === null || typeof body !== "object" || Array.isArray(body)) throw new Error();
        resolve(body);
      } catch {
        reject(new HttpError(400, "invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

function requireString(body, name, pattern, maxLength) {
  const value = body[name];
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    throw new HttpError(400, `invalid_${name}`);
  }
  if (pattern && !pattern.test(value)) throw new HttpError(400, `invalid_${name}`);
  return value;
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "strict-transport-security": "max-age=31536000",
  });
  res.end(body);
}

const INVOICE_PATHS = Object.freeze({ "/v1/invoice/label": "printLabel", "/v1/invoice/return-label": "printReturnLabel" });

/** invoice: createInvoicePrinters 의 결과({ printers }) — 준비 안 됐으면 printers 가 null 이고 송장 출력은 503 */
export function createHandler({ config, adapter, invoice = null, log = console.log, now = () => Date.now() }) {
  /** @type {Map<string, { purpose: string, creatorId: string, envelopeHash: string, at: number }>} */
  const remembered = new Map();
  function remember(requestId, entry) {
    const t = now();
    for (const [id, e] of remembered) {
      if (t - e.at > REMEMBER_MS) remembered.delete(id);
    }
    while (remembered.size >= REMEMBER_MAX) remembered.delete(remembered.keys().next().value);
    remembered.delete(requestId);
    remembered.set(requestId, { ...entry, at: t });
  }
  function recall(requestId) {
    const e = remembered.get(requestId);
    if (!e || now() - e.at > REMEMBER_MS) return null;
    return e;
  }

  function hmacLink(memo, requestId) {
    return linkAttestFromHash(config.attestKey, memo.creatorId, requestId, memo.envelopeHash);
  }

  async function route(req) {
    const url = new URL(req.url ?? "/", "https://gateway.invalid");
    const path = url.pathname;

    if (req.method === "GET" && path === "/healthz") {
      return [200, { ok: true }];
    }

    if (!tokenMatches(req.headers.authorization, config.tokens)) throw new HttpError(401, "unauthorized");
    if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");

    if (path === "/v1/sign/requests") {
      const body = await readJson(req);
      const requestId = requireString(body, "requestId", ID_PATTERN, 128);
      const plaintext = requireString(body, "plaintext", null, MAX_PLAINTEXT_LENGTH);
      const requestMessage = requireString(body, "requestMessage", null, MAX_REQUEST_MESSAGE_LENGTH);
      const purpose = body.purpose;
      if (typeof purpose !== "string" || !PURPOSES.has(purpose)) throw new HttpError(400, "invalid_purpose");
      if (body.signer === null || typeof body.signer !== "object" || Array.isArray(body.signer)) {
        throw new HttpError(400, "invalid_signer");
      }
      const { linkRequestId, linkAttestation, ...signer } = body.signer;
      // 도장 재료 — 크리에이터 ID 와 봉투가 없으면 도장을 찍지도 확인하지도 못한다
      const { creatorId, envelope } = signer;
      if (typeof creatorId !== "string" || creatorId.length === 0 || creatorId.length > 128) throw new HttpError(400, "invalid_signer");
      if (envelope === null || typeof envelope !== "object" || Array.isArray(envelope)) throw new HttpError(400, "invalid_signer");
      let hash;
      try {
        hash = envelopeHash(envelope);
      } catch {
        throw new HttpError(400, "invalid_signer");
      }
      // INV-P4 (a)·INV-S16: 도장 비밀 값이 없으면 찍지도 확인하지도 못한다 — 카카오톡을 보내기 전에 멈춘다
      if (!config.attestKey) throw new HttpError(503, "adapter_not_ready");
      // INV-S16 연결 도장: 연결 봉투로 서명 대상을 정하는 요청은 그 연결의 도장을 다시 계산해 맞을 때만 보낸다
      if (purpose !== PURPOSE_LINK) {
        const holds =
          typeof linkRequestId === "string" &&
          ID_PATTERN.test(linkRequestId) &&
          linkAttestationHolds(config.attestKey, { creatorId, requestId: linkRequestId, envelope, attestation: linkAttestation });
        if (!holds) {
          log("rejected link_attestation");
          throw new HttpError(409, "link_attestation_mismatch");
        }
      }
      let result;
      try {
        result = await adapter.requestSignature({ requestId, plaintext, requestMessage, signer });
      } catch (err) {
        if (err instanceof TypeError) throw new HttpError(400, "invalid_signer");
        throw err;
      }
      remember(requestId, { purpose, creatorId, envelopeHash: hash });
      return [201, { requestId, txId: result.txId, expiresAt: result.expiresAt }];
    }

    const match = path.match(RESULT_PATH);
    if (match) {
      const requestId = match[1];
      const body = await readJson(req);
      const txId = requireString(body, "txId", ID_PATTERN, 128);
      const plaintext = requireString(body, "plaintext", null, MAX_PLAINTEXT_LENGTH);

      const fetched = await adapter.fetchResult({ requestId, txId });
      if (fetched.state !== "signed") return [200, { requestId, state: fetched.state }];

      const { verified } = fetched;
      const same = Buffer.from(verified.signedPlaintext, "utf8").equals(Buffer.from(plaintext, "utf8"));
      if (!same) throw new HttpError(409, "plaintext_mismatch");

      const reply = {
        requestId,
        state: "signed",
        method: adapter.method,
        signedPlaintext: verified.signedPlaintext,
        signature: verified.signature,
        signedAt: verified.signedAt,
      };
      // 요청 때 기억한 용도로 도장을 정한다. 기억이 없으면 도장 없이 — 앱이 거부한다(닫힌 쪽)
      const memo = recall(requestId);
      if (memo) {
        if (!config.attestKey) throw new HttpError(503, "adapter_not_ready");
        if (memo.purpose === PURPOSE_LINK) {
          // INV-S16 S16h: 연결 도장 — 앱이 연결 기록과 한 처리에서 저장하고, 승인·주소 등록 서명 요청 때 이 서버가 다시 계산한다
          reply.linkAttestation = hmacLink(memo, requestId);
        } else if (memo.purpose === PURPOSE_APPROVAL) {
          // INV-P4 (a): 승인 도장 — 앱이 승인 기록에 같이 저장하고, 송장 출력 때 이 서버가 다시 계산해 맞춘다
          reply.attestation = attest(config.attestKey, { requestId, plaintext: verified.signedPlaintext, signature: verified.signature });
        }
      }
      return [200, reply];
    }

    const invoicePrinter = INVOICE_PATHS[path];
    if (invoicePrinter) {
      const body = await readJson(req);
      const qr = requireString(body, "qr", null, 256);
      const accessToken = requireString(body, "accessToken", null, 8192);
      const printers = invoice?.printers;
      if (!printers) throw new HttpError(503, "invoice_not_ready");
      // 판정·열람 기록은 송장 출력 함수 안에서. 결과(라벨 다섯 칸 포함)는 그대로 돌려주고 로그에는 남기지 않는다
      return [200, await printers[invoicePrinter]({ qr, accessToken })];
    }

    throw new HttpError(404, "not_found");
  }

  return async function handle(req, res) {
    const started = Date.now();
    let status = 500;
    try {
      const [s, payload] = await route(req);
      status = s;
      send(res, status, payload);
    } catch (err) {
      let code = "internal_error";
      if (err instanceof HttpError) {
        status = err.status;
        code = err.code;
      } else if (err instanceof AdapterNotReadyError) {
        status = 503;
        code = "adapter_not_ready";
      } else if (err instanceof SignatureInvalidError) {
        status = 422;
        code = "signature_invalid";
        log(`rejected signature ${err.reason}`);
      } else if (err instanceof SignerMismatchError) {
        status = 422;
        code = "signer_mismatch";
        log(`rejected signer ${err.reason}`);
      } else if (err instanceof PlaintextMismatchError) {
        status = 409;
        code = "plaintext_mismatch";
      } else if (err instanceof UpstreamError) {
        // 503 upstream_unreachable = 서명 요청이 딜러사에 가지 않음(앱이 다시 불러도 된다) · 502 = 갔을 수 있음(다시 부르지 않는다)
        status = err.retryable ? 503 : 502;
        code = err.retryable ? "upstream_unreachable" : "upstream_error";
        log(`upstream ${err.code}`);
      } else if (err instanceof UnknownTransactionError) {
        status = 404;
        code = "unknown_transaction";
      } else {
        status = 500;
        log(`error ${err instanceof Error ? err.name : "unknown"}`);
      }
      if (!res.headersSent) send(res, status, { error: code });
    } finally {
      const path = (req.url ?? "").split("?")[0].replace(RESULT_PATH, "/v1/sign/requests/:id/result");
      log(`${req.method} ${path} ${status} ${Date.now() - started}ms`);
    }
  };
}
