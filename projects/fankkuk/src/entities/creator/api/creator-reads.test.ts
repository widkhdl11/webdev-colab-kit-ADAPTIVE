import { describe, expect, it } from "vitest";
import { readCreatorCards, readCreatorJoinOrder, readMyPublicPageHref, readSuggestDirectory } from "./creator-reads";

const ROW = {
  id: "00000000-0000-4000-b000-000000000001",
  name: "하루",
  channel: "치지직",
  channel_title: "하루의 놀이터",
  tags: ["치지직"],
  intro: "",
  alias: "haru",
  avg_approval_hours: 2,
  face_tone: "var(--face-6)",
  approval_minutes_from_orders: null,
  handle: null,
  photo_path: null,
  verified: true,
};

function fakeClient() {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args?: unknown) => {
      calls.push({ fn, args });
      return { data: fn === "my_follows" ? [] : [ROW], error: null };
    },
  } as never;
  return { calls, client };
}

describe("크리에이터 카드 읽기 — 어느 DB 읽기를 부르나 (my-account INV-A10)", () => {
  it("INV-A10: 찾기 목록은 find_creators, 그 밖의 목록은 list_creators", async () => {
    const search = fakeClient();
    await readCreatorCards(search.client, { signedIn: false, forSearch: true });
    expect(search.calls.map((c) => c.fn)).toEqual(["find_creators"]);
    const list = fakeClient();
    await readCreatorCards(list.client, { signedIn: false });
    expect(list.calls.map((c) => c.fn)).toEqual(["list_creators"]);
  });

  it("INV-A10 S10b: 한 명(onlyId)은 creator_by_id — 노출을 끈 크리에이터도 페이지 주소로 열린다", async () => {
    const one = fakeClient();
    const cards = await readCreatorCards(one.client, { signedIn: true, onlyId: ROW.id });
    expect(one.calls).toEqual([
      { fn: "creator_by_id", args: { p_id: ROW.id } },
      { fn: "my_follows", args: undefined },
    ]);
    expect(cards.map((c) => c.id)).toEqual([ROW.id]);
  });

  it("INV-A10 (실패경로): 주소의 id 가 ID 꼴이 아니면 DB 를 부르지 않고 빈 배열 — 페이지는 404 로 간다", async () => {
    const bad = fakeClient();
    expect(await readCreatorCards(bad.client, { signedIn: true, onlyId: "abc" })).toEqual([]);
    expect(bad.calls).toEqual([]);
  });
});

describe("크리에이터 색 읽기 (creator-link INV-E13·E7)", () => {
  function clientWith(row: Record<string, unknown>) {
    return { rpc: async (fn: string) => ({ data: fn === "my_follows" ? [] : [row], error: null }) } as never;
  }

  it("INV-E13 S12: 공개 읽기의 테마 색(8색)을 카드에 싣는다 — 팬컬러는 읽어도 싣지 않는다", async () => {
    const [card] = await readCreatorCards(clientWith({ ...ROW, personal_color: "#DCEBFF", fan_color: "#FFF59D" }), { signedIn: false, onlyId: ROW.id });
    expect(card?.colors).toEqual({ personal: "#DCEBFF" });
  });

  it("INV-E13 S12: 8색 밖의 진한 색(#2B4C9B)도 그대로 싣는다", async () => {
    const [card] = await readCreatorCards(clientWith({ ...ROW, personal_color: "#2B4C9B", fan_color: null }), { signedIn: false, onlyId: ROW.id });
    expect(card?.colors).toEqual({ personal: "#2B4C9B" });
  });

  it("INV-E13 (실패경로): 꼴이 틀린 값(이름 색·스타일 문장·소문자)은 없는 것(기본 모양)으로 — 칸이 없거나 null 이어도 기본", async () => {
    for (const bad of ["red", "#DCEBFF; background:url(x)", "#dcebff"]) {
      const [card] = await readCreatorCards(clientWith({ ...ROW, personal_color: bad, fan_color: "#FFF59D" }), { signedIn: false, onlyId: ROW.id });
      expect(card?.colors, bad).toEqual({ personal: null });
    }
    const [none] = await readCreatorCards(clientWith({ ...ROW, personal_color: null, fan_color: null }), { signedIn: false, onlyId: ROW.id });
    expect(none?.colors).toEqual({ personal: null });
  });
});

