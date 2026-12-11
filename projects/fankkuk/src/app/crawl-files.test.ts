import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCreatorCards } from "@/entities/creator/api/creator-reads";
import robots from "./robots";
import sitemap from "./sitemap";

vi.mock("@/shared/api/supabase/detached", () => ({ createPublicReadSupabase: () => ({ rpc: vi.fn() }) }));
vi.mock("@/entities/creator/api/creator-reads", () => ({ readCreatorCards: vi.fn() }));
const readCards = vi.mocked(readCreatorCards);

// robots.txt·sitemap.xml (2026-11-30, 구글 서치 콘솔·네이버 서치어드바이저 등록)

const SITE_DIR = join(__dirname, "(site)");

function disallowOf(r: ReturnType<typeof robots>): string[] {
  const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  const d = rules.disallow ?? [];
  return Array.isArray(d) ? d : [d];
}

/** 구글·네이버의 robots 규칙대로 — 앞부분이 같으면 막힘, 끝 $ 는 「정확히 그 주소」 */
function blocked(path: string, disallow: string[]): boolean {
  return disallow.some((p) => (p.endsWith("$") ? path === p.slice(0, -1) : path.startsWith(p)));
}

/** $ 를 모르는 로봇 — 규칙을 글자 그대로 앞부분 비교 */
function blockedLiteral(path: string, disallow: string[]): boolean {
  return disallow.some((p) => path.startsWith(p));
}

beforeEach(() => readCards.mockResolvedValue([]));
afterEach(() => {
  vi.unstubAllEnvs();
  readCards.mockReset();
});

/** 시험용 크리에이터 카드 — sitemap 이 읽는 칸(id·handle)만 의미가 있다 */
function card(id: string, handle: string | null): Awaited<ReturnType<typeof readCreatorCards>>[number] {
  return { id, handle } as Awaited<ReturnType<typeof readCreatorCards>>[number];
}

async function sitemapPaths(): Promise<string[]> {
  return (await sitemap()).map((e) => new URL(e.url).pathname);
}

describe("sitemap.xml", () => {
  it("모든 주소가 APP_ORIGIN 기준 전체 주소다", async () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain("https://fankkuk.com");
    expect(urls).toContain("https://fankkuk.com/creators");
    for (const u of urls) expect(u.startsWith("https://fankkuk.com")).toBe(true);
  });

  it("고정 화면마다 실제 화면 파일이 있다", async () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    for (const path of await sitemapPaths()) {
      // 첫 화면은 로딩 화면을 홈에만 두려고 (home) 묶음 안에 있다 — 묶음 폴더는 주소에 나오지 않는다
      const dir = path === "/" ? join(SITE_DIR, "(home)") : join(SITE_DIR, path);
      expect(existsSync(join(dir, "page.tsx")), path).toBe(true);
    }
  });

  it("크리에이터 찾기 목록(본인 확인·검색 노출 켬)의 크리에이터 페이지를 싣는다 — 주소가 있으면 링크 주소, 없으면 옛 페이지 주소", async () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    readCards.mockResolvedValue([card("6f1c2a3b-0000-4000-8000-000000000001", "meow"), card("6f1c2a3b-0000-4000-8000-000000000002", null)]);
    const paths = await sitemapPaths();
    expect(paths).toContain("/meow");
    expect(paths).toContain("/creators/6f1c2a3b-0000-4000-8000-000000000002");
    // 로그인과 상관없는 공개 목록, 크리에이터 찾기와 같은 사람(검색 노출을 끈 크리에이터는 빠진다)
    expect(readCards).toHaveBeenCalledWith(expect.anything(), { signedIn: false, forSearch: true });
    // 크리에이터 페이지 화면 파일
    expect(existsSync(join(SITE_DIR, "[handle]", "page.tsx"))).toBe(true);
    expect(existsSync(join(SITE_DIR, "creators", "[id]", "page.tsx"))).toBe(true);
  });

  it("크리에이터 목록을 읽지 못하면 고정 화면만 싣는다(sitemap 이 오류가 되지 않는다)", async () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    vi.spyOn(console, "error").mockImplementation(() => {});
    readCards.mockRejectedValue(new Error("크리에이터 목록을 읽지 못했다: 500"));
    const paths = await sitemapPaths();
    expect(paths).toContain("/creators");
    expect(paths).toHaveLength(18);
  });

  it("싣는 주소가 robots 에서 막히지 않는다", async () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    vi.stubEnv("VERCEL_ENV", "production");
    readCards.mockResolvedValue([card("6f1c2a3b-0000-4000-8000-000000000001", "homerun")]);
    const disallow = disallowOf(robots());
    for (const path of await sitemapPaths()) expect(blocked(path, disallow), path).toBe(false);
  });
});

describe("robots.txt", () => {
  it("운영: 로그인 화면·API·운영자 화면을 막고 sitemap 주소를 알린다", () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    vi.stubEnv("VERCEL_ENV", "production");
    const r = robots();
    const disallow = disallowOf(r);
    for (const p of ["/api/x", "/admin", "/creator/settings", "/me/actions", "/home", "/gifts/G-1", "/password/forgot"]) {
      expect(blocked(p, disallow), p).toBe(true);
    }
    // 공개 화면 「/creators」와, 막는 주소로 시작하는 크리에이터 개인 페이지(/[handle])는 걸리지 않는다
    for (const p of ["/creators", "/meow", "/memo_01", "/homerun", "/giftshop", "/adminlee", "/apis", "/passwords"]) {
      expect(blocked(p, disallow), p).toBe(false);
      expect(blockedLiteral(p, disallow), `$ 를 모르는 로봇: ${p}`).toBe(false);
    }
    expect(r.sitemap).toBe("https://fankkuk.com/sitemap.xml");
  });

  it("운영이 아닌 Vercel 배포(미리보기)는 전부 막는다", () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(disallowOf(robots())).toEqual(["/"]);
    expect(robots().sitemap).toBeUndefined();
  });
});
