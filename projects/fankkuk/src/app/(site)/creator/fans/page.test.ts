import { beforeEach, describe, expect, it, vi } from "vitest";

// 팔로워 전체 목록 화면의 서버 읽기(스펙 creator-fan-profile INV-CP3 · S7). rpc 를 가짜로 바꿔 화면 함수를 그대로 부른다.

const rpc = vi.fn();
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/widgets/site-header/api/session-header", () => ({
  loadSession: async () => ({ supabase: { rpc }, viewer: { role: "creator" } }),
  readSiteHeader: async () => ({ role: "creator", myPageHref: "/haru" }),
}));
vi.mock("@/shared/api/supabase/detached", () => ({ readPublicStorageBase: () => "https://storage.test" }));
vi.mock("@/widgets/site-header/ui/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/widgets/site-footer/ui/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/widgets/my-nav/ui/my-shell", () => ({ MyShell: () => null }));
vi.mock("@/widgets/creator-fans/ui/follower-list-page", () => ({ FollowerListPage: () => null }));

import Page from "./page";

const ID = "00000000-0000-4000-a000-000000000003";
const open = (sp: Record<string, string>) => Page({ searchParams: Promise.resolve(sp) });

beforeEach(() => rpc.mockReset());

describe("INV-CP3 · S7: 팔로워 목록 화면", () => {
  it("INV-CP3 (실패경로): rpc 가 error 를 돌려주면 던진다 — 0명 화면으로 바꾸지 않는다", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "08006" } });
    await expect(open({})).rejects.toThrow("08006");
  });

  it("INV-CP3: 전체 45명에 9쪽을 달라면 마지막 쪽(3쪽) 주소로 보낸다", async () => {
    rpc.mockResolvedValue({ data: { total: 45, fans: [] }, error: null });
    await expect(open({ page: "9", sort: "name" })).rejects.toThrow("REDIRECT:/creator/fans?sort=name&page=3");
  });

  it("INV-CP3: 마지막 쪽 안이면 보내지 않고 그 쪽을 그린다", async () => {
    rpc.mockResolvedValue({ data: { total: 45, fans: [{ id: ID, nickname: "a", photo_path: null }] }, error: null });
    await expect(open({ page: "3" })).resolves.toBeTruthy();
    expect(rpc).toHaveBeenCalledWith("my_follower_fans_page", { p_q: null, p_sort: "gifts", p_page: 3 });
  });
});
