import { describe, expect, it, vi } from "vitest";
import { removeCreatorImage, saveCreatorImage } from "./save-creator-image";

// 배경사진·팬덤 심볼 저장의 앞문 (creator-link INV-E1·E12). 저장소·DB 는 가짜로 두고, 거를 요청이 저장소·DB 에 닿기 전에 멈추는지만 본다.
// 실제 저장·사진 정보 지우기·DB 거부는 통합 시험(tests/integration/creator-look-db)이 본다.

function fakeAdmin() {
  const rpc = vi.fn();
  const upload = vi.fn();
  const remove = vi.fn();
  return { admin: { rpc, storage: { from: () => ({ upload, remove }) } } as never, rpc, upload, remove };
}

const png = () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });

describe("INV-E12: 팬마크(심볼)는 권리 확인 체크 없이 저장된다 — 체크 값을 DB 에 보내지 않는다", () => {
  it("INV-E12: 체크 없이 올린 심볼이 저장소에 올라가 붙고, 붙이는 DB 함수에는 체크 값이 실리지 않는다", async () => {
    const sharp = (await import("sharp")).default;
    const buf = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#8ce" } }).png().toBuffer();
    const rpc = vi.fn(async (fn: string) =>
      fn === "creator_image_next"
        ? { data: [{ creator_id: "00000000-0000-4000-b000-000000000001", next_version: 1 }], error: null }
        : { data: [{ old_path: null, preview_pick: "photo" }], error: null },
    );
    const upload = vi.fn(async () => ({ data: {}, error: null }));
    const admin = { rpc, storage: { from: () => ({ upload, remove: vi.fn(), list: vi.fn() }) } } as never;
    const r = await saveCreatorImage({ admin, viewer: { userId: "u1", role: "creator" } }, "symbol", new Blob([new Uint8Array(buf)], { type: "image/png" }));
    expect(r).toEqual({ ok: true, path: "00000000-0000-4000-b000-000000000001/sym-1.webp", previewPick: "photo" });
    expect(upload).toHaveBeenCalledTimes(1);
    const attach = rpc.mock.calls.find(([fn]) => fn === "set_creator_image") as unknown as [string, Record<string, unknown>];
    expect(attach[1]).toEqual({ p_profile_id: "u1", p_kind: "symbol", p_version: 1 });
  });
});

describe("INV-E1: 크리에이터 본인만", () => {
  it("INV-E1 (실패경로): 로그인 안 함·팬은 저장소·DB 를 부르지 않고 거부한다 — 지우기도 같다", async () => {
    for (const [viewer, status] of [
      [null, 401],
      [{ userId: "f1", role: "fan" as const }, 403],
    ] as const) {
      const f = fakeAdmin();
      expect(await saveCreatorImage({ admin: f.admin, viewer }, "background", png())).toMatchObject({ ok: false, status });
      expect(await removeCreatorImage({ admin: f.admin, viewer }, "symbol")).toMatchObject({ ok: false, status });
      expect([f.rpc.mock.calls.length, f.upload.mock.calls.length, f.remove.mock.calls.length]).toEqual([0, 0, 0]);
    }
  });
});

describe("INV-E1: 올리기 오류 — 「이미 있음」만 409, 오래 남은 파일은 치우고 다시", () => {
  const CREATOR = { userId: "u1", role: "creator" as const };
  const CREATOR_ID = "00000000-0000-4000-b000-000000000001";
  const NOW = Date.parse("2026-10-16T12:00:00Z");
  const jpeg = async () => {
    const sharp = (await import("sharp")).default;
    const buf = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#8ce" } }).jpeg().toBuffer();
    return new Blob([new Uint8Array(buf)], { type: "image/jpeg" });
  };
  function storageFake(ageMs: number) {
    const rpc = vi.fn(async (fn: string) =>
      fn === "creator_image_next"
        ? { data: [{ creator_id: CREATOR_ID, next_version: 2 }], error: null }
        : { data: [{ old_path: null, preview_pick: "photo" }], error: null },
    );
    const upload = vi.fn();
    const remove = vi.fn(async () => ({ data: [], error: null }));
    const list = vi.fn(async () => ({ data: [{ name: "bg-2.webp", created_at: new Date(NOW - ageMs).toISOString() }], error: null }));
    return { admin: { rpc, storage: { from: () => ({ upload, remove, list }) } } as never, rpc, upload, remove };
  }
  const DUPLICATE = { data: null, error: { message: "The resource already exists", statusCode: "409" } };

  it("INV-E1 (실패경로): 방금 생긴 같은 판 파일 → 409, 지우지 않는다 / 다른 올리기 오류 → 던진다(500)", async () => {
    const fresh = storageFake(1_000);
    fresh.upload.mockResolvedValue(DUPLICATE);
    expect(await saveCreatorImage({ admin: fresh.admin, viewer: CREATOR, now: () => NOW }, "background", await jpeg())).toMatchObject({ ok: false, status: 409 });
    expect(fresh.remove).not.toHaveBeenCalled();
    const broken = storageFake(1_000);
    broken.upload.mockResolvedValue({ data: null, error: { message: "Internal Server Error", statusCode: "500" } });
    await expect(saveCreatorImage({ admin: broken.admin, viewer: CREATOR, now: () => NOW }, "background", await jpeg())).rejects.toThrow();
  });

  it("INV-E1: 오래 남은 같은 판 파일은 지우고 한 번 다시 올려 붙인다", async () => {
    const f = storageFake(10 * 60_000);
    f.upload.mockResolvedValueOnce(DUPLICATE).mockResolvedValueOnce({ data: {}, error: null });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await saveCreatorImage({ admin: f.admin, viewer: CREATOR, now: () => NOW }, "background", await jpeg());
    log.mockRestore();
    expect(r).toEqual({ ok: true, path: `${CREATOR_ID}/bg-2.webp`, previewPick: "photo" });
    expect(f.remove.mock.calls[0]).toEqual([[`${CREATOR_ID}/bg-2.webp`]]);
    expect(f.upload).toHaveBeenCalledTimes(2);
  });
});