// 크리에이터 「내 페이지」 메뉴 칸(DECISIONS 2026-11-17 카드 d6 「메뉴에 한 칸」) — 공개로 열리는 본인 페이지 주소, 없으면 null.
describe("내 페이지 주소 (creator-link INV-E5)", () => {
  const OWN = "00000000-0000-4000-b000-000000000001";
  function client(own: unknown, card: unknown, fail?: string) {
    const calls: string[] = [];
    return {
      calls,
      client: {
        rpc: async (fn: string) => {
          calls.push(fn);
          if (fn === fail) return { data: null, error: { code: "XX000" } };
          if (fn === "my_creator_id") return { data: own, error: null };
          if (fn === "creator_by_id") return { data: card, error: null };
          throw new Error(fn);
        },
      } as never,
    };
  }

  it("INV-E5: 링크 아이디가 있으면 /아이디, 없으면 /creators/<id> — 공개 읽기(creator_by_id)에 나온 값으로", async () => {
    expect(await readMyPublicPageHref(client([{ creator_id: OWN }], [{ ...ROW, handle: "haru" }]).client)).toBe("/haru");
    expect(await readMyPublicPageHref(client([{ creator_id: OWN }], [ROW]).client)).toBe(`/creators/${OWN}`);
  });

  it("INV-E5 (실패경로): 공개 읽기에 없음(채널 없음·이용 정지)·크리에이터 줄 없음·읽기 실패면 null — 메뉴 칸이 없다", async () => {
    expect(await readMyPublicPageHref(client([{ creator_id: OWN }], []).client)).toBeNull();
    const none = client([], [ROW]);
    expect(await readMyPublicPageHref(none.client)).toBeNull();
    expect(none.calls).toEqual(["my_creator_id"]);
    expect(await readMyPublicPageHref(client([{ creator_id: OWN }], [ROW], "creator_by_id").client)).toBeNull();
    expect(await readMyPublicPageHref(client(null, [ROW], "my_creator_id").client)).toBeNull();
  });
});

describe("크리에이터 찾기의 확인됨 값과 순서 (creator-verification INV-V22)", () => {
  const A = "00000000-0000-4000-b000-00000000000a";
  const B = "00000000-0000-4000-b000-00000000000b";
  const C = "00000000-0000-4000-b000-00000000000c";
  function rows(list: { id: string; verified: boolean }[]) {
    return { rpc: async (fn: string) => ({ data: fn === "my_follows" ? [] : list.map((r) => ({ ...ROW, ...r })), error: null }) } as never;
  }

  it("INV-V22 (S22): 찾기 목록은 확인된 크리에이터가 앞 — DB 가 순서를 잃어도 화면 순서는 같다, 같은 묶음 안은 받은 순서", async () => {
    const cards = await readCreatorCards(rows([{ id: A, verified: false }, { id: B, verified: true }, { id: C, verified: false }]), { signedIn: false, forSearch: true });
    expect(cards.map((c) => [c.id, c.verified])).toEqual([[B, true], [A, false], [C, false]]);
  });

  it("INV-V22: 찾기가 아닌 목록(list_creators)은 받은 순서 그대로 — 확인 순서는 찾기에만", async () => {
    const cards = await readCreatorCards(rows([{ id: A, verified: false }, { id: B, verified: true }]), { signedIn: false });
    expect(cards.map((c) => c.id)).toEqual([A, B]);
  });

  it("INV-V22 (실패경로): 확인됨 칸이 없는 응답은 형식 오류로 거부한다 — 확인 전·확인됨을 짐작하지 않는다", async () => {
    const { verified: _omit, ...noFlag } = ROW;
    const client = { rpc: async (fn: string) => ({ data: fn === "my_follows" ? [] : [noFlag], error: null }) } as never;
    await expect(readCreatorCards(client, { signedIn: false, forSearch: true })).rejects.toThrow();
  });
});

