import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { BANNER_ALT_MAX, BANNER_BUCKET, BANNER_FRAME, BANNER_RATIO_TOLERANCE, type BannerSlot } from "@/entities/banner/model/banner";
import { bannerAltOk, bannerLinkKind } from "@/entities/banner/model/banner-rules";
import { BANNER_RATIO_MESSAGE } from "@/features/admin-banner-edit/model/banner-image";
import { BANNER_MESSAGES } from "@/features/admin-banner-edit/model/banner-messages";
import { orderBanners, removeBanner, saveBanner } from "@/features/admin-banner-edit/model/save-banner";
import { adminClient, anonClient, psql, psqlError, signedInClient } from "./helpers";

// 광고 배너 (docs/specs/banners.md INV-Y1~Y11, S1~S11b) — 로컬 DB·저장소에 실제로 붙는다.
// 2026-12-08: 배너는 그림 + 「그림 속 글자」(대체 글, INV-Y6)이고 자리(main 큰 배너 · side 옆 세로 배너)가 있다(INV-Y11). 그림 비율은 자리마다(INV-Y4).
// 시드: fankkuk_admin = 대표 운영자(팬꾹 운영), fankkuk_staff = 직원 운영자(팬꾹 직원), byeolbit_fan = 팬, haru_creator = 크리에이터.
// 시험이 만든 배너는 id 로 모아 두고 지운다(로컬에 개발용 배너가 있어도 건드리지 않는다). 기록 표는 추가만이라 트리거를 끄고 지운다.

const OWNER_ID = "00000000-0000-4000-a000-000000000021";
const STAFF_ID = "00000000-0000-4000-a000-000000000022";
const PUBLIC_BUCKETS = ["banner-images", "creator-photos", "fan-photos"];

/** 이 시험이 만든 배너 id — 끝날 때 이것만 지운다 */
const made = new Set<string>();
const keep = (id: string | null | undefined): string => {
  if (!id) throw new Error("배너 id 가 없다");
  made.add(id);
  return id;
};

const fakePath = () => `b-${crypto.randomUUID().replaceAll("-", "")}.webp`;
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;

const ALT = "시험 배너 그림 속 글자";

type Fields = { slot?: BannerSlot; altText?: string; link?: string; isAd?: boolean; startsOn?: string; endsOn?: string | null };

/** 운영자 함수로 배너를 만든다(그림 파일 없이 경로만 — DB 시험용). */
async function createByRpc(who: string, f: Fields = {}): Promise<{ id: string | null; code: string | null }> {
  const c = await signedInClient(who);
  const r = await c.rpc("admin_create_banner", {
    p_slot: f.slot ?? "main",
    p_alt_text: f.altText ?? ALT,
    p_link: f.link ?? "/about",
    p_is_ad: f.isAd ?? false,
    p_starts_on: f.startsOn ?? "2026-10-01",
    p_ends_on: f.endsOn ?? null,
    p_image_path: fakePath(),
  });
  const id = (r.data as string | null) ?? null;
  if (id) made.add(id);
  return { id, code: r.error?.code ?? null };
}

/** DB 소유자로 바로 넣는다 — 날짜·순서·만든 때를 정해 둘 때. */
function insertDirect(f: { starts: string; ends: string | null; slot?: BannerSlot; order?: number; createdAt?: string; isAd?: boolean; id?: string; link?: string }): string {
  return keep(
    psql(
      `insert into public.banners (id, slot, alt_text, link, is_ad, starts_on, ends_on, sort_order, image_path, created_at, created_by, updated_by)
       values (${f.id ? `'${f.id}'` : "gen_random_uuid()"}, '${f.slot ?? "main"}', ${q(ALT)}, ${q(f.link ?? "/about")}, ${f.isAd ?? false}, '${f.starts}', ${f.ends ? `'${f.ends}'` : "null"}, ${f.order ?? 0}, ${q(fakePath())},
         ${f.createdAt ? `'${f.createdAt}'` : "now()"}, '${STAFF_ID}', '${STAFF_ID}') returning id`,
    ).split("\n")[0],
  );
}

const ids = () => [...made].map((id) => `'${id}'`).join(",") || "null";
const countMade = () => Number(psql(`select count(*) from public.banners where id in (${ids()})`));
const linkOf = (id: string) => psql(`select coalesce((select link from public.banners where id = '${id}'), '')`);
/** 그 시각·자리의 공개 읽기 중 이 시험이 만든 것만, id 를 | 로 */
const listAt = (at: string, slot: BannerSlot) => psql(`select coalesce(string_agg(id::text, '|'), '') from public.list_banners_at(${at}, '${slot}') where id in (${ids()})`);

async function storedNames(): Promise<string[]> {
  const r = await adminClient().storage.from(BANNER_BUCKET).list("", { limit: 1000 });
  return (r.data ?? []).map((f) => f.name).filter((n) => n !== ".emptyFolderPlaceholder");
}

async function cleanup(): Promise<void> {
  if (made.size > 0) {
    psql(
      [
        "begin;",
        "set local session_replication_role = replica;",
        `delete from public.banner_changes where banner_id in (${ids()});`,
        `delete from public.banners where id in (${ids()});`,
        "commit;",
      ].join(" "),
    );
    made.clear();
  }
  // 시험이 올린 파일만 — 남은(시험이 아닌) 배너가 쓰는 그림은 두고 나머지를 지운다
  const kept = new Set(psql("select coalesce(string_agg(image_path, ','), '') from public.banners").split(",").filter(Boolean));
  const stray = (await storedNames()).filter((n) => !kept.has(n));
  if (stray.length > 0) await adminClient().storage.from(BANNER_BUCKET).remove(stray);
}

afterEach(cleanup);

/** 위치 정보(GPS)와 촬영 기기 정보를 넣은 JPEG. 크기는 자리 비율로(기본 큰 배너 3:1). */
function photoWithGps(color = "#8ce", width = 1500, height = 500): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg()
    .withExif({ IFD0: { Make: "FankkukOpsCam", Model: "Spy-3" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 33/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "126/1 58/1 0/1" } })
    .toBuffer();
}
const sidePhoto = (color = "#fc8") => photoWithGps(color, 916, 1717);
const blob = (buf: Uint8Array, type = "image/jpeg") => new Blob([new Uint8Array(buf)], { type });

