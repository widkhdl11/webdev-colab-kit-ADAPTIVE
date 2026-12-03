import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { redirectOf } from "./redirect-rules";

// 옛 주소는 페이지가 아니라 next.config redirects 가 308 로 넘긴다(2026-12-01 — 페이지 안 넘김은 로딩 화면 때문에 200 + meta refresh 로 나갔다).
// 받은 선물 상세(/me/revgifts/:orderNo)는 INV-J12 로 tests/fan-menu-routes.test.tsx 가 본다.
describe("옛 주소 308 넘김(next.config redirects)", () => {
  it("/notice → /notices (공지 상세 페이지는 없다)", async () => {
    const rules = await nextConfig.redirects!();
    expect(redirectOf(rules, "/notice")).toEqual({ to: "/notices", permanent: true });
    expect(redirectOf(rules, "/notices")).toBeNull();
  });

  it("/creator/customize → 프로필 수정 꾸미기 탭의 링크 미리보기 이미지 구역(2026-12-03 채널 탭에서 옮김)", async () => {
    const rules = await nextConfig.redirects!();
    expect(redirectOf(rules, "/creator/customize")).toEqual({ to: "/creator/profile?tab=look#preview-image", permanent: true });
  });

  it("INV-GB22: 닫은 옛 역조공 보내기 /creator/revgifts/new → 선물함 만들기", async () => {
    const rules = await nextConfig.redirects!();
    expect(redirectOf(rules, "/creator/revgifts/new")).toEqual({ to: "/creator/revgift-boxes/new", permanent: true });
    // 보낸 역조공 목록은 그대로 열린다
    expect(redirectOf(rules, "/creator/revgifts")).toBeNull();
  });
});
