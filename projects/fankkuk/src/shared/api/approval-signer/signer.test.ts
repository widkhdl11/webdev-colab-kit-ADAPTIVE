import { describe, expect, it } from "vitest";
import { acceptedSignatureMethod } from "./accepted-method";
import { chooseApprovalSigner, createGatewaySigner, FAKE_SIGN_DOWN_PHONE_PREFIX, FAKE_SIGN_REJECT_PHONE_PREFIX } from "./signer";
import { TEST_SITE_ORIGINS } from "@/shared/lib/env/test-site";

const identity = { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: "A".repeat(344), iv: "c2VlZC1zaWctbG5r", ciphertext: "B".repeat(24) } as const;
const TOKEN = "t".repeat(40);
const GW = { SIGN_GATEWAY_URL: "https://sign.fankkuk.com", SIGN_GATEWAY_TOKEN: TOKEN };
const LINK = { requestId: "22222222-3333-4444-8555-666666666666", attestation: "L".repeat(43) };
/** 승인 요청의 용도와 그 연결의 연결 도장(approval-signature INV-S16) */
const APPROVAL = { purpose: "approval", link: LINK } as const;
const PLAIN = "주문번호: FC-7K3M9\n보낸 팬: 별빛\n선물 종류: 꽃\n개수: 2";

describe("INV-S11: 가짜 서명 창구는 운영에서 켜질 수 없다", () => {
  it("INV-S11 S11c: 운영 표시가 있고 게이트웨이 설정이 없으면 창구가 없다 — 가짜로 넘어가지 않는다", () => {
    for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "development", VERCEL_ENV: "production" }]) {
      expect(chooseApprovalSigner(env)).toBeNull();
    }
  });

  it("INV-S11 S11c: 운영에서 가짜를 켜는 설정을 넣어도 창구가 없다", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", FK_FAKE_APPROVAL_SIGNER: "1", FK_FAKE_PHONE_VERIFIER: "1" } as never)).toBeNull();
  });

  it("INV-S11 (실패경로): 운영에서 게이트웨이 주소·토큰 중 하나만 있으면 창구가 없다", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", SIGN_GATEWAY_URL: GW.SIGN_GATEWAY_URL })).toBeNull();
    expect(chooseApprovalSigner({ NODE_ENV: "production", SIGN_GATEWAY_TOKEN: TOKEN })).toBeNull();
  });

  it("INV-S11: 운영에서 게이트웨이 주소·토큰이 둘 다 있으면 게이트웨이 창구(kakao)", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", ...GW })?.kind).toBe("kakao");
  });

  it("INV-S11: 로컬에서는 가짜 창구가 나온다 — 게이트웨이 설정이 있어도", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "development" })?.kind).toBe("fake");
    expect(chooseApprovalSigner({ NODE_ENV: "test", ...GW })?.kind).toBe("fake");
  });

  it("INV-S11: 송장 출력 재검증이 받는 방식 — 운영은 kakao, 로컬·시험 사이트는 fake", () => {
    expect(acceptedSignatureMethod({ NODE_ENV: "production" })).toBe("kakao");
    expect(acceptedSignatureMethod({ NODE_ENV: "development" })).toBe("fake");
    expect(acceptedSignatureMethod({ NODE_ENV: "production", FANKKUK_TEST_SITE: "1", APP_ORIGIN: TEST_SITE_ORIGINS[0] })).toBe("fake");
  });
});

describe("INV-S17: 가짜 창구 — 첫 결과 확인에서 바로 서명", () => {
  it("INV-S17·S11: 요청을 받고, 첫 확인에서 저장된 원문 그대로 서명해 돌려준다(방식 fake)", async () => {
    const s = chooseApprovalSigner({ NODE_ENV: "development" })!;
    const req = await s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "팬꾹 선물 수령 승인", envelope: identity, creatorId: "c1", ...APPROVAL });
    expect(req.ok).toBe(true);
    if (!req.ok) return;
    const r = await s.signatureResult({ requestId: "r1", txId: req.txId, plaintext: PLAIN });
    expect(r).toMatchObject({ state: "signed", method: "fake", signedPlaintext: PLAIN });
  });
});