async function opsDeps(who = "fankkuk_staff") {
  return { session: await signedInClient(who), storage: adminClient().storage };
}

const input = (f: Fields & { id?: string | null } = {}) => ({
  id: f.id ?? null,
  slot: f.id ? null : (f.slot ?? "main"),
  altText: f.altText ?? ALT,
  link: f.link ?? "/about",
  isAd: f.isAd ?? false,
  startsOn: f.startsOn ?? "2026-10-01",
  endsOn: f.endsOn ?? null,
});

/** 서버 저장 경로로 만들고 id 를 모아 둔다 */
async function saveAndKeep(deps: Awaited<ReturnType<typeof opsDeps>>, body: unknown, image: Blob | null) {
  const r = await saveBanner(deps, body, image);
  if (r.status === 200 && typeof r.body.id === "string") made.add(r.body.id);
  return r;
}

describe("운영자만 바꾼다 (INV-Y1)", () => {
  it("INV-Y1 (S1): 운영자가 만들고, 링크를 고치고, 순서를 바꾸고, 내림 — 넷 다 반영된다", async () => {
    const staff = await signedInClient("fankkuk_staff");
    const a = (await createByRpc("fankkuk_staff", { link: "/a" })).id!;
    const b = (await createByRpc("fankkuk_staff", { link: "/b" })).id!;
    expect(countMade()).toBe(2);
    const edit = await staff.rpc("admin_edit_banner", { p_id: a, p_alt_text: ALT, p_link: "/a2", p_is_ad: true, p_starts_on: "2026-10-01", p_ends_on: null });
    expect(edit.error).toBeNull();
    expect(linkOf(a)).toBe("/a2");
    expect((await staff.rpc("admin_set_banner_order", { p_slot: "main", p_ids: [b, a] })).error).toBeNull();
    expect(psql(`select string_agg(link, '|' order by sort_order, created_at) from public.banners where id in (${ids()})`)).toBe("/b|/a2");
    const removed = await staff.rpc("admin_remove_banner", { p_id: b });
    expect(removed.error).toBeNull();
    expect(typeof removed.data).toBe("string");
    expect(linkOf(b)).toBe("");
  });

  it("INV-Y1 (S1b, 실패경로): 팬·크리에이터·로그인 안 한 사람이 만들기·고치기·순서·그림·내리기를 DB 함수로 직접 부름 → 모두 거부, 표는 그대로", async () => {
    const id = (await createByRpc("fankkuk_staff", { link: "/original" })).id!;
    const before = psql(`select link || sort_order || image_path from public.banners where id = '${id}'`);
    const callers = [await signedInClient("byeolbit_fan"), await signedInClient("haru_creator"), anonClient()];
    for (const c of callers) {
      const add = await c.rpc("admin_create_banner", { p_slot: "main", p_alt_text: ALT, p_link: "/sneak", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null, p_image_path: fakePath() });
      expect(add.error?.code).toBe("42501");
      const edit = await c.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_link: "/changed", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null });
      expect(edit.error?.code).toBe("42501");
      const both = await c.rpc("admin_edit_banner_with_image", { p_id: id, p_alt_text: ALT, p_link: "/changed", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null, p_image_path: fakePath() });
      expect(both.error?.code).toBe("42501");
      expect((await c.rpc("admin_set_banner_order", { p_slot: "main", p_ids: [id] })).error?.code).toBe("42501");
      expect((await c.rpc("admin_set_banner_image", { p_id: id, p_image_path: fakePath() })).error?.code).toBe("42501");
      expect((await c.rpc("admin_remove_banner", { p_id: id })).error?.code).toBe("42501");
    }
    // 운영자 목록도 운영자가 아니면 빈 목록
    expect((await (await signedInClient("byeolbit_fan")).rpc("admin_banners")).data).toEqual([]);
    expect(psql(`select link || sort_order || image_path from public.banners where id = '${id}'`)).toBe(before);
    expect(psql("select count(*) from public.banners where link in ('/sneak', '/changed')")).toBe("0");
  });

  it("INV-Y1 (S1c, 실패경로): 로그인한 팬이 화면 쪽 키로 배너 표에 바로 넣기·고치기·지우기 → 모두 거부", async () => {
    const id = (await createByRpc("fankkuk_staff", { link: "/table" })).id!;
    const fan = await signedInClient("byeolbit_fan");
    const ins = await fan.from("banners").insert({ slot: "main", alt_text: ALT, link: "/direct", starts_on: "2026-10-01", image_path: fakePath(), created_by: STAFF_ID, updated_by: STAFF_ID });
    expect(ins.error).not.toBeNull();
    const upd = await fan.from("banners").update({ link: "/changed" }).eq("id", id).select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    const del = await fan.from("banners").delete().eq("id", id).select();
    expect(del.error !== null || (del.data ?? []).length === 0).toBe(true);
    expect(linkOf(id)).toBe("/table");
    expect(psql("select count(*) from public.banners where link = '/direct'")).toBe("0");
    expect(psql("select count(*) from pg_policies where schemaname = 'public' and tablename = 'banners'")).toBe("0");
    expect(psql("select relrowsecurity from pg_class where oid = 'public.banners'::regclass")).toBe("t");
  });

  it("INV-Y1 (실패경로): 운영자 확인 없이 그림 저장 경로를 부름(팬) → 404, 올린 파일을 열지도 않고 저장소에 아무것도 생기지 않는다", async () => {
    const before = await storedNames();
    let opened = 0;
    const spy = blob(await photoWithGps());
    const watched = Object.assign(spy, {
      arrayBuffer: () => {
        opened += 1;
        return Blob.prototype.arrayBuffer.call(spy);
      },
    });
    const r = await saveBanner(await opsDeps("byeolbit_fan"), input(), watched);
    expect(r.status).toBe(404);
    expect(opened).toBe(0);
    expect((await storedNames()).sort()).toEqual(before.sort());
  });
});