describe("자동완성용 찾기 목록 전체 읽기 (sidebar-follow-autocomplete INV-CQ11·CQ5)", () => {
  const row = (i: number) => ({ ...ROW, id: `00000000-0000-4000-b000-${String(i).padStart(12, "0")}`, name: `사람${i}` });
  /** n = DB 에 있는 인원, cap = DB 가 한 번에 내주는 최대 줄 수, count = 전체 인원을 알려 주는가 */
  function dirClient(n: number, cap = 1000, count = true) {
    const seen: { fn?: string; select?: string; range?: [number, number]; opts?: unknown } = {};
    const client = {
      rpc: (fn: string, _args?: unknown, opts?: unknown) => {
        seen.fn = fn;
        seen.opts = opts;
        const b = {
          select: (cols: string) => {
            seen.select = cols;
            return b;
          },
          range: async (from: number, to: number) => {
            seen.range = [from, to];
            return { data: Array.from({ length: Math.min(n, to - from + 1, cap) }, (_, i) => row(i + 1)), error: null, count: count ? n : null };
          },
        };
        return b;
      },
    } as never;
    return { seen, client };
  }

  it("INV-CQ11: find_creators 를 받은 순서 그대로, 자동완성 칸만, 앞 max 명과 전체 인원을 청해 잘렸는지 안다", async () => {
    const { seen, client } = dirClient(3);
    const out = await readSuggestDirectory(client, 5);
    expect(seen.fn).toBe("find_creators");
    expect(seen.range).toEqual([0, 4]);
    expect(seen.opts).toEqual({ count: "exact" });
    expect(seen.select!.split(",").sort()).toEqual(["alias", "channel", "face_tone", "handle", "id", "name", "photo_path", "tags", "verified"]);
    expect(out.complete).toBe(true);
    expect(out.rows.map((r) => r.name)).toEqual(["사람1", "사람2", "사람3"]);
    expect(Object.keys(out.rows[0]!).sort()).toEqual(["alias", "faceTone", "handle", "id", "name", "photoPath", "platform", "tags", "verified"]);
    expect(out.rows[0]!.platform).toBe("치지직");
  });

  it("INV-CQ11 (실패경로): 상한보다 많으면 상한까지만 돌려주고 잘렸다고 알린다", async () => {
    const out = await readSuggestDirectory(dirClient(10).client, 5);
    expect(out.rows).toHaveLength(5);
    expect(out.complete).toBe(false);
  });

  it("INV-CQ11 (실패경로): DB 가 한 번에 내주는 줄 수가 max 보다 작아 덜 왔으면 잘렸다고 본다", async () => {
    const out = await readSuggestDirectory(dirClient(8, 3).client, 5);
    expect(out.rows).toHaveLength(3);
    expect(out.complete).toBe(false);
  });

  it("INV-CQ11 (실패경로): 전체 인원을 모르면 잘렸다고 본다", async () => {
    expect((await readSuggestDirectory(dirClient(3, 1000, false).client, 5)).complete).toBe(false);
  });

  it("INV-CQ11 (실패경로): 읽기 오류는 던진다(빈 목록으로 바꾸지 않는다 — INV-CQ8)", async () => {
    const client = { rpc: () => ({ select: () => ({ range: async () => ({ data: null, error: { code: "42501" } }) }) }) } as never;
    await expect(readSuggestDirectory(client, 5)).rejects.toThrow();
  });
});

// 메인 「신규 크리에이터」 줄 순서(2026-12-13) — 가입 순 목록의 ID 만 꺼낸다. 어떤 실패든 null 이라 홈은 옛 순서로 그린다
describe("readCreatorJoinOrder", () => {
  const A = "00000000-0000-4000-b000-00000000000a";
  const B = "00000000-0000-4000-b000-00000000000b";
  it("list_creators 가 준 순서 그대로 ID 만", async () => {
    const calls: string[] = [];
    const client = { rpc: async (fn: string) => (calls.push(fn), { data: [{ id: A, name: "가" }, { id: B, name: "나" }], error: null }) };
    expect(await readCreatorJoinOrder(client as never)).toEqual([A, B]);
    expect(calls).toEqual(["list_creators"]);
  });
  it("(실패경로) 오류 · 모양이 다름 · 요청 자체 실패는 모두 null — 던지지 않는다", async () => {
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(await readCreatorJoinOrder({ rpc: async () => ({ data: null, error: { code: "42501" } }) } as never)).toBeNull();
      expect(await readCreatorJoinOrder({ rpc: async () => ({ data: [{ id: "x" }], error: null }) } as never)).toBeNull();
      expect(await readCreatorJoinOrder({ rpc: async () => undefined } as never)).toBeNull();
      expect(await readCreatorJoinOrder({ rpc: async () => { throw new Error("끊김"); } } as never)).toBeNull();
    } finally {
      console.error = quiet;
    }
  });
});
