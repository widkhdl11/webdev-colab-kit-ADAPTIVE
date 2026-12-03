import { describe, expect, it } from "vitest";
import { fakePasswordAttempts } from "@/entities/session/api/password-attempts-fake";
import { loginNoticeOf, LINK_LOGIN_SUSPENDED_PATH, newLoginLinkToken } from "@/entities/session/model/login-link";
import { SITE_INFO } from "@/shared/config/site-info";
import { linkSignIn, type LinkSignInDeps } from "./link-sign-in";
import { SIGN_IN_FAILED_MESSAGE, signIn, type PasswordAuth } from "./sign-in";

// 이용 정지된 계정의 로그인 (member-suspension INV-MS2·MS8). 인증 서버는 막힌 계정을 비밀번호와 상관없이 user_banned 로 거부한다(로컬 인증 서버로 확인 —
// 통합 시험 member-suspension-db 가 실제로 본다). 여기서는 그 뒤의 판정 — 비밀번호가 맞을 때만 사유를 읽어 안내하는지 본다.

const dev = { NODE_ENV: "development" };
const banned: PasswordAuth = { signInWithPassword: async () => ({ error: { code: "user_banned", message: "User is banned" } }) };
const RIGHT = "pw-right";

function reasonLookup() {
  const asked: { email: string; password: string }[] = [];
  // DB 함수처럼 비밀번호가 맞을 때만 사유를 준다
  const suspendedReason = async (email: string, password: string) => {
    asked.push({ email, password });
    return password === RIGHT ? "결제 취소를 반복함" : null;
  };
  return { suspendedReason, asked };
}

describe("비밀번호 로그인 — 이용 정지 (member-suspension INV-MS2·MS8)", () => {
  it("INV-MS8 (S8): 정지된 계정에 맞는 비밀번호면 정지 안내에 사유와 고객센터 이메일이 보인다", async () => {
    const { suspendedReason } = reasonLookup();
    const r = await signIn({ attempts: fakePasswordAttempts().attempts, auth: banned, env: dev, suspendedReason }, { loginId: "byeolbit_fan", password: RIGHT });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.status).toBe(403);
    expect(r.message).toContain("이용이 정지된 계정입니다");
    expect(r.message).toContain("결제 취소를 반복함");
    expect(r.message).toContain(SITE_INFO.supportEmail);
  });

  it("INV-MS8 (S8, 실패경로): 틀린 비밀번호면 평소 로그인 실패와 같은 응답이고 사유가 없다", async () => {
    const { suspendedReason } = reasonLookup();
    const r = await signIn({ attempts: fakePasswordAttempts().attempts, auth: banned, env: dev, suspendedReason }, { loginId: "byeolbit_fan", password: "wrong" });
    expect(r).toEqual({ ok: false, status: 401, message: SIGN_IN_FAILED_MESSAGE });
  });

  it("INV-MS2: 막힌 계정이 아니면(틀린 비밀번호) 정지 사유를 묻지도 않는다", async () => {
    const { suspendedReason, asked } = reasonLookup();
    const wrong: PasswordAuth = { signInWithPassword: async () => ({ error: { code: "invalid_credentials" } }) };
    const r = await signIn({ attempts: fakePasswordAttempts().attempts, auth: wrong, env: dev, suspendedReason }, { loginId: "byeolbit_fan", password: RIGHT });
    expect(r).toEqual({ ok: false, status: 401, message: SIGN_IN_FAILED_MESSAGE });
    expect(asked).toEqual([]);
  });
});

describe("알림 링크 로그인 — 이용 정지 (member-suspension INV-MS2·MS8)", () => {
  function deps(suspended: boolean | "error") {
    const calls: string[] = [];
    const d: LinkSignInDeps = {
      links: { consume: async () => "00000000-0000-4000-a000-000000000012" },
      authAdmin: {
        getUserById: async (id) => {
          calls.push("getUserById");
          return { data: { user: { id, email: "momo@login.fankkuk.invalid" } }, error: null };
        },
        generateLink: async () => {
          calls.push("generateLink");
          return { data: { properties: { hashed_token: "h" } }, error: null };
        },
      },
      auth: {
        getUser: async () => ({ data: { user: null }, error: { message: "no session" } }),
        signOut: async () => ({ error: null }),
        verifyOtp: async () => {
          calls.push("verifyOtp");
          return { data: { user: null, session: null }, error: null };
        },
      } as unknown as LinkSignInDeps["auth"],
      env: dev,
      log: () => {},
      suspended: async () => {
        if (suspended === "error") throw new Error("down");
        return suspended;
      },
    };
    return { d, calls };
  }

  it("INV-MS2 (S2): 정지된 계정의 링크는 로그인 값을 만들지 않고 정지 안내로 — 사유는 없다(INV-MS8)", async () => {
    const { d, calls } = deps(true);
    expect(await linkSignIn(d, { t: newLoginLinkToken().token })).toEqual({ outcome: "suspended" });
    expect(calls).toEqual([]);
    const notice = loginNoticeOf(new URL(LINK_LOGIN_SUSPENDED_PATH, "http://x").searchParams.get("link"));
    expect(notice).toContain("이용이 정지된 계정입니다");
    expect(notice).toContain(SITE_INFO.supportEmail);
    expect(notice).not.toContain("정지 사유");
  });

  it("INV-MS2 (실패경로): 정지 여부를 확인하지 못하면 로그인시키지 않는다", async () => {
    const { d, calls } = deps("error");
    expect(await linkSignIn(d, { t: newLoginLinkToken().token })).toEqual({ outcome: "failed" });
    expect(calls).toEqual([]);
  });

  it("INV-MS2: 정지가 아니면 평소처럼 로그인한다", async () => {
    const { d, calls } = deps(false);
    expect((await linkSignIn(d, { t: newLoginLinkToken().token })).outcome).toBe("signed_in");
    expect(calls).toEqual(["getUserById", "generateLink", "verifyOtp"]);
  });
});