describe("지금 보이는 배너만 (INV-Y2)", () => {
  it("INV-Y2 (S2): 오늘(한국) 2026-10-20 — 넷 중 첫째·넷째만 공개, 운영자 상태는 보이는 중·예정·끝남·보이는 중", () => {
    const b1 = insertDirect({ starts: "2026-10-14", ends: "2026-10-20", order: 1 });
    const b2 = insertDirect({ starts: "2026-10-21", ends: null, order: 2 });
    const b3 = insertDirect({ starts: "2026-10-01", ends: "2026-10-19", order: 3 });
    const b4 = insertDirect({ starts: "2026-10-20", ends: null, order: 4 });
    const at = "'2026-10-20T12:00:00+09:00'";
    expect(listAt(at, "main")).toBe(`${b1}|${b4}`);
    expect(psql(`select string_agg(state, '|' order by sort_order) from public.admin_banners_at(${at}) where id in (${ids()})`)).toBe("live|scheduled|ended|live");
    expect([b2, b3]).toHaveLength(2);
  });

  it("INV-Y2 (S2b, 실패경로): 한국 10-21 00:30(UTC 로는 10-20) — 끝 날짜 10-20 인 배너는 나오지 않는다. 10-20 23:59 에는 나온다", () => {
    const end20 = insertDirect({ starts: "2026-10-14", ends: "2026-10-20" });
    const start21 = insertDirect({ starts: "2026-10-21", ends: null });
    expect(listAt("'2026-10-21T00:30:00+09:00'", "main")).toBe(start21);
    expect(listAt("'2026-10-20T23:59:00+09:00'", "main")).toBe(end20);
  });

  it("INV-Y2: 실제 공개 읽기(로그인 없이)는 오늘 보이는 배너만 — 운영자 목록과 같은 상태 규칙", async () => {
    const today = psql("select public.banner_korea_date(now())::text");
    const tomorrow = psql("select (public.banner_korea_date(now()) + 1)::text");
    const yesterday = psql("select (public.banner_korea_date(now()) - 1)::text");
    const t = (await createByRpc("fankkuk_staff", { link: "/today", startsOn: today, endsOn: today, isAd: true })).id!;
    const n = (await createByRpc("fankkuk_staff", { link: "/tomorrow", startsOn: tomorrow })).id!;
    const y = (await createByRpc("fankkuk_staff", { link: "/yesterday", startsOn: yesterday, endsOn: yesterday })).id!;
    const pub = await anonClient().rpc("list_banners", { p_slot: "main" });
    expect(pub.error).toBeNull();
    const mine = (pub.data as Record<string, unknown>[]).filter((r) => made.has(String(r.id)));
    expect(mine.map((r) => r.id)).toEqual([t]);
    expect(mine[0]!.is_ad).toBe(true);
    // 공개 함수는 지금 시각을 안쪽 함수(한국 날짜로 거름)에 그대로 넘긴다 — 둘의 결과가 같아야 한다
    expect(psql("select (select coalesce(array_agg(id), '{}') from public.list_banners('main')) = (select coalesce(array_agg(id), '{}') from public.list_banners_at(now(), 'main'))")).toBe("t");
    expect(psql("select pg_get_functiondef('public.list_banners(text)'::regprocedure) like '%list_banners_at(now(), p_slot)%'")).toBe("t");
    const ops = (await (await signedInClient("fankkuk_admin")).rpc("admin_banners")).data as { id: string; state: string }[];
    const stateOf = (id: string) => ops.find((r) => r.id === id)?.state;
    expect([stateOf(t), stateOf(n), stateOf(y)]).toEqual(["live", "scheduled", "ended"]);
  });

  it("INV-Y2 (S2c, 실패경로): 로그인 안 한 사람이 배너 표를 직접 읽음 → 빈 결과(예정·끝난 배너·만든 사람이 보이지 않음)", async () => {
    insertDirect({ starts: "2099-01-01", ends: null });
    insertDirect({ starts: "2026-01-01", ends: null });
    for (const c of [anonClient(), await signedInClient("byeolbit_fan")]) {
      // 빈 결과는 권한 거부(42501)로 온다 — 표 이름이 틀리거나 다른 오류면 이 시험이 잡는다
      const r = await c.from("banners").select("*");
      expect(r.error?.code).toBe("42501");
      expect(r.data).toBeNull();
      const log = await c.from("banner_changes").select("*");
      expect(log.error?.code).toBe("42501");
    }
    expect(psql("select count(*) from pg_policies where schemaname = 'public' and tablename in ('banners', 'banner_changes')")).toBe("0");
    expect(psql("select string_agg(relname || '=' || relrowsecurity, ',' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relname in ('banners', 'banner_changes')")).toBe(
      "banner_changes=true,banners=true",
    );
  });

  it("INV-Y2 (S2d, 실패경로): 끝 날짜가 시작보다 앞서는 배너 → 함수도 DB 제약도 거부. 같은 날은 된다", async () => {
    expect((await createByRpc("fankkuk_staff", { startsOn: "2026-10-20", endsOn: "2026-10-19" })).code).toBe("22023");
    expect(psqlError(`update public.banners set ends_on = starts_on - 1 where id = '${insertDirect({ starts: "2026-10-20", ends: null })}'`)).toMatch(/banners_period_ok/);
    expect((await createByRpc("fankkuk_staff", { startsOn: "2026-10-20", endsOn: "2026-10-20" })).code).toBeNull();
  });
});

const GOOD_LINKS = ["/about", "/#price", "/", "/creators?tag=버추얼", "https://youtube.com/@haru", "https://chzzk.naver.com/momo", "https://a.com:8443/x?y=1#z"];
const BAD_LINKS = [
  "javascript:alert(1)",
  "http://a.com",
  "//evil.com",
  "/\\evil.com",
  "data:text/html,x",
  "/ a",
  "https://",
  "https:///x",
  "HTTPS://a.com",
  "https://a.com/x y",
  "/a\tb",
  "/a　b",
  "/a b",
  "https://user@evil.com",
  "about",
  `/${"a".repeat(500)}`,
];