describe("INV-S16: 가짜 창구의 연결 도장", () => {
  const s = chooseApprovalSigner({ NODE_ENV: "development" })!;
  const base = { plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1" };

  it("INV-S16 S16h: 서명 결과에 게이트웨이와 같은 꼴(base64url 43자)의 시험용 연결 도장을 싣는다", async () => {
    const req = await s.requestSignature({ ...base, requestId: "r-link", purpose: "link" });
    expect(req.ok).toBe(true);
    if (!req.ok) return;
    const r = await s.signatureResult({ requestId: "r-link", txId: req.txId, plaintext: PLAIN });
    expect(r).toMatchObject({ state: "signed", linkAttestation: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) });
  });

  it("INV-S16 S16g (실패경로): 승인·주소 등록 요청에 연결 도장이 없거나 꼴이 틀리면 받지 않는다(게이트웨이 409 와 같은 답 — 연결 도장 거부)", async () => {
    for (const link of [{ requestId: "", attestation: LINK.attestation }, { requestId: LINK.requestId, attestation: "short" }, { requestId: LINK.requestId, attestation: "" }]) {
      for (const purpose of ["approval", "address"] as const) {
        expect(await s.requestSignature({ ...base, requestId: "r1", purpose, link }), JSON.stringify(link)).toEqual({ ok: false, down: false, retry: false, linkRejected: true });
      }
    }
  });
});

describe("TS2: 시험 사이트", () => {
  it("INV-TS2 (S2): 시험 사이트면 운영 빌드라도 가짜 서명 창구가 나온다", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", FANKKUK_TEST_SITE: "1", APP_ORIGIN: TEST_SITE_ORIGINS[0] })?.kind).toBe("fake");
  });

  it("INV-TS2 (S2b, 실패경로): 시험 주소가 아니면 설정값이 있어도 창구가 없다", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", FANKKUK_TEST_SITE: "1", APP_ORIGIN: "https://fankkuk.com" })).toBeNull();
  });

  it("INV-S16 S16d (실패경로): 운영(시험 사이트 아님)·게이트웨이 없음이면 연결 창구도 없다", () => {
    expect(chooseApprovalSigner({ NODE_ENV: "production", FANKKUK_TEST_SITE: "1", APP_ORIGIN: "https://fankkuk.com" })).toBeNull();
  });
});

type Call = { url: string; init: RequestInit };
function fakeFetch(replies: { status: number; body: unknown }[]) {
  const calls: Call[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, impl };
}

