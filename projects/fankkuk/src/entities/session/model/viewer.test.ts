import { describe, expect, it, vi } from "vitest";
import { readPageViewer } from "./viewer";

// 화면용 사용자 조회(docs/specs/session-login.md INV-L2 화면용 · S2b) — Auth 에 묻지 않고 서명·만료를 확인한 결과(getClaims)만 쓴다.
// 서명 확인 자체는 라이브러리가 한다. 여기서는 확인 결과를 어떻게 받아들이는지와 Auth 에 다시 묻지 않는지를 본다.
const USER_ID = "6f1c2a3b-0000-4000-8000-0000000000aa";

function clientWith(claims: () => Promise<unknown>) {
  const getUser = vi.fn(async () => ({ data: { user: { id: USER_ID } }, error: null }));
  const rpc = vi.fn(async () => ({ data: [{ role: "fan", nickname: "별빛", login_id: "star" }], error: null }));
  // 가짜 클라이언트 — 이 시험이 쓰는 두 자리(auth.getClaims·rpc)만 있다
  const client = { auth: { getClaims: vi.fn(claims), getUser }, rpc } as unknown as Parameters<typeof readPageViewer>[0];
  return { client, getUser, rpc };
}

describe("INV-L2 화면용 사용자 조회 — 서명 확인 결과만 쓴다", () => {
  it("INV-L2 (S2b): 서명이 맞으면 그 ID 로 역할을 읽는다 — Auth 에 다시 묻지 않는다", async () => {
    const { client, getUser, rpc } = clientWith(async () => ({ data: { claims: { sub: USER_ID } }, error: null }));
    expect(await readPageViewer(client)).toEqual({ userId: USER_ID, role: "fan", nickname: "별빛", loginId: "star" });
    expect(getUser).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("my_profile");
  });

  it("INV-L2 (S2b, 실패경로): 서명이 틀리거나 만료돼 확인이 오류를 내면 로그인 안 함", async () => {
    const { client, rpc } = clientWith(async () => ({ data: null, error: new Error("invalid JWT: signature") }));
    expect(await readPageViewer(client)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("INV-L2 (S2b, 실패경로): 로그인 쿠키가 없어 확인 결과가 비면 로그인 안 함", async () => {
    const { client } = clientWith(async () => ({ data: null, error: null }));
    expect(await readPageViewer(client)).toBeNull();
  });

  it("INV-L2 (S2b, 실패경로): 확인 결과에 사용자 ID(sub)가 없거나 빈 값이면 로그인 안 함", async () => {
    for (const claims of [{}, { sub: "" }, { sub: 7 }]) {
      const { client } = clientWith(async () => ({ data: { claims }, error: null }));
      expect(await readPageViewer(client)).toBeNull();
    }
  });

  it("INV-L2 (S2b, 실패경로): 확인이 예외를 던지면 로그인 안 함", async () => {
    const { client } = clientWith(async () => {
      throw new Error("jwks 를 받지 못했다");
    });
    expect(await readPageViewer(client)).toBeNull();
  });
});