describe("누르면 가는 곳 (INV-Y3)", () => {
  it("INV-Y3 (S3): /about · /#price · https://youtube.com/@haru 는 저장된다", async () => {
    for (const link of ["/about", "/#price", "https://youtube.com/@haru"]) {
      expect((await createByRpc("fankkuk_staff", { link })).code).toBeNull();
    }
    expect(countMade()).toBe(3);
  });

  it("INV-Y3 (S3b, 실패경로): javascript:·http:·//·/\\·data:·「/ a」 등 → 만들기·고치기 함수가 거부하고, DB 제약도 거부한다", async () => {
    for (const link of BAD_LINKS) {
      expect((await createByRpc("fankkuk_staff", { link })).code, link).toBe("22023");
    }
    expect(countMade()).toBe(0);
    const id = insertDirect({ starts: "2026-10-01", ends: null });
    const staff = await signedInClient("fankkuk_staff");
    expect((await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_link: "javascript:alert(1)", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null })).error?.code).toBe("22023");
    // 함수를 거치지 않고 넣어도 저장 경계의 제약이 막는다
    for (const link of ["javascript:alert(1)", "//evil.com", "/\\evil.com"]) {
      expect(psqlError(`update public.banners set link = ${q(link)} where id = '${id}'`), link).toMatch(/banners_link_ok/);
    }
  });

  it("INV-Y3 (S3c): 누르면 가는 곳을 비우면(빈 값·null·빈칸만) 링크 없음(null)으로 저장되고 공개 읽기에도 null — 고칠 때 비워도 같다", async () => {
    const staff = await signedInClient("fankkuk_staff");
    for (const link of ["", null, "   "]) {
      const r = await staff.rpc("admin_create_banner", { p_slot: "main", p_alt_text: ALT, p_link: link, p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null, p_image_path: fakePath() });
      expect(r.error?.code ?? null, String(link)).toBeNull();
      const id = r.data as string;
      made.add(id);
      expect(psql(`select link is null from public.banners where id = '${id}'`), String(link)).toBe("t");
    }
    const pub = await anonClient().rpc("list_banners", { p_slot: "main" });
    const mine = (pub.data as { id: string; link: string | null }[]).filter((b) => made.has(b.id));
    expect(mine.length).toBe(3);
    expect(mine.every((b) => b.link === null)).toBe(true);
    // 링크가 있던 배너를 고치며 비우면 링크 없음, 다시 적으면 그 주소
    const id = insertDirect({ starts: "2026-10-01", ends: null, link: "/about" });
    expect((await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_link: "", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null })).error).toBeNull();
    expect(psql(`select link is null from public.banners where id = '${id}'`)).toBe("t");
    expect((await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_link: " /about ", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null })).error).toBeNull();
    expect(linkOf(id)).toBe("/about");
  });

  it("INV-Y3: 화면 쪽 검사(bannerLinkKind)와 DB 검사(banner_link_ok)가 같은 답을 낸다", () => {
    // 앞 빈칸은 저장 함수가 걷어 내고 보므로 위 S3b 목록에는 없다 — 검사 함수 자체는 거부한다
    for (const link of [...GOOD_LINKS, ...BAD_LINKS, " https://a.com", "/about "]) {
      const db = psql(`select public.banner_link_ok(${q(link)})`) === "t";
      expect(bannerLinkKind(link) !== null, link).toBe(db);
    }
    expect(GOOD_LINKS.every((l) => bannerLinkKind(l) !== null)).toBe(true);
  });
});

