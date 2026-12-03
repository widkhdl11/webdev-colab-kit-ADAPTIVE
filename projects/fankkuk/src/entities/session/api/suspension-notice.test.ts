import { describe, expect, it } from "vitest";
import { accountSuspendedOf } from "./suspension-notice";

// 알림 링크 로그인의 정지 확인 (member-suspension INV-MS2).
const clientWith = (result: { data: unknown; error: { code: string } | null }) => ({ rpc: async () => result }) as never;

describe("정지 여부 읽기 (member-suspension INV-MS2)", () => {
  it("INV-MS2: DB 가 참이면 정지, 거짓이면 아님", async () => {
    expect(await accountSuspendedOf(clientWith({ data: true, error: null }))("a")).toBe(true);
    expect(await accountSuspendedOf(clientWith({ data: false, error: null }))("a")).toBe(false);
  });

  it("INV-MS2 (실패경로): 읽기 오류는 로그인 실패로 — 정지 아님으로 넘기지 않는다", async () => {
    await expect(accountSuspendedOf(clientWith({ data: null, error: { code: "42501" } }))("a")).rejects.toThrow();
  });

  it("INV-MS2: 정지 함수가 아직 없는 DB(PGRST202)에는 정지 계정이 있을 수 없어 정지 아님 — 코드가 DB 보다 먼저 배포돼도 링크 로그인이 막히지 않는다", async () => {
    expect(await accountSuspendedOf(clientWith({ data: null, error: { code: "PGRST202" } }))("a")).toBe(false);
  });
});
