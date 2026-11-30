import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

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

afterEach(() => vi.unstubAllEnvs());

describe("sitemap.xml", () => {
  it("모든 주소가 APP_ORIGIN 기준 전체 주소다", () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://fankkuk.com");
    expect(urls).toContain("https://fankkuk.com/creators");
    for (const u of urls) expect(u.startsWith("https://fankkuk.com")).toBe(true);
  });

  it("싣는 주소마다 실제 화면 파일이 있다", () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    for (const { url } of sitemap()) {
      const path = new URL(url).pathname;
      expect(existsSync(join(SITE_DIR, path, "page.tsx")), path).toBe(true);
    }
  });

  it("싣는 주소가 robots 에서 막히지 않는다", () => {
    vi.stubEnv("APP_ORIGIN", "https://fankkuk.com");
    vi.stubEnv("VERCEL_ENV", "production");
    const disallow = disallowOf(robots());
    for (const { url } of sitemap()) expect(blocked(new URL(url).pathname, disallow), url).toBe(false);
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