describe("배너 그림 (INV-Y4·Y5)", () => {
  it("INV-Y4 (S4): 위치 정보가 든 JPG → 저장 파일은 WebP·사진 정보 없음·짐작할 수 없는 이름·큰 배너 크기 1760×587. 그림을 바꾸면 옛 파일이 사라진다", async () => {
    const deps = await opsDeps();
    const r = await saveAndKeep(deps, input(), blob(await photoWithGps()));
    expect(r.status).toBe(200);
    const id = String(r.body.id);
    const path = psql(`select image_path from public.banners where id = '${id}'`);
    expect(path).toMatch(/^b-[0-9a-f]{32}\.webp$/);
    const file = await adminClient().storage.from(BANNER_BUCKET).download(path);
    expect(file.error).toBeNull();
    const bytes = Buffer.from(await file.data!.arrayBuffer());
    const meta = await sharp(bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(bytes.includes(Buffer.from("FankkukOpsCam"))).toBe(false);
    expect([meta.width, meta.height]).toEqual([BANNER_FRAME.main.width, BANNER_FRAME.main.height]);

    // 그림 바꾸기 — 새 이름, 옛 파일 지움
    const r2 = await saveBanner(deps, input({ id }), blob(await photoWithGps("#fc8")));
    expect(r2.status).toBe(200);
    const path2 = psql(`select image_path from public.banners where id = '${id}'`);
    expect(path2).not.toBe(path);
    const names = await storedNames();
    expect(names).toContain(path2);
    expect(names).not.toContain(path);

    // 내리면 그 파일도 지운다
    const off = await removeBanner(deps, { id });
    expect(off.status).toBe(200);
    expect(await storedNames()).not.toContain(path2);
  });

  it("INV-Y4 (S4): 옆 세로 배너 916:1717 그림 → 458×859 로 저장. 어긋남 2% 안쪽 그림도 자리 크기로 맞춰 저장한다", async () => {
    const deps = await opsDeps();
    const r = await saveAndKeep(deps, input({ slot: "side" }), blob(await sidePhoto()));
    expect(r.status).toBe(200);
    const path = psql(`select image_path from public.banners where id = '${String(r.body.id)}'`);
    const meta = await sharp(Buffer.from(await (await adminClient().storage.from(BANNER_BUCKET).download(path)).data!.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([BANNER_FRAME.side.width, BANNER_FRAME.side.height]);
    expect(psql(`select slot from public.banners where id = '${String(r.body.id)}'`)).toBe("side");
    // 3:1 에서 1.9% 넓은 그림 — 받는다
    const wide = Math.round(500 * 3 * (1 + BANNER_RATIO_TOLERANCE - 0.001));
    expect((await saveAndKeep(deps, input(), blob(await photoWithGps("#abc", wide, 500)))).status).toBe(200);
  });

  it("INV-Y4 (S11b, 실패경로): 정사각형 그림을 큰 배너로 · 3:1 그림을 옆 세로 배너로 · 2.1% 어긋난 그림 → 400 「이 자리는 가로:세로 … 그림만」, 저장소·표 그대로", async () => {
    const deps = await opsDeps();
    const before = (await storedNames()).sort();
    const square = await saveBanner(deps, input(), blob(await photoWithGps("#abc", 900, 900)));
    expect(square.status).toBe(400);
    expect(square.body).toEqual({ message: BANNER_RATIO_MESSAGE.main, field: "image" });
    const wrongSide = await saveBanner(deps, input({ slot: "side" }), blob(await photoWithGps()));
    expect(wrongSide.status).toBe(400);
    expect(wrongSide.body.message).toBe(BANNER_RATIO_MESSAGE.side);
    const off = Math.round(500 * 3 * (1 + BANNER_RATIO_TOLERANCE + 0.001));
    expect((await saveBanner(deps, input(), blob(await photoWithGps("#abc", off, 500)))).status).toBe(400);
    expect(countMade()).toBe(0);
    expect((await storedNames()).sort()).toEqual(before);
  });

  it("INV-Y4 (실패경로): 고칠 때 그림 비율은 저장된 자리로 본다 — 옆 세로 배너에 3:1 그림을 올리면 거부, 배너는 그대로", async () => {
    const deps = await opsDeps();
    const id = (await createByRpc("fankkuk_staff", { slot: "side", link: "/side" })).id!;
    const before = psql(`select link || '|' || image_path from public.banners where id = '${id}'`);
    const r = await saveBanner(deps, input({ id, link: "/side2" }), blob(await photoWithGps()));
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(BANNER_RATIO_MESSAGE.side);
    expect(psql(`select link || '|' || image_path from public.banners where id = '${id}'`)).toBe(before);
    expect((await saveBanner(deps, input({ id, link: "/side2" }), blob(await sidePhoto()))).status).toBe(200);
    expect(linkOf(id)).toBe("/side2");
  });

  it("INV-Y4: 사진 방향 값(90도 돌림)이 있으면 바로 세운 뒤의 가로·세로로 비율을 본다", async () => {
    // 저장된 픽셀은 500×1500(세로)이지만 방향 값 6(90도 돌림)이라 보이는 그림은 1500×500(3:1)
    const turned = await sharp({ create: { width: 500, height: 1500, channels: 3, background: "#9c9" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    expect((await sharp(turned).metadata()).orientation).toBe(6);
    const r = await saveAndKeep(await opsDeps(), input(), blob(turned));
    expect(r.status).toBe(200);
  });

  it("INV-Y4 (S4b, 실패경로): 로그인한 팬·손님이 화면 쪽 키로 banner-images 에 바로 올림 → 거부", async () => {
    const webp = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#f00" } }).webp().toBuffer();
    for (const c of [await signedInClient("byeolbit_fan"), anonClient()]) {
      const name = fakePath();
      const up = await c.storage.from(BANNER_BUCKET).upload(name, webp, { contentType: "image/webp" });
      expect(up.error).not.toBeNull();
      expect(await storedNames()).not.toContain(name);
    }
    expect(psql(`select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and (coalesce(qual, '') || coalesce(with_check, '')) like '%banner-images%'`)).toBe("0");
  });

  it("INV-Y4 (S4b, 실패경로): 그림이 아닌 파일(이름만 .png)·5MB 넘는 그림·WebP 를 운영자가 올림 → 거부, 배너는 그대로", async () => {
    const deps = await opsDeps();
    const fake = new File([new TextEncoder().encode("이건 그림이 아니다")], "x.png", { type: "image/png" });
    expect((await saveBanner(deps, input(), fake)).status).toBe(400);
    // 무늬 잡음 PNG(3:1) — 압축해도 5MB 를 넘는 진짜 그림
    const noise = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 60 } } }).png().toBuffer();
    const big = await noise(2700, 900);
    expect(big.byteLength).toBeGreaterThan(5 * 1024 * 1024);
    expect((await saveBanner(deps, input(), blob(big, "image/png"))).status).toBe(400);
    // 5MB 바로 아래 진짜 그림은 된다(상한이 그 자리에 있다)
    const justUnder = await noise(2250, 750);
    expect(justUnder.byteLength).toBeLessThanOrEqual(5 * 1024 * 1024);
    expect(justUnder.byteLength).toBeGreaterThan(4 * 1024 * 1024);
    expect((await saveAndKeep(deps, input({ link: "/under5mb" }), blob(justUnder, "image/png"))).status).toBe(200);
    const webp = await sharp({ create: { width: 300, height: 100, channels: 3, background: "#0f0" } }).webp().toBuffer();
    expect((await saveBanner(deps, input(), blob(webp, "image/webp"))).status).toBe(400);
    // 그림 바꾸기에서 거부돼도 배너는 그대로
    const id = (await createByRpc("fankkuk_staff", { link: "/same" })).id!;
    const before = psql(`select image_path from public.banners where id = '${id}'`);
    expect((await saveBanner(deps, input({ id, link: "/same-changed" }), fake)).status).toBe(400);
    expect(psql(`select link || '|' || image_path from public.banners where id = '${id}'`)).toBe(`/same|${before}`);
    expect(psql(`select string_agg(link, ',' order by link) from public.banners where id in (${ids()})`)).toBe("/same,/under5mb");
  });

  it("INV-Y4 (실패경로): 고칠 때 그림 올리기가 실패하면 링크도 그대로다(반쯤 저장 없음)", async () => {
    const deps = await opsDeps();
    const id = (await createByRpc("fankkuk_staff", { link: "/half" })).id!;
    const before = psql(`select link || '|' || image_path from public.banners where id = '${id}'`);
    const real = deps.storage;
    const failing = {
      from: (bucket: string) => ({ ...real.from(bucket), upload: async () => ({ data: null, error: new Error("올리기 실패(시험)") }) }),
    } as unknown as typeof real;
    await expect(saveBanner({ ...deps, storage: failing }, input({ id, link: "/half-changed" }), blob(await photoWithGps()))).rejects.toThrow();
    expect(psql(`select link || '|' || image_path from public.banners where id = '${id}'`)).toBe(before);
  });

  it("INV-Y4 (실패경로): 없는 배너를 그림과 함께 고침 → 404, 올린 파일은 남지 않는다", async () => {
    const before = (await storedNames()).sort();
    const r = await saveBanner(await opsDeps(), input({ id: "22222222-2222-4222-8222-222222222222" }), blob(await photoWithGps()));
    expect(r.status).toBe(404);
    expect((await storedNames()).sort()).toEqual(before);
  });

  it("INV-Y4: 새 배너는 그림이 있어야 한다 — 그림 없이 만들기 → 400", async () => {
    expect((await saveBanner(await opsDeps(), input(), null)).status).toBe(400);
    expect(countMade()).toBe(0);
  });
});

describe("서버 저장 경로의 검사 (INV-Y3·Y2·Y11)", () => {
  it.each([
    ["INV-Y3 나쁜 링크", { link: "javascript:alert(1)" }, "link"],
    ["INV-Y3 // 다른 곳", { link: "//evil.com" }, "link"],
    ["INV-Y2 (S2d) 거꾸로 된 기간", { startsOn: "2026-10-20", endsOn: "2026-10-19" }, "endsOn"],
    ["INV-Y2 없는 날짜(2월 30일)", { startsOn: "2026-02-30" }, "startsOn"],
    ["INV-Y2 없는 끝 날짜(13월)", { endsOn: "2026-13-01" }, "endsOn"],
  ] as const)("%s → 400·그 칸, 그림을 올리지 않고 DB 도 그대로", async (_label, over, field) => {
    const before = (await storedNames()).sort();
    const r = await saveBanner(await opsDeps(), input(over), blob(await photoWithGps()));
    expect(r.status).toBe(400);
    expect(r.body.field).toBe(field);
    expect((await storedNames()).sort()).toEqual(before);
  });

  it("INV-Y11 (실패경로): 만들 때 자리 없음·자리 「top」, 고칠 때 자리를 보냄 → 400, 그림을 올리지 않는다", async () => {
    const before = (await storedNames()).sort();
    const id = (await createByRpc("fankkuk_staff", { link: "/slot" })).id!;
    for (const body of [{ ...input(), slot: null }, { ...input(), slot: "top" }, { ...input({ id }), slot: "side" }]) {
      expect((await saveBanner(await opsDeps(), body, blob(await photoWithGps()))).status, JSON.stringify(body)).toBe(400);
    }
    expect(psql(`select slot from public.banners where id = '${id}'`)).toBe("main");
    expect((await storedNames()).sort()).toEqual(before);
  });
});

/** INV-Y5: 로컬 DB 의 공개 저장소가 목록과 같은지 — 다르면 그 차이를 돌려준다. */
function publicBucketProblem(): string | null {
  const actual = psql("select coalesce(string_agg(id, ',' order by id), '') from storage.buckets where public").split(",").filter(Boolean);
  return actual.join(",") === PUBLIC_BUCKETS.join(",") ? null : `공개 저장소가 목록과 다르다: ${actual.join(",")}`;
}

describe("공개 저장소는 셋뿐 (INV-Y5)", () => {
  it("INV-Y5 (S5): 로컬 DB 의 저장소 목록에서 공개인 것은 정확히 creator-photos · fan-photos · banner-images", () => {
    expect(publicBucketProblem()).toBeNull();
  });

  it("INV-Y5 (S5b, 실패경로): 시험용 공개 저장소를 하나 더 만들면 같은 검사가 실패한다", async () => {
    const admin = adminClient();
    const extra = "zz-banner-test-extra";
    await admin.storage.deleteBucket(extra); // 지난 실행이 남긴 것이 있으면
    expect((await admin.storage.createBucket(extra, { public: true })).error).toBeNull();
    try {
      expect(publicBucketProblem()).toMatch(/zz-banner-test-extra/);
    } finally {
      expect((await admin.storage.deleteBucket(extra)).error).toBeNull();
    }
    expect(publicBucketProblem()).toBeNull();
  });
});

describe("그림 속 글자 (INV-Y6)", () => {
  it("INV-Y6 (S6): 그림 속 글자 200자 → 저장. 「<b>x</b>」 는 글자 그대로 저장되고 공개 읽기가 그대로 돌려준다. 공개 줄은 id·그림 속 글자·링크·광고 표시·그림 경로 다섯뿐", async () => {
    const long = "가".repeat(BANNER_ALT_MAX);
    const a = (await createByRpc("fankkuk_staff", { altText: long, link: "/long" })).id!;
    expect(psql(`select char_length(alt_text) from public.banners where id = '${a}'`)).toBe(String(BANNER_ALT_MAX));
    const b = (await createByRpc("fankkuk_staff", { altText: "  <b>x</b>  ", link: "/tag" })).id!;
    const pub = await anonClient().rpc("list_banners", { p_slot: "main" });
    const row = (pub.data as Record<string, unknown>[]).find((r) => r.id === b)!;
    expect(Object.keys(row).sort()).toEqual(["alt_text", "id", "image_path", "is_ad", "link"]);
    expect(row.alt_text).toBe("<b>x</b>"); // 앞뒤 공백만 걷고 글자 그대로
    expect(psql("select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'banners' and column_name in ('title', 'description')")).toBe("0");
    // 운영자 목록에도 같은 값
    const ops = (await (await signedInClient("fankkuk_staff")).rpc("admin_banners")).data as { id: string; alt_text: string }[];
    expect(ops.find((r) => r.id === a)?.alt_text).toBe(long);
  });

  it("INV-Y6 (S6b, 실패경로): 공백만·빈 값·201자·줄바꿈 든 글 → 만들기·고치기 함수가 거부(22023)하고 DB 제약도 거부. 배너는 그대로", async () => {
    for (const altText of ["   ", "", "가".repeat(BANNER_ALT_MAX + 1), "한 줄" + String.fromCharCode(10) + "두 줄"]) {
      expect((await createByRpc("fankkuk_staff", { altText })).code, JSON.stringify(altText)).toBe("22023");
    }
    expect(countMade()).toBe(0);
    const id = (await createByRpc("fankkuk_staff", { altText: "처음 글", link: "/keep" })).id!;
    const staff = await signedInClient("fankkuk_staff");
    const edit = await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: "   ", p_link: "/changed", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null });
    expect(edit.error?.code).toBe("22023");
    expect(psql(`select alt_text || '|' || link from public.banners where id = '${id}'`)).toBe("처음 글|/keep");
    // 함수를 거치지 않고 넣어도 저장 경계의 제약이 막는다
    for (const alt of ["", " 앞빈칸", "가".repeat(BANNER_ALT_MAX + 1)]) {
      expect(psqlError(`update public.banners set alt_text = ${q(alt)} where id = '${id}'`), alt).toMatch(/banners_alt_ok/);
    }
    expect(psqlError(`update public.banners set alt_text = null where id = '${id}'`)).not.toBeNull();
  });

  it("INV-Y6 (S6b, 실패경로): 서버 저장 경로 — 공백만·201자 → 400·그 칸, 그림을 올리지 않는다", async () => {
    const before = (await storedNames()).sort();
    for (const altText of ["   ", "가".repeat(BANNER_ALT_MAX + 1)]) {
      const r = await saveBanner(await opsDeps(), input({ altText }), blob(await photoWithGps()));
      expect(r.status).toBe(400);
      expect(r.body).toEqual({ message: BANNER_MESSAGES.alt, field: "altText" });
    }
    expect((await storedNames()).sort()).toEqual(before);
    expect(countMade()).toBe(0);
  });

  it("INV-Y6: 화면 쪽 검사(bannerAltOk)와 DB 검사(banner_alt_ok)가 같은 답을 낸다", () => {
    const cases = ["팬", "<b>x</b>", "가".repeat(BANNER_ALT_MAX), "가".repeat(BANNER_ALT_MAX + 1), "", " 앞", "뒤 ", "한" + String.fromCharCode(9) + "탭", String.fromCharCode(0x3000) + "전각", "줄" + String.fromCharCode(0x2028)];
    for (const alt of cases) {
      const db = psql(`select public.banner_alt_ok(${q(alt)})`) === "t";
      expect(bannerAltOk(alt), JSON.stringify(alt)).toBe(db);
    }
  });

  it("INV-Y6 (실패경로): 제목·설명을 함께 보내면 거부 — 입력 꼴에도 DB 함수에도 그런 칸이 없다", async () => {
    const before = (await storedNames()).sort();
    for (const extra of [{ title: "하루님 생일" }, { description: "설명" }]) {
      expect((await saveBanner(await opsDeps(), { ...input(), ...extra }, blob(await photoWithGps()))).status).toBe(400);
    }
    expect((await storedNames()).sort()).toEqual(before);
    const staff = await signedInClient("fankkuk_staff");
    const r = await staff.rpc("admin_create_banner", { p_slot: "main", p_alt_text: ALT, p_title: "몰래", p_link: "/t", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null, p_image_path: fakePath() });
    expect(r.error).not.toBeNull();
    expect(psql("select count(*) from public.banners where link = '/t'")).toBe("0");
    const args = psql(
      "select string_agg(pg_get_function_arguments(p.oid), ' ; ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('admin_create_banner', 'admin_edit_banner', 'admin_edit_banner_with_image', 'list_banners', 'list_banners_at')",
    );
    expect(args).not.toMatch(/title|description/);
  });
});

