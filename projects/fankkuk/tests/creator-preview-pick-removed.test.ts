import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// creator-link INV-E10 S10b (2026-12-06 프로필 수정 v3) — 링크 미리보기는 늘 프로필 사진이고, 미리보기 고르기를 저장하는 경로가 없다.
// DB 함수(set_my_preview_pick)와 저장된 값(preview_pick)은 남지만 사이트에서 부르는 길이 없다 — 주소·저장 함수·보내기 함수를 실제로 불러 본다.

// 라우트 모듈을 처음 불러오는 데 기본 5초를 넘길 때가 있다(여러 세션이 동시에 시험을 돌리는 중 게이트에서 두 번 시간 초과, 2026-12-12) —
// 판정은 그대로 두고 불러오기 시간만 넉넉히 준다
describe("INV-E10 S10b: 미리보기 고르기 저장 경로 없음", { timeout: 30_000 }, () => {
  it("INV-E10 S10b: /api/creator/preview-pick 라우트 파일이 없다(요청하면 404)", async () => {
    // 다른 라우트(같은 저장 묶음의 프로필 저장)는 불러진다 — 아래 실패가 「불러오는 환경」 탓이 아님을 같이 본다
    expect(typeof (await import("@/app/api/creator/profile/route")).POST).toBe("function");
    // 없는 파일이라 타입 검사가 경로를 풀지 못하게 이름을 값으로 넘긴다 — 실제로 불러 보는 것은 같다
    const gone = "@/app/api/creator/preview-pick/route";
    await expect(import(/* @vite-ignore */ gone)).rejects.toThrow(/preview-pick/);
  });

  it("INV-E10 S10b: 서버 저장 함수 savePreviewPick 이 없다 — 같은 모듈의 다른 저장 함수는 그대로", async () => {
    const mod: Record<string, unknown> = await import("@/features/creator-settings-save/model/save-creator-settings");
    expect(typeof mod.saveCreatorProfile).toBe("function");
    expect("savePreviewPick" in mod).toBe(false);
  });

  it("INV-E10 S10b: 화면의 보내기 함수 sendPreviewPick 이 없다 — 프로필 저장 보내기는 그대로", async () => {
    const mod: Record<string, unknown> = await import("@/features/creator-settings-save/api/send-creator-settings");
    expect(typeof mod.sendCreatorProfile).toBe("function");
    expect("sendPreviewPick" in mod).toBe(false);
  });
});
