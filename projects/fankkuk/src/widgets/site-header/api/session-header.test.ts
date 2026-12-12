import { describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/entities/session/model/viewer";
vi.mock("server-only", () => ({}));
vi.mock("@/shared/api/supabase/server", () => ({ createRequestSupabase: vi.fn() }));
import { readSiteHeader } from "./session-header";

const FAN = { userId: "fan-1", role: "fan", nickname: "별빛" } as Viewer;

// 부른 읽기 함수 이름을 모은다 — 무엇을 부르든 빈 목록을 돌려준다
function recordingClient() {
  const called: string[] = [];
  const rpc = (name: string) => {
    called.push(name);
    return Promise.resolve({ data: [], error: null });
  };
  return { client: { rpc } as never, called };
}

describe("readSiteHeader — 팬 사이드바", () => {
  it("선물 목록은 읽지 않고 처리할 일 수만 넘긴다(주문번호·크리에이터 이름이 브라우저로 가지 않는다)", async () => {
    const { client, called } = recordingClient();
    const props = await readSiteHeader(client, FAN, "/");
    // my_follow_zone: 사이드바 「팔로우한 크리에이터」 구역(sidebar-follow-autocomplete INV-FZ7)
    expect(called.sort()).toEqual(["fan_profile", "my_action_items", "my_follow_zone"]);
    // viewerId: 상단 바가 다른 계정의 폼 임시 저장을 지우는 데만 쓴다(session-login INV-L20) — 본인 ID 뿐이다
    expect(props).toEqual({ role: "fan", current: "/", nickname: "별빛", actionCount: 0, viewerId: FAN.userId, photoUrl: null, follows: { status: "ok", fixed: 0, items: [] } });
  });

  it("화면이 처리할 일을 이미 읽었으면 다시 읽지 않고 그 줄 수를 쓴다", async () => {
    const { client, called } = recordingClient();
    const props = await readSiteHeader(client, FAN, "/", [{}, {}]);
    expect(called.sort()).toEqual(["fan_profile", "my_follow_zone"]);
    expect(props).toMatchObject({ actionCount: 2 });
  });
});

describe("readSiteHeader — 팔로우한 크리에이터 구역 (sidebar-follow-autocomplete INV-FZ7·FZ8)", () => {
  const zoneRow = (i: number, gift: number) => ({
    id: `00000000-0000-4000-b000-00000000000${i}`,
    name: `크리${i}`,
    handle: `cr${i}`,
    photo_path: null,
    face_tone: "var(--face-1)",
    gift_count: gift,
    last_gift_at: gift > 0 ? "2026-12-01T00:00:00Z" : null,
    followed_at: "2026-11-01T00:00:00Z",
  });
  function zoneClient(rows: unknown[] | "error") {
    const rpc = (name: string) =>
      Promise.resolve(
        name === "my_follow_zone"
          ? rows === "error"
            ? { data: null, error: { message: "down" } }
            : { data: rows, error: null }
          : { data: [], error: null },
      );
    return { rpc } as never;
  }

  it("INV-FZ7: 브라우저로 가는 줄에는 id·이름·주소·사진·색만 — 선물 횟수·시각·팔로우 시각(순서 근거)은 없다", async () => {
    const props = await readSiteHeader(zoneClient([zoneRow(1, 4), zoneRow(2, 0)]), FAN, "/", []);
    const follows = (props as unknown as { follows: { status: string; items: object[] } }).follows;
    expect(follows.status).toBe("ok");
    for (const it of follows.items) expect(Object.keys(it).sort()).toEqual(["faceTone", "href", "id", "name", "photoUrl"]);
    expect(Object.keys(follows).sort()).toEqual(["fixed", "items", "status"]);
    expect(JSON.stringify(follows)).not.toMatch(/gift|followed|2026-1/);
  });

  it("INV-FZ8 ②: 선물한 사람(위 3명 자리)은 DB 순서 그대로 맨 위", async () => {
    const rows = [zoneRow(1, 5), zoneRow(2, 2), zoneRow(3, 1), ...[4, 5, 6, 7, 8].map((i) => zoneRow(i, 0))];
    for (let n = 0; n < 5; n++) {
      const props = await readSiteHeader(zoneClient(rows), FAN, "/", []);
      const names = (props as unknown as { follows: { items: { name: string }[] } }).follows.items.map((i) => i.name);
      expect(names.slice(0, 3)).toEqual(["크리1", "크리2", "크리3"]);
      // 화면이 위 고정 칸을 알 수 있게 줄 수만 싣는다(선물 횟수는 싣지 않는다)
      expect((props as unknown as { follows: { fixed: number } }).follows.fixed).toBe(3);
      expect([...names].sort()).toEqual(rows.map((r) => r.name).sort());
    }
  });

  it("팬 사이드바는 「나를 팔로우한 팬」 구역을 읽지 않는다(크리에이터 전용 — INV-FF1)", async () => {
    const { client, called } = recordingClient();
    const props = await readSiteHeader(client, FAN, "/", []);
    expect(called).not.toContain("my_follower_fans");
    expect(props).not.toHaveProperty("fans");
  });

  it("INV-FZ7 (실패경로): 구역 읽기가 실패해도 머리는 그려지고 구역만 실패 상태(빈 목록 0명과 다르다)", async () => {
    const props = await readSiteHeader(zoneClient("error"), FAN, "/", []);
    expect(props).toMatchObject({ role: "fan", follows: { status: "error" } });
  });
});

describe("readSiteHeader — 크리에이터 사이드바 「나를 팔로우한 팬」 구역 (sidebar-follow-autocomplete INV-FF)", () => {
  const CREATOR = { userId: "cr-1", role: "creator", nickname: "꿀단지" } as Viewer;
  const PHOTO = `${"a".repeat(8)}-${"b".repeat(4)}-${"c".repeat(4)}-${"d".repeat(4)}-${"e".repeat(12)}/p-3.webp`;
  const fanRow = (i: number, photo: string | null = null) => ({ id: `00000000-0000-4000-a000-00000000000${i}`, nickname: `팬${i}`, photo_path: photo });
  function fansClient(rows: unknown[] | "error") {
    const called: string[] = [];
    const rpc = (name: string) => {
      called.push(name);
      return Promise.resolve(
        name === "my_follower_fans"
          ? rows === "error"
            ? { data: null, error: { code: "57014", message: "down" } }
            : { data: rows, error: null }
          : { data: [], error: null },
      );
    };
    return { client: { rpc } as never, called };
  }

  it("INV-FF1 · FF2 (S20): 인자 없는 읽기 함수 하나를 부르고, 브라우저로 가는 줄은 id · 닉네임 · 사진 주소뿐 — DB 순서 그대로(섞기는 DB 가 한다)", async () => {
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "k");
    const { client, called } = fansClient([fanRow(3, PHOTO), fanRow(1), fanRow(2)]);
    const props = await readSiteHeader(client, CREATOR, "/", []);
    vi.unstubAllEnvs();
    expect(called).toContain("my_follower_fans");
    expect(called).not.toContain("my_follow_zone");
    const fans = (props as unknown as { fans: { status: string; items: { id: string; name: string; photoUrl: string | null }[] } }).fans;
    expect(Object.keys(fans).sort()).toEqual(["items", "status"]);
    expect(fans.items.map((f) => f.name)).toEqual(["팬3", "팬1", "팬2"]);
    for (const it of fans.items) expect(Object.keys(it).sort()).toEqual(["id", "name", "photoUrl"]);
    expect(fans.items[0]!.photoUrl).toContain(PHOTO);
    expect(fans.items[1]!.photoUrl).toBeNull();
  });

  it("INV-FF2 (실패경로): 정해진 꼴이 아닌 사진 경로는 주소로 만들지 않는다(기본 그림)", async () => {
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "k");
    const props = await readSiteHeader(fansClient([fanRow(1, "../../etc/x.webp")]).client, CREATOR, "/", []);
    vi.unstubAllEnvs();
    expect((props as unknown as { fans: { items: { photoUrl: string | null }[] } }).fans.items[0]!.photoUrl).toBeNull();
  });

  it("INV-FF6 (S25, 실패경로): 구역 읽기가 실패해도 머리는 그려지고 구역만 실패 상태(0명과 다르다)", async () => {
    const props = await readSiteHeader(fansClient("error").client, CREATOR, "/", []);
    expect(props).toMatchObject({ role: "creator", nickname: "꿀단지", fans: { status: "error" } });
  });

  it("INV-FF4: 0명이면 빈 목록(ok) — 실패와 구분된다", async () => {
    const props = await readSiteHeader(fansClient([]).client, CREATOR, "/", []);
    expect(props).toMatchObject({ fans: { status: "ok", items: [] } });
  });
});