describe("보이는 순서 (INV-Y8)", () => {
  it("INV-Y8 (S8): 순서 값 2·1·1(먼저 만든 것이 셋째) → 셋째 → 둘째 → 첫째", () => {
    const first = insertDirect({ starts: "2026-01-01", ends: null, order: 2, createdAt: "2026-10-03T00:00:00+09:00" });
    // 순서 값이 같은 둘은 id 가 거꾸로다(먼저 만든 셋째가 사전순으로 뒤) — 만든 때를 보지 않고 id 로만 줄 세우면 틀린다
    const second = insertDirect({ starts: "2026-01-01", ends: null, order: 1, createdAt: "2026-10-02T00:00:00+09:00", id: "11111111-1111-4111-8111-111111111111" });
    const third = insertDirect({ starts: "2026-01-01", ends: null, order: 1, createdAt: "2026-10-01T00:00:00+09:00", id: "ffffffff-ffff-4fff-bfff-ffffffffffff" });
    expect(listAt("now()", "main")).toBe(`${third}|${second}|${first}`);
  });

  it("INV-Y8: 순서는 자리마다 따로 — 새 배너는 그 자리의 맨 끝, 순서 바꾸기는 그 자리 안에서", async () => {
    const m1 = (await createByRpc("fankkuk_staff", { slot: "main", link: "/m1" })).id!;
    const m2 = (await createByRpc("fankkuk_staff", { slot: "main", link: "/m2" })).id!;
    const s1 = (await createByRpc("fankkuk_staff", { slot: "side", link: "/s1" })).id!;
    const orderOf = (id: string) => Number(psql(`select sort_order from public.banners where id = '${id}'`));
    const maxSide = Number(psql(`select coalesce(max(sort_order), 0) from public.banners where slot = 'side' and id <> '${s1}'`));
    expect(orderOf(s1)).toBe(maxSide + 1); // 큰 배너 순서 값과 이어지지 않는다
    expect(orderOf(m2)).toBe(orderOf(m1) + 1);
    expect((await orderBanners(await signedInClient("byeolbit_fan"), { slot: "main", ids: [m2, m1] })).status).toBe(404);
    expect((await orderBanners(await signedInClient("fankkuk_staff"), { slot: "main", ids: [m1, m1] })).status).toBe(400);
    expect((await orderBanners(await signedInClient("fankkuk_staff"), { slot: "main", ids: [m2, m1] })).status).toBe(200);
    expect(listAt("now()", "main")).toBe(`${m2}|${m1}`);
    expect(orderOf(s1)).toBe(maxSide + 1); // 다른 자리는 그대로
  });

  it("INV-Y8 (실패경로): 다른 자리의 배너를 섞어 순서를 보내면 거부, 순서 그대로", async () => {
    const m1 = (await createByRpc("fankkuk_staff", { slot: "main", link: "/m1" })).id!;
    const s1 = (await createByRpc("fankkuk_staff", { slot: "side", link: "/s1" })).id!;
    const before = psql(`select string_agg(sort_order::text, ',' order by id) from public.banners where id in (${ids()})`);
    expect((await orderBanners(await signedInClient("fankkuk_staff"), { slot: "main", ids: [s1, m1] })).status).toBe(400);
    expect((await (await signedInClient("fankkuk_staff")).rpc("admin_set_banner_order", { p_slot: "side", p_ids: [m1] })).error?.code).toBe("22023");
    expect(psql(`select string_agg(sort_order::text, ',' order by id) from public.banners where id in (${ids()})`)).toBe(before);
  });
});