describe("INV-E9: 배경사진 PC · 모바일 두 장(2026-12-06) — 같은 판으로 bgm-{판}.webp + bgm-{판}-m.webp", () => {
  const CREATOR = { userId: "u1", role: "creator" as const };
  const CREATOR_ID = "00000000-0000-4000-b000-000000000001";
  const PAIR_NOW = Date.parse("2026-12-06T12:00:00Z");
  const img = async (w: number, h: number) => {
    const sharp = (await import("sharp")).default;
    const buf = await sharp({ create: { width: w, height: h, channels: 3, background: "#8ce" } }).png().toBuffer();
    return new Blob([new Uint8Array(buf)], { type: "image/png" });
  };
  /** pairAgeMs: 저장소에 이미 있는 짝 파일(bgm-2-m.webp)의 나이 — 목록 읽기가 돌려준다 */
  function fake(opts: { oldPath?: string | null; attachError?: string; pairAgeMs?: number } = {}) {
    const rpc = vi.fn(async (fn: string) =>
      fn === "creator_image_next"
        ? { data: [{ creator_id: CREATOR_ID, next_version: 2 }], error: null }
        : opts.attachError
          ? { data: null, error: { code: opts.attachError } }
          : { data: [{ old_path: opts.oldPath ?? null, preview_pick: "photo" }], error: null },
    );
    const upload = vi.fn(async (_path: string, _bytes: unknown): Promise<{ data: object | null; error: unknown }> => ({ data: {}, error: null }));
    const remove = vi.fn(async (_paths: string[]) => ({ data: [], error: null }));
    const list = vi.fn(async () => ({
      data: opts.pairAgeMs === undefined ? [] : [{ name: "bgm-2-m.webp", created_at: new Date(PAIR_NOW - opts.pairAgeMs).toISOString() }],
      error: null,
    }));
    return { admin: { rpc, storage: { from: () => ({ upload, remove, list }) } } as never, rpc, upload, remove };
  }

  it("INV-E9: 두 장을 다시 구워 같은 판으로 올리고, DB 에는 PC 경로(짝 표시) 하나를 붙인다 · 옛 짝도 지운다", async () => {
    const f = fake({ oldPath: `${CREATOR_ID}/bgm-1.webp` });
    const r = await saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "background", await img(280, 100), await img(200, 100));
    expect(r).toEqual({ ok: true, path: `${CREATOR_ID}/bgm-2.webp`, previewPick: "photo" });
    expect(f.upload.mock.calls.map(([p]) => p)).toEqual([`${CREATOR_ID}/bgm-2.webp`, `${CREATOR_ID}/bgm-2-m.webp`]);
    const attach = f.rpc.mock.calls.find(([fn]) => fn === "set_creator_image") as unknown as [string, Record<string, unknown>];
    expect(attach[1]).toEqual({ p_profile_id: "u1", p_kind: "background", p_version: 2, p_pair: true });
    expect(f.remove.mock.calls.map(([p]) => p)).toEqual([[`${CREATOR_ID}/bgm-1.webp`], [`${CREATOR_ID}/bgm-1-m.webp`]]);
    // 다시 구운 webp 만 올린다(원본 png 가 아니다)
    const sharp = (await import("sharp")).default;
    for (const [, bytes] of f.upload.mock.calls) expect((await sharp(bytes as Buffer).metadata()).format).toBe("webp");
  });

  it("INV-E9 (실패경로): 붙이지 못하면 방금 올린 두 장을 함께 지운다", async () => {
    const f = fake({ attachError: "XX000" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "background", await img(280, 100), await img(200, 100))).rejects.toThrow();
    log.mockRestore();
    expect(f.remove.mock.calls).toEqual([[[`${CREATOR_ID}/bgm-2.webp`, `${CREATOR_ID}/bgm-2-m.webp`]]]);
  });

  it("INV-E9 (실패경로): 모바일 짝이 앞서 남은 파일(60초 넘게 묵음)로 「이미 있음」이면 지우고 다시 올려 붙인다", async () => {
    const f = fake({ pairAgeMs: 120_000 });
    f.upload
      .mockResolvedValueOnce({ data: {}, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "The resource already exists", statusCode: "409" } })
      .mockResolvedValueOnce({ data: {}, error: null });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await saveCreatorImage({ admin: f.admin, viewer: CREATOR, now: () => PAIR_NOW }, "background", await img(280, 100), await img(200, 100));
    log.mockRestore();
    expect(r).toMatchObject({ ok: true, path: `${CREATOR_ID}/bgm-2.webp` });
    expect(f.remove.mock.calls[0]).toEqual([[`${CREATOR_ID}/bgm-2-m.webp`]]);
    expect(f.upload).toHaveBeenCalledTimes(3);
  });

  it("INV-E9 (실패경로): 짝이 방금 생긴 파일로 「이미 있음」이면 다른 요청이 올리는 중 — 그 짝은 건드리지 않고 내가 올린 PC 파일만 지운 뒤 409", async () => {
    const f = fake({ pairAgeMs: 5_000 });
    f.upload
      .mockResolvedValueOnce({ data: {}, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "The resource already exists", statusCode: "409" } });
    const r = await saveCreatorImage({ admin: f.admin, viewer: CREATOR, now: () => PAIR_NOW }, "background", await img(280, 100), await img(200, 100));
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(f.remove.mock.calls).toEqual([[[`${CREATOR_ID}/bgm-2.webp`]]]);
    expect(f.rpc.mock.calls.some(([fn]) => fn === "set_creator_image")).toBe(false);
  });

  it("INV-E9 (실패경로): PC 사진 없이 모바일만 · 심볼에 두 번째 사진 · 모바일이 그림이 아니면 저장소·DB 에 닿기 전에 400", async () => {
    const f = fake();
    expect(await saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "background", null, await img(200, 100))).toMatchObject({ ok: false, status: 400 });
    expect(await saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "symbol", await img(40, 40), await img(40, 40))).toMatchObject({ ok: false, status: 400 });
    expect(
      await saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "background", await img(280, 100), new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })),
    ).toMatchObject({ ok: false, status: 400 });
    expect([f.rpc.mock.calls.length, f.upload.mock.calls.length]).toEqual([0, 0]);
  });

  it("INV-E9: 모바일 없이 한 장이면 예전 꼴(bg-)로 저장하고 짝 표시를 보내지 않는다 · 예전 한 장을 지울 때 짝을 찾지 않는다", async () => {
    const f = fake({ oldPath: `${CREATOR_ID}/bg-1.webp` });
    const r = await saveCreatorImage({ admin: f.admin, viewer: CREATOR }, "background", await img(280, 100));
    expect(r).toMatchObject({ ok: true, path: `${CREATOR_ID}/bg-2.webp` });
    expect(f.upload).toHaveBeenCalledTimes(1);
    const attach = f.rpc.mock.calls.find(([fn]) => fn === "set_creator_image") as unknown as [string, Record<string, unknown>];
    expect(attach[1]).not.toHaveProperty("p_pair");
    expect(f.remove.mock.calls).toEqual([[[`${CREATOR_ID}/bg-1.webp`]]]);
  });

  it("INV-E9: 배경을 지우면 옛 PC 파일과 모바일 짝을 함께 지운다", async () => {
    const f = fake({ oldPath: `${CREATOR_ID}/bgm-4.webp` });
    expect(await removeCreatorImage({ admin: f.admin, viewer: CREATOR }, "background")).toMatchObject({ ok: true, path: null });
    expect(f.remove.mock.calls.map(([p]) => p)).toEqual([[`${CREATOR_ID}/bgm-4.webp`], [`${CREATOR_ID}/bgm-4-m.webp`]]);
  });
});

describe("INV-E9: 배경 짝 경로 꼴은 한 가지 — 저장·화면(backgroundMobilePath)과 탈퇴 지우기(filesToRemove)가 같다", () => {
  it("INV-E9: 같은 경로에서 두 쪽이 만드는 짝이 같다 · 예전 bg-·심볼·짝 자신은 짝이 없다", async () => {
    const { backgroundMobilePath } = await import("@/entities/creator/model/link-images");
    const { filesToRemove } = await import("@/entities/withdrawal/model/photo-deletions");
    const C = "00000000-0000-4000-b000-000000000001";
    for (const p of [`${C}/bgm-1.webp`, `${C}/bgm-42.webp`, `${C}/bg-5.webp`, `${C}/sym-1.webp`, `${C}/bgm-1-m.webp`]) {
      const pair = backgroundMobilePath(p);
      expect(filesToRemove("creator-photos", [p])).toEqual(pair ? [p, pair] : [p]);
    }
    expect(backgroundMobilePath(`${C}/bgm-1.webp`)).toBe(`${C}/bgm-1-m.webp`);
  });
});