describe("readSiteHeader — 크리에이터 이름 자리 (signup INV-U21)", () => {
  it("INV-U21: 채널을 만들기 전(닉네임 없음) 크리에이터는 이름 자리에 본인 로그인 아이디", async () => {
    const { client } = recordingClient();
    const viewer: Viewer = { userId: "cr-1", role: "creator", loginId: "honeypot" };
    expect(await readSiteHeader(client, viewer, "/", [])).toMatchObject({ role: "creator", nickname: "honeypot" });
  });

  it("INV-U21: 닉네임이 있으면 닉네임 — 아이디는 쓰지 않는다", async () => {
    const { client } = recordingClient();
    const viewer: Viewer = { userId: "cr-1", role: "creator", nickname: "꿀단지", loginId: "honeypot" };
    expect(await readSiteHeader(client, viewer, "/", [])).toMatchObject({ nickname: "꿀단지" });
  });

  it("INV-U21 (실패경로): 팬에게는 아이디를 이름 자리에 쓰지 않는다(팬은 닉네임이 언제나 있다)", async () => {
    const { client } = recordingClient();
    const viewer: Viewer = { userId: "fan-2", role: "fan", loginId: "fan_login" };
    expect(await readSiteHeader(client, viewer, "/", [])).toMatchObject({ nickname: "" });
  });
});

describe("readSiteHeader — 계정 칸 사진", () => {
  const PHOTO = `${"a".repeat(8)}-${"b".repeat(4)}-${"c".repeat(4)}-${"d".repeat(4)}-${"e".repeat(12)}/p-3.webp`;
  function profileClient(photoPath: string | null) {
    const rpc = (name: string) =>
      Promise.resolve({ data: name === "fan_profile" ? [{ nickname: "별빛", photo_path: photoPath, bg_path: null, intro: "" }] : [], error: null });
    return { rpc } as never;
  }

  it("팬 프로필 사진이 있으면 그 공개 주소를 넘긴다", async () => {
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "k");
    const props = await readSiteHeader(profileClient(PHOTO), FAN, "/", []);
    expect(props).toMatchObject({ photoUrl: expect.stringContaining(PHOTO) });
    vi.unstubAllEnvs();
  });

  it("(실패경로) 사진이 없거나 프로필을 못 읽으면 null — 기본 얼굴을 그린다", async () => {
    expect(await readSiteHeader(profileClient(null), FAN, "/", [])).toMatchObject({ photoUrl: null });
    const failing = { rpc: () => Promise.reject(new Error("down")) } as never;
    expect(await readSiteHeader(failing, FAN, "/", [])).toMatchObject({ photoUrl: null });
  });
});