describe("기록 (INV-Y10)", () => {
  it("INV-Y10 (S10): 운영자 A 가 만들고 B 가 내림 → 기록 두 줄(A 만듦 · B 내림)과 시각", async () => {
    const before = psql("select clock_timestamp()");
    const id = (await createByRpc("fankkuk_staff")).id!;
    expect((await (await signedInClient("fankkuk_admin")).rpc("admin_remove_banner", { p_id: id })).error).toBeNull();
    const after = psql("select clock_timestamp()");
    const rows = psql(
      `select acted_by || '=' || action || '=' || (at between '${before}'::timestamptz and '${after}'::timestamptz) from public.banner_changes where banner_id = '${id}' order by id`,
    );
    expect(rows.split("\n")).toEqual([`${STAFF_ID}=create=true`, `${OWNER_ID}=remove=true`]);
  });

  it("INV-Y10: 고침·순서·그림 바꾸기도 한 줄씩 남는다(만듦·내림에는 자리)", async () => {
    const staff = await signedInClient("fankkuk_staff");
    const a = (await createByRpc("fankkuk_staff", { link: "/a" })).id!;
    const b = (await createByRpc("fankkuk_staff", { link: "/b" })).id!;
    await staff.rpc("admin_edit_banner", { p_id: a, p_alt_text: ALT, p_link: "/a2", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null });
    await staff.rpc("admin_set_banner_order", { p_slot: "main", p_ids: [b, a] });
    await staff.rpc("admin_set_banner_image", { p_id: a, p_image_path: fakePath() });
    await staff.rpc("admin_remove_banner", { p_id: a });
    expect(psql(`select string_agg(action || ':' || note, ',' order by id) from public.banner_changes where banner_id = '${a}'`)).toBe("create:main,edit:,order:2,edit:image,remove:main");
  });

  it("INV-Y10 (S10b, 실패경로): 운영자가 기록 표를 직접 고치거나 지움 → 거부. DB 소유자도", async () => {
    const id = (await createByRpc("fankkuk_staff")).id!;
    const staff = await signedInClient("fankkuk_admin");
    const upd = await staff.from("banner_changes").update({ action: "edit" }).eq("banner_id", id).select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    const del = await staff.from("banner_changes").delete().eq("banner_id", id).select();
    expect(del.error !== null || (del.data ?? []).length === 0).toBe(true);
    expect(psqlError(`update public.banner_changes set action = 'edit' where banner_id = '${id}'`)).toMatch(/고치거나 지울 수 없다/);
    expect(psqlError(`delete from public.banner_changes where banner_id = '${id}'`)).toMatch(/고치거나 지울 수 없다/);
    expect(psql(`select count(*) from public.banner_changes where banner_id = '${id}'`)).toBe("1");
  });
});