describe("INV-S17·S4: 게이트웨이 창구 — 정해진 HTTP 약속", () => {
  const cfg = { url: "https://sign.fankkuk.com", token: TOKEN };

  it("INV-S4·INV-S16 S16g: 요청은 POST /v1/sign/requests, Bearer 토큰, 본문은 요청 ID·원문·요청 구분 문구·용도·봉투 그대로 + 승인이면 연결 도장", async () => {
    const f = fakeFetch([{ status: 201, body: { requestId: "r1", txId: "tx_1", expiresAt: "2026-10-29T01:05:00Z" } }]);
    const s = createGatewaySigner(cfg, f.impl);
    expect(await s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "팬꾹 선물 수령 승인", envelope: identity, creatorId: "c1", ...APPROVAL })).toEqual({ ok: true, txId: "tx_1" });
    expect(f.calls[0]!.url).toBe("https://sign.fankkuk.com/v1/sign/requests");
    expect(f.calls[0]!.init.method).toBe("POST");
    expect((f.calls[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(f.calls[0]!.init.body))).toEqual({
      requestId: "r1",
      plaintext: PLAIN,
      requestMessage: "팬꾹 선물 수령 승인",
      purpose: "approval",
      signer: { envelope: identity, creatorId: "c1", linkRequestId: LINK.requestId, linkAttestation: LINK.attestation },
    });
  });

  it("INV-S16: 주소 등록은 용도 address + 연결 도장, 연결은 용도 link 이고 연결 도장 칸이 없다", async () => {
    const f = fakeFetch([
      { status: 201, body: { requestId: "r1", txId: "tx_1", expiresAt: "x" } },
      { status: 201, body: { requestId: "r1", txId: "tx_1", expiresAt: "x" } },
    ]);
    const s = createGatewaySigner(cfg, f.impl);
    await s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1", purpose: "address", link: LINK });
    await s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1", purpose: "link" });
    const [address, link] = f.calls.map((c) => JSON.parse(String(c.init.body)));
    expect(address.purpose).toBe("address");
    expect(address.signer).toEqual({ envelope: identity, creatorId: "c1", linkRequestId: LINK.requestId, linkAttestation: LINK.attestation });
    expect(link.purpose).toBe("link");
    expect(link.signer).toEqual({ envelope: identity, creatorId: "c1" });
  });

  it("INV-S16 S16h: 연결 도장은 결과에서 그대로 옮기고, 꼴이 틀리면 받지 않는다 — unavailable", async () => {
    const base = { state: "signed", method: "kakao", signedPlaintext: PLAIN, signature: "MIIB", signedAt: "2026-10-29T01:02:03Z" };
    const f = fakeFetch([
      { status: 200, body: { ...base, linkAttestation: "S".repeat(43) } },
      { status: 200, body: { ...base, linkAttestation: "short" } },
    ]);
    const s = createGatewaySigner(cfg, f.impl);
    const ask = () => s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN });
    expect(await ask()).toEqual({ ...base, linkAttestation: "S".repeat(43) });
    expect(await ask()).toEqual({ state: "unavailable" });
  });

  it("INV-S17 (실패경로): 201 이 아니거나 요청 ID 가 다르거나 꼴이 틀리면 실패", async () => {
    for (const reply of [
      { status: 200, body: { requestId: "r1", txId: "tx_1", expiresAt: "x" } },
      { status: 201, body: { requestId: "r2", txId: "tx_1", expiresAt: "x" } },
      { status: 201, body: { requestId: "r1" } },
      { status: 503, body: {} },
    ]) {
      const s = createGatewaySigner(cfg, fakeFetch([reply]).impl);
      expect((await s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1", ...APPROVAL })).ok, JSON.stringify(reply)).toBe(false);
    }
  });

  it("INV-S16 S16g (실패경로): 409 link_attestation_mismatch 는 연결 도장 거부(linkRejected)로 구분한다 — 다른 409·다른 4xx 는 구분하지 않는다", async () => {
    const ask = async (reply: { status: number; body: unknown }) =>
      createGatewaySigner(cfg, fakeFetch([reply]).impl).requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1", ...APPROVAL });
    expect(await ask({ status: 409, body: { error: "link_attestation_mismatch" } })).toEqual({ ok: false, down: false, retry: false, linkRejected: true });
    expect(await ask({ status: 409, body: { error: "something_else" } })).toEqual({ ok: false, down: false, retry: false });
    expect(await ask({ status: 400, body: { error: "link_attestation_mismatch" } })).toEqual({ ok: false, down: false, retry: false });
    expect(await ask({ status: 409, body: "not json object" })).toEqual({ ok: false, down: false, retry: false });
  });

  it("INV-S17: 결과는 POST /v1/sign/requests/{requestId}/result 본문 txId·원문 — 상태를 그대로 옮긴다", async () => {
    const signed = { state: "signed", method: "kakao", signedPlaintext: PLAIN, signature: "MIIB", signedAt: "2026-10-29T01:02:03Z", attestation: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" };
    const f = fakeFetch([
      { status: 200, body: { state: "pending" } },
      { status: 200, body: { state: "rejected" } },
      { status: 200, body: { state: "expired" } },
      { status: 200, body: signed },
    ]);
    const s = createGatewaySigner(cfg, f.impl);
    const ask = () => s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN });
    expect(await ask()).toEqual({ state: "pending" });
    expect(await ask()).toEqual({ state: "rejected" });
    expect(await ask()).toEqual({ state: "expired" });
    expect(await ask()).toEqual(signed);
    expect(f.calls[0]!.url).toBe("https://sign.fankkuk.com/v1/sign/requests/r1/result");
    expect(JSON.parse(String(f.calls[0]!.init.body))).toEqual({ txId: "tx_1", plaintext: PLAIN });
  });

  it("INV-S2·S4 (S4, 실패경로): 409 원문 불일치·422 서명/대상자 불일치는 mismatch, 서명 결과의 방식이 kakao 가 아니면 mismatch", async () => {
    const f = fakeFetch([
      { status: 409, body: { error: "plaintext_mismatch" } },
      { status: 422, body: { error: "signer_mismatch" } },
      { status: 200, body: { state: "signed", method: "fake", signedPlaintext: PLAIN, signature: "x", signedAt: "2026-10-29T01:02:03Z" } },
    ]);
    const s = createGatewaySigner(cfg, f.impl);
    const ask = () => s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN });
    expect(await ask()).toEqual({ state: "mismatch" });
    expect(await ask()).toEqual({ state: "mismatch" });
    expect(await ask()).toEqual({ state: "mismatch" });
  });

  it("INV-P4 (a): 확인 도장은 있으면 그대로 옮기고, 없으면 없는 채로 — 도장이 꼭 필요한 승인 흐름이 따로 거부한다(가입·연결·주소 등록은 도장을 쓰지 않는다)", async () => {
    const base = { state: "signed", method: "kakao", signedPlaintext: PLAIN, signature: "MIIB", signedAt: "2026-10-29T01:02:03Z" };
    const f = fakeFetch([{ status: 200, body: base }]);
    const s = createGatewaySigner(cfg, f.impl);
    expect(await s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN })).toEqual(base);
  });

  it("INV-P4 (a) (실패경로): 확인 도장의 꼴이 틀리면 받지 않는다 — unavailable", async () => {
    const base = { state: "signed", method: "kakao", signedPlaintext: PLAIN, signature: "MIIB", signedAt: "2026-10-29T01:02:03Z" };
    const f = fakeFetch([
      { status: 200, body: { ...base, attestation: "short" } },
      { status: 200, body: { ...base, attestation: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+" } },
    ]);
    const s = createGatewaySigner(cfg, f.impl);
    const ask = () => s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN });
    expect(await ask()).toEqual({ state: "unavailable" });
    expect(await ask()).toEqual({ state: "unavailable" });
  });

  it("INV-S17: 연결 실패·5xx·꼴 틀림은 unavailable(요청을 끝내지 않고 다음 확인에서 다시 묻는다)", async () => {
    const s = createGatewaySigner(cfg, fakeFetch([{ status: 502, body: {} }, { status: 200, body: { state: "done" } }]).impl);
    expect(await s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN })).toEqual({ state: "unavailable" });
    expect(await s.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN })).toEqual({ state: "unavailable" });
    const broken = createGatewaySigner(cfg, (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch);
    expect(await broken.signatureResult({ requestId: "r1", txId: "tx_1", plaintext: PLAIN })).toEqual({ state: "unavailable" });
  });
});

