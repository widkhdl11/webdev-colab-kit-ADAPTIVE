import { beforeEach, describe, expect, it, vi } from "vitest";

// 크리에이터가 보는 팬 공개 프로필 화면의 서버 읽기(스펙 creator-fan-profile INV-CP1 · CP5 · S7). rpc 를 가짜로 바꿔 화면 함수를 그대로 부른다.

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
  readSiteHeader: async () => ({ role: "creator" }),
}));
vi.mock("@/shared/api/supabase/detached", () => ({ readPublicStorageBase: () => "https://storage.test" }));
vi.mock("@/widgets/site-header/ui/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/widgets/site-footer/ui/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/widgets/creator-fans/ui/fan-profile-page", () => ({ FanProfilePage: () => null }));

import { FanProfilePage } from "@/widgets/creator-fans/ui/fan-profile-page";
import Page from "./page";

const ID = "00000000-0000-4000-a000-000000000003";
const ROW = { id: ID, nickname: "구름빵", photo_path: null, bg_path: null, intro: "안녕", joined_on: "2026-03-02" };
const open = (fanId: string) => Page({ params: Promise.resolve({ fanId }) });

/** 화면 함수가 돌려준 트리에서 FanProfilePage 에 넘긴 값을 찾는다 */
function findProps(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== "object") return null;
  const el = node as { type?: unknown; props?: { children?: unknown } & Record<string, unknown> };
  if (el.type === FanProfilePage) return el.props ?? null;
  const kids = el.props?.children;
  for (const k of Array.isArray(kids) ? kids : [kids]) {
    const got = findProps(k);
    if (got) return got;
  }
  return null;
}

beforeEach(() => rpc.mockReset());

describe("INV-CP1 · CP5 · S7: 팬 공개 프로필 화면", () => {
  it("INV-CP5 (실패경로): rpc 가 error 를 돌려주면 던진다 — 없는 화면(404)으로 바꾸지 않는다", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "08006" } });
    await expect(open(ID)).rejects.toThrow("08006");
  });

  it("INV-CP1 · CP5: 빈 결과([])면 없는 화면(notFound)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(open(ID)).rejects.toThrow("NOT_FOUND");
  });

  it("INV-CP2: 한 행이면 그 팬의 프로필을 그린다", async () => {
    rpc.mockResolvedValue({ data: [ROW], error: null });
    const tree = await open(ID);
    expect(findProps(tree)?.fan).toEqual({ id: ID, nickname: "구름빵", photoPath: null, bgPath: null, intro: "안녕", joinedOn: "2026-03-02" });
  });
});