describe("자리 (INV-Y11)", () => {
  it("INV-Y11 (S11): 큰 배너 하나·옆 세로 배너 하나 — 자리 main 공개 읽기는 큰 배너만, side 는 옆만. 로그인 전·팬·크리에이터 모두 같은 줄", async () => {
    const m = (await createByRpc("fankkuk_staff", { slot: "main", link: "/m" })).id!;
    const s = (await createByRpc("fankkuk_staff", { slot: "side", link: "/s" })).id!;
    const readers = [anonClient(), await signedInClient("byeolbit_fan"), await signedInClient("haru_creator")];
    const seen: string[] = [];
    for (const c of readers) {
      const main = ((await c.rpc("list_banners", { p_slot: "main" })).data as { id: string }[]).map((r) => r.id).filter((id) => made.has(id));
      const side = ((await c.rpc("list_banners", { p_slot: "side" })).data as { id: string }[]).map((r) => r.id).filter((id) => made.has(id));
      expect(main).toEqual([m]);
      expect(side).toEqual([s]);
      seen.push(JSON.stringify((await c.rpc("list_banners", { p_slot: "main" })).data));
    }
    expect(new Set(seen).size).toBe(1);
  });

  it("INV-Y11 (S11b, 실패경로): 자리 값 「top」·빈 자리로 저장 → 함수가 거부하고 DB 제약도 거부. 모르는 자리로 공개 읽기 → 빈 목록", async () => {
    for (const slot of ["top", "", "MAIN"]) {
      expect((await createByRpc("fankkuk_staff", { slot: slot as BannerSlot })).code, slot).toBe("22023");
    }
    expect(countMade()).toBe(0);
    const id = insertDirect({ starts: "2026-01-01", ends: null });
    expect(psqlError(`update public.banners set slot = 'top' where id = '${id}'`)).toMatch(/banners_slot_ok/);
    expect(psqlError(`update public.banners set slot = null where id = '${id}'`)).not.toBeNull();
    expect((await anonClient().rpc("list_banners", { p_slot: "top" })).data).toEqual([]);
  });

  it("INV-Y11 (실패경로): 자리는 바꾸지 않는다 — 고치는 함수에 자리 인자가 없고, 고쳐도 자리는 그대로", async () => {
    const staff = await signedInClient("fankkuk_staff");
    const id = (await createByRpc("fankkuk_staff", { slot: "side", link: "/side" })).id!;
    const r = await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_slot: "main", p_link: "/side", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null });
    expect(r.error).not.toBeNull(); // 자리 인자를 받는 고치기 함수가 없다
    expect((await staff.rpc("admin_edit_banner", { p_id: id, p_alt_text: ALT, p_link: "/side2", p_is_ad: false, p_starts_on: "2026-10-01", p_ends_on: null })).error).toBeNull();
    expect(psql(`select slot || '|' || link from public.banners where id = '${id}'`)).toBe("side|/side2");
    expect(psql("select pg_get_function_arguments('public.admin_edit_banner(uuid, text, text, boolean, date, date)'::regprocedure)")).not.toMatch(/slot/);
  });
});