describe("INV-U19·U20: 가입 3단계 카카오 서명 — 창구 요청", () => {
  const cfg = { url: "https://sign.fankkuk.com", token: TOKEN };
  const ask = (s: ReturnType<typeof createGatewaySigner>, extra: { phone?: string; minAge?: number } = {}) =>
    s.requestSignature({ requestId: "r1", plaintext: PLAIN, requestMessage: "팬꾹 승인 서명 연결", envelope: identity, creatorId: "c1", purpose: "link", ...extra });

  it("INV-U19 ②·INV-U16: 가입 요청은 지정 번호와 최소 나이를 봉투와 같이 보낸다 — 게이트웨이가 봉투 속 번호·결과 번호와 대조하고 생년월일로 나이를 본다", async () => {
    const f = fakeFetch([{ status: 201, body: { requestId: "r1", txId: "tx_1", expiresAt: "2026-11-10T01:05:00Z" } }]);
    expect(await ask(createGatewaySigner(cfg, f.impl), { phone: "01012345678", minAge: 14 })).toEqual({ ok: true, txId: "tx_1" });
    expect(JSON.parse(String(f.calls[0]!.init.body)).signer).toEqual({ envelope: identity, creatorId: "c1", phone: "01012345678", minAge: 14 });
  });

  it("INV-S16: 설정 연결은 번호 없이 최소 나이만 보낸다 — signer 에 minAge 만 붙는다", async () => {
    const f = fakeFetch([{ status: 201, body: { requestId: "r1", txId: "tx_1", expiresAt: "2026-11-10T01:05:00Z" } }]);
    await ask(createGatewaySigner(cfg, f.impl), { minAge: 14 });
    expect(JSON.parse(String(f.calls[0]!.init.body)).signer).toEqual({ envelope: identity, creatorId: "c1", minAge: 14 });
  });

  it("INV-U20: 5xx·답 꼴 틀림·시간 초과는 창구 장애(down: true) — 요청이 딜러사에 닿았을 수 있어 다시 부르지 않는다(retry: false, 카카오톡이 두 번 가지 않게)", async () => {
    for (const reply of [{ status: 502, body: { error: "upstream_error" } }, { status: 500, body: {} }, { status: 201, body: { requestId: "r1" } }]) {
      expect(await ask(createGatewaySigner(cfg, fakeFetch([reply]).impl)), JSON.stringify(reply)).toEqual({ ok: false, down: true, retry: false });
    }
    const slow = createGatewaySigner(cfg, (async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as unknown as typeof fetch);
    expect(await ask(slow)).toEqual({ ok: false, down: true, retry: false });
  });

  it("INV-U20: 게이트웨이에 닿지 못함(연결 실패)·게이트웨이가 딜러사에 닿지 못함(503 upstream_unreachable)은 장애이고 한 번 더 불러도 된다(retry: true)", async () => {
    const broken = createGatewaySigner(cfg, (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch);
    expect(await ask(broken)).toEqual({ ok: false, down: true, retry: true });
    expect(await ask(createGatewaySigner(cfg, fakeFetch([{ status: 503, body: { error: "upstream_unreachable" } }]).impl))).toEqual({ ok: false, down: true, retry: true });
  });

  // 게이트웨이는 풀 수 없는 봉투(쓰레기 wrappedKey 포함)·번호 불일치를 400 invalid_signer 로 답한다 — 장애로 꾸밀 수 없다
  it("INV-U20 (실패경로): 4xx(봉투·번호를 받지 않음)는 장애가 아니다(down: false) — 6자리 길을 열지 않는다", async () => {
    for (const status of [400, 409, 422]) {
      expect(await ask(createGatewaySigner(cfg, fakeFetch([{ status, body: {} }]).impl)), String(status)).toEqual({ ok: false, down: false, retry: false });
    }
  });

  it("INV-U20: 로컬 가짜 창구 — 장애 시험 번호(FAKE_SIGN_DOWN_PHONE_PREFIX)는 요청이 장애로, 거절 시험 번호는 결과가 거절로 온다. 그 밖의 번호는 바로 서명", async () => {
    const s = chooseApprovalSigner({ NODE_ENV: "development" })!;
    const base = { plaintext: PLAIN, requestMessage: "m", envelope: identity, creatorId: "c1", purpose: "link" } as const;
    expect(await s.requestSignature({ ...base, requestId: "r1", phone: `${FAKE_SIGN_DOWN_PHONE_PREFIX}1234` })).toEqual({ ok: false, down: true, retry: true });
    const rej = await s.requestSignature({ ...base, requestId: "r2", phone: `${FAKE_SIGN_REJECT_PHONE_PREFIX}1234` });
    expect(rej.ok).toBe(true);
    if (!rej.ok) return;
    expect(await s.signatureResult({ requestId: "r2", txId: rej.txId, plaintext: PLAIN })).toEqual({ state: "rejected" });
    const ok = await s.requestSignature({ ...base, requestId: "r3", phone: "01012345678" });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(await s.signatureResult({ requestId: "r3", txId: ok.txId, plaintext: PLAIN })).toMatchObject({ state: "signed", method: "fake" });
  });
});
