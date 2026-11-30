// 요청 처리. Vercel 앱 서버만 부른다 — Authorization: Bearer <GATEWAY_TOKEN>.
//
//   GET  /healthz                              토큰 없이. 살아 있는지만(어댑터 상태는 밖에 알리지 않는다 — 로그에 있다).
//   POST /v1/sign/requests                     { requestId, plaintext, requestMessage, signer } → { requestId, txId, expiresAt }
//   POST /v1/sign/requests/:requestId/result   { txId, plaintext }  → { requestId, state, ... }
//   POST /v1/invoice/label                     { qr, accessToken }  → 송장 출력 결과(앱 송장 출력 함수와 같은 꼴)
//   POST /v1/invoice/return-label              { qr, accessToken }  → 반송 송장 출력 결과
//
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
import { attest } from "./attestation.mjs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_PLAINTEXT_LENGTH = 1024;
const MAX_REQUEST_MESSAGE_LENGTH = 40; // 카카오 지갑에 보이는 요청 구분 문구(예 「팬꾹 선물 수령 승인」)
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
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
export function createHandler({ config, adapter, invoice = null, log = console.log }) {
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
      if (body.signer === null || typeof body.signer !== "object" || Array.isArray(body.signer)) {
        throw new HttpError(400, "invalid_signer");
      }
      // INV-P4 (a): 카카오 서명은 결과에 확인 도장을 찍어야 송장 출력에서 쓰인다 — 비밀 값이 없으면 카카오톡을 보내기 전에 멈춘다
      if (adapter.method === "kakao" && !config.attestKey) throw new HttpError(503, "adapter_not_ready");
      let result;
      try {
        result = await adapter.requestSignature({ requestId, plaintext, requestMessage, signer: body.signer });
      } catch (err) {
        if (err instanceof TypeError) throw new HttpError(400, "invalid_signer");
        throw err;
      }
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
      // INV-P4 (a): 확인 도장 — 앱이 서명 기록에 같이 저장하고, 송장 출력 때 이 서버가 다시 계산해 맞춘다
      if (adapter.method === "kakao") {
        if (!config.attestKey) throw new HttpError(503, "adapter_not_ready");
        reply.attestation = attest(config.attestKey, { requestId, plaintext: verified.signedPlaintext, signature: verified.signature });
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
