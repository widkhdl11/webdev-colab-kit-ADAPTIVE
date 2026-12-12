import { describe, expect, it, vi } from "vitest";
import { readCreatorFanProfile, readMyFollowerPage } from "./read-creator-fan";

// 크리에이터가 보는 팬 공개 프로필 · 팔로워 목록 서버 읽기(스펙 creator-fan-profile INV-CP1 · CP3 · CP5, S7).
// rpc 를 가짜로 바꿔 「읽기 실패는 던진다 · 빈 결과는 없는 팬 · 한 행은 프로필」을 붙든다.

const ID = "00000000-0000-4000-a000-000000000003";
const ROW = { id: ID, nickname: "구름빵", photo_path: null, bg_path: null, intro: "안녕", joined_on: "2026-03-02" };
const fakeRpc = (result: { data: unknown; error: { code: string } | null }) => {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
};

describe("INV-CP5 · S7: 팬 한 명 읽기", () => {
  it("INV-CP5 (실패경로): rpc 가 error 를 돌려주면 던진다 — 없는 팬(404)으로 바꾸지 않는다", async () => {
    const { client } = fakeRpc({ data: null, error: { code: "08006" } });
    await expect(readCreatorFanProfile(client, ID)).rejects.toThrow("08006");
  });

  it("INV-CP1 · CP5: 빈 결과([])면 null — 화면은 없는 화면(404)", async () => {
    const { client, rpc } = fakeRpc({ data: [], error: null });
    await expect(readCreatorFanProfile(client, ID)).resolves.toBeNull();
    expect(rpc).toHaveBeenCalledWith("creator_fan_profile", { p_fan: ID });
  });

  it("INV-CP2: 한 행이면 그 팬의 프로필", async () => {
    const { client } = fakeRpc({ data: [ROW], error: null });
    await expect(readCreatorFanProfile(client, ID)).resolves.toEqual({ id: ID, nickname: "구름빵", photoPath: null, bgPath: null, intro: "안녕", joinedOn: "2026-03-02" });
  });

  it("INV-CP5 (실패경로): 응답 꼴이 틀리면 던진다(배열 아님 · 행 꼴 틀림)", async () => {
    await expect(readCreatorFanProfile(fakeRpc({ data: null, error: null }).client, ID)).rejects.toThrow();
    await expect(readCreatorFanProfile(fakeRpc({ data: [{ ...ROW, id: "x" }], error: null }).client, ID)).rejects.toThrow();
  });

  it("INV-CP5: 주소 id 가 uuid 꼴이 아니면 DB 에 묻지 않고 null", async () => {
    const { client, rpc } = fakeRpc({ data: [ROW], error: null });
    await expect(readCreatorFanProfile(client, "not-a-uuid")).resolves.toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("INV-CP3: 팔로워 한 쪽 읽기", () => {
  it("INV-CP3: 주소 값을 DB 인자로 넘기고 응답을 전체 수 + 줄로", async () => {
    const { client, rpc } = fakeRpc({ data: { total: 1, fans: [{ id: ID, nickname: "a", photo_path: null }] }, error: null });
    await expect(readMyFollowerPage(client, { q: "a", sort: "name", page: 2 })).resolves.toEqual({ total: 1, fans: [{ id: ID, nickname: "a", photoPath: null }] });
    expect(rpc).toHaveBeenCalledWith("my_follower_fans_page", { p_q: "a", p_sort: "name", p_page: 2 });
  });

  it("INV-CP3 (실패경로): rpc 가 error 를 돌려주면 던진다 — 0명으로 바꾸지 않는다", async () => {
    const { client } = fakeRpc({ data: null, error: { code: "42501" } });
    await expect(readMyFollowerPage(client, { q: null, sort: "gifts", page: 1 })).rejects.toThrow("42501");
  });
});
