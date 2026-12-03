import { afterEach, describe, expect, it } from "vitest";
import { memberKeysFromRows, memberOwnsPaymentUnit, memberParamOf } from "@/entities/member/model/admin-member";
import { createTestAccount, removeTestAccounts } from "./account-fixtures";
import { anonClient, deleteTestOrders, payTestOrder, psql, registerTestOrder, SEED, signedInClient } from "./helpers";

// 운영자 회원 목록·회원 상세 (member-admin INV-MA1~MA6, 시나리오 S1~S6).
// 시드: fankkuk_admin = 대표 운영자, fankkuk_staff = 직원 운영자, byeolbit_fan = 별빛, daltokki_fan = 달토끼, haru_creator = 하루.

const TEST_PREFIX = "시험-회원-";
const made: { pseudonyms: string[] } = { pseudonyms: [] };

afterEach(() => {
  deleteTestOrders();
  psql(
    [
      "begin; set local session_replication_role = replica;",
      `delete from public.inquiries where title like '${TEST_PREFIX}%';`,
      made.pseudonyms.length ? `delete from public.account_withdrawals where pseudonym_id in (${made.pseudonyms.map((i) => `'${i}'`).join(",")});` : "",
      made.pseudonyms.length ? `delete from public.profiles where id in (${made.pseudonyms.map((i) => `'${i}'`).join(",")});` : "",
      "commit;",
    ].join(" "),
  );
  made.pseudonyms = [];
  removeTestAccounts();
});

type ListRow = Record<string, unknown> & { id: string | null; login_id: string | null; last_sign_in_at: string | null; status: string };

const LIST_COLUMNS = [
  "id",
  "role",
  "login_id",
  "nickname",
  "joined_at",
  "last_sign_in_at",
  "status",
  "withdrawn_at",
  "verified",
  "verification_waiting",
  "signature_linked",
  "link_handle",
].sort();
const DETAIL_COLUMNS = [
  "id",
  "role",
  "login_id",
  "nickname",
  "joined_at",
  "last_sign_in_at",
  "creator_id",
  "verified",
  "verification_waiting",
  "signature_linked",
  "link_handle",
  "order_count",
  "inquiry_count",
].sort();

const operatorIds = () => psql("select string_agg(id::text, ',') from public.profiles where role = 'operator'").split(",");

async function list(who: string, args: Record<string, unknown> = {}): Promise<ListRow[]> {
  const r = await (await signedInClient(who)).rpc("admin_members", args);
  expect(r.error).toBeNull();
  return r.data as ListRow[];
}

// 이메일 · 휴대폰 번호(하이픈 있든 없든) 꼴
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]/;
const PHONE = /01[016789]-?\d{3,4}-?\d{4}/;
// ID·시각 칸은 숫자가 길어 번호 꼴과 우연히 겹칠 수 있다 — 글자 칸만 훑는다(ID·시각 칸의 꼴은 칸 목록 대조가 본다)
const NOT_TEXT = new Set(["id", "creator_id", "joined_at", "last_sign_in_at", "withdrawn_at"]);
const textOf = (rows: readonly object[]) => JSON.stringify(rows.map((r) => Object.entries(r).filter(([k]) => !NOT_TEXT.has(k))));

describe("회원 목록 칸과 읽는 사람 (member-admin INV-MA1)", () => {
  it("INV-MA1 (S1): 대표가 목록·상세를 읽으면 정해진 칸만 오고, 어느 칸에도 이메일·휴대폰 번호 꼴의 값이 없다", async () => {
    // 시험 회원 — 연락처 구역에 이메일·번호가 있는 팬
    const fan = await createTestAccount({ tag: "mafan", email: "member.admin@example.com", phone: "01090007777" });
    const rows = [...(await list("fankkuk_admin")), ...(await list("fankkuk_admin", { p_status: "withdrawn" }))];
    expect(rows.some((r) => r.login_id === fan.loginId)).toBe(true);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(LIST_COLUMNS);
    const text = textOf(rows);
    expect(text).not.toMatch(EMAIL);
    expect(text).not.toMatch(PHONE);
    const detail = await (await signedInClient("fankkuk_admin")).rpc("admin_member_detail", { p_id: fan.userId });
    expect(detail.error).toBeNull();
    expect(Object.keys((detail.data as object[])[0]!).sort()).toEqual(DETAIL_COLUMNS);
    expect(textOf(detail.data as object[])).not.toMatch(EMAIL);
    expect(textOf(detail.data as object[])).not.toMatch(PHONE);
  });

  it("INV-MA1 (S1b, 실패경로): 팬·크리에이터 로그인, 로그인 안 함 → 목록·상세·거르기 열쇠 모두 빈 결과", async () => {
    for (const who of ["byeolbit_fan", "haru_creator"]) {
      const c = await signedInClient(who);
      expect((await c.rpc("admin_members")).data).toEqual([]);
      expect((await c.rpc("admin_members", { p_status: "withdrawn" })).data).toEqual([]);
      expect((await c.rpc("admin_member_detail", { p_id: SEED.fanId })).data).toEqual([]);
      expect((await c.rpc("admin_member_keys", { p_member: SEED.fanId })).data).toEqual([]);
    }
    const anon = anonClient();
    for (const r of [
      await anon.rpc("admin_members"),
      await anon.rpc("admin_member_detail", { p_id: SEED.fanId }),
      await anon.rpc("admin_member_keys", { p_member: SEED.fanId }),
    ]) {
      expect(r.data ?? []).toEqual([]);
    }
  });

  it("INV-MA1: 거르기·찾기 — 구분·채널 확인 대기·찾기(아이디·닉네임)·가입일, 모르는 값은 빈 결과", async () => {
    const fans = await list("fankkuk_staff", { p_role: "fan" });
    expect(fans.length).toBeGreaterThan(0);
    expect(fans.every((r) => r.role === "fan")).toBe(true);
    const waiting = await list("fankkuk_staff", { p_waiting_only: true });
    expect(waiting.every((r) => r.role === "creator" && r.verification_waiting === true)).toBe(true);
    expect((await list("fankkuk_staff", { p_query: "byeolbit" })).map((r) => r.login_id)).toEqual(["byeolbit_fan"]);
    expect((await list("fankkuk_staff", { p_query: "별빛" })).map((r) => r.login_id)).toEqual(["byeolbit_fan"]);
    // 찾기 글의 % 는 글자 그대로 — 모든 회원이 걸리지 않는다
    expect(await list("fankkuk_staff", { p_query: "%" })).toEqual([]);
    expect(await list("fankkuk_staff", { p_role: "operator" })).toEqual([]);
    expect(await list("fankkuk_staff", { p_status: "suspended" })).toEqual([]);
    const joined = psql("select to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') from public.profiles where login_id = 'byeolbit_fan'");
    const sameDay = await list("fankkuk_staff", { p_joined_from: joined, p_joined_to: joined });
    expect(sameDay.map((r) => r.login_id)).toContain("byeolbit_fan");
    expect(await list("fankkuk_staff", { p_query: "byeolbit", p_joined_from: "2099-01-01" })).toEqual([]);
  });
});

describe("최근 로그인은 대표에게만 (member-admin INV-MA2)", () => {
  it("INV-MA2 (S2): 직원이 읽으면 목록·상세의 최근 로그인 칸이 모두 비어 있고, 대표에게는 방금 로그인한 팬의 시각이 채워져 있다", async () => {
    const before = Date.now() - 5_000;
    await signedInClient("byeolbit_fan"); // 비밀번호 로그인 — auth.users.last_sign_in_at 을 새로 적는다
    const staffRows = await list("fankkuk_staff");
    expect(staffRows.length).toBeGreaterThan(0);
    expect(staffRows.every((r) => r.last_sign_in_at === null)).toBe(true);
    const staffDetail = await (await signedInClient("fankkuk_staff")).rpc("admin_member_detail", { p_id: SEED.fanId });
    expect((staffDetail.data as ListRow[])[0]?.last_sign_in_at).toBeNull();

    const ownerRow = (await list("fankkuk_admin")).find((r) => r.login_id === "byeolbit_fan");
    expect(ownerRow?.last_sign_in_at).not.toBeNull();
    expect(Date.parse(String(ownerRow?.last_sign_in_at))).toBeGreaterThanOrEqual(before);
    const ownerDetail = await (await signedInClient("fankkuk_admin")).rpc("admin_member_detail", { p_id: SEED.fanId });
    expect((ownerDetail.data as ListRow[])[0]?.last_sign_in_at).not.toBeNull();
  });
});

describe("운영자 계정은 나오지 않는다 (member-admin INV-MA3)", () => {
  it("INV-MA3 (S3): 운영자 계정 둘은 목록 전체·찾기·탈퇴 거르기에 나오지 않고, 그 ID 로 상세·거르기 열쇠를 부르면 빈 결과", async () => {
    const ops = operatorIds();
    expect(ops.length).toBeGreaterThanOrEqual(2);
    for (const who of ["fankkuk_admin", "fankkuk_staff"]) {
      const all = [...(await list(who)), ...(await list(who, { p_query: "fankkuk" })), ...(await list(who, { p_query: "admin" }))];
      expect(all.some((r) => r.id !== null && ops.includes(r.id))).toBe(false);
      expect(all.some((r) => r.login_id === "fankkuk_admin" || r.login_id === "fankkuk_staff")).toBe(false);
      const c = await signedInClient(who);
      for (const id of ops) {
        expect((await c.rpc("admin_member_detail", { p_id: id })).data).toEqual([]);
        expect((await c.rpc("admin_member_keys", { p_member: id })).data).toEqual([]);
      }
    }
  });
});

describe("탈퇴한 회원 (member-admin INV-MA4)", () => {
  it("INV-MA4 (S4): 탈퇴 처리된 팬은 「정상」에 없고, 「탈퇴」로 거르면 「탈퇴한 회원」·팬·탈퇴일만 오며 아이디는 비어 있다. 상세는 빈 결과", async () => {
    const fan = await createTestAccount({ tag: "mawd", email: null, phone: null });
    const owner = await signedInClient("fankkuk_admin");
    const w = await owner.rpc("withdraw_account", { p_login_id: fan.loginId });
    expect(w.error).toBeNull();
    const pseudonym = (w.data as { pseudonym: string }).pseudonym;
    made.pseudonyms.push(pseudonym);

    const active = await list("fankkuk_admin");
    expect(active.some((r) => r.id === pseudonym || r.login_id?.startsWith("withdrawn_") || r.nickname === "탈퇴한 회원")).toBe(false);
    const rows = await list("fankkuk_admin", { p_status: "withdrawn" });
    // 최근 탈퇴 순 — 방금 처리한 줄이 맨 위다
    const mine = rows.slice(0, 1);
    expect(Date.now() - Date.parse(String(mine[0]?.withdrawn_at))).toBeLessThan(60_000);
    expect(psql(`select count(*) from public.profiles where id = '${pseudonym}' and withdrawn_at = '${String(mine[0]?.withdrawn_at)}'`)).toBe("1");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toEqual({
      id: null,
      role: "fan",
      login_id: null,
      nickname: "탈퇴한 회원",
      joined_at: null,
      last_sign_in_at: null,
      status: "withdrawn",
      withdrawn_at: mine[0]!.withdrawn_at,
      verified: null,
      verification_waiting: null,
      signature_linked: null,
      link_handle: null,
    });
    // 어느 탈퇴 줄에도 가명 아이디·ID 가 없다
    // (칸 이름 withdrawn_at 은 빼고 값만 본다 — 가명 아이디는 withdrawn_ 뒤에 16자리 16진수)
    expect(JSON.stringify(rows.map((r) => Object.values(r)))).not.toMatch(/withdrawn_[0-9a-f]{16}/);
    expect(JSON.stringify(rows)).not.toContain(pseudonym);
    expect((await owner.rpc("admin_member_detail", { p_id: pseudonym })).data).toEqual([]);
    expect((await owner.rpc("admin_member_keys", { p_member: pseudonym })).data).toEqual([]);
  });
});

describe("회원 상세 (member-admin INV-MA5)", () => {
  it("INV-MA5 (S5): 직원도 크리에이터 상세를 읽는다 — 채널 확인·승인 서명 연결·팬꾹 링크·받은 선물·문의 건수가 온다", async () => {
    const staff = await signedInClient("fankkuk_staff");
    const r = await staff.rpc("admin_member_detail", { p_id: SEED.creatorProfileId });
    expect(r.error).toBeNull();
    const row = (r.data as Record<string, unknown>[])[0]!;
    expect(row).toMatchObject({ login_id: "haru_creator", role: "creator", creator_id: SEED.haruCreatorId, last_sign_in_at: null });
    expect(typeof row.verified).toBe("boolean");
    expect(typeof row.signature_linked).toBe("boolean");
    const received = Number(psql(`select count(*) from public.orders where creator_id = '${SEED.haruCreatorId}' and registered_at is not null`));
    expect(row.order_count).toBe(received);
  });
});

describe("회원으로 거르는 주소 (member-admin INV-MA6)", () => {
  it("INV-MA6 (S6): 별빛의 결제 둘·다른 팬 결제 하나 → 별빛으로 거르면 별빛 것 둘만, 다른 팬 것은 없다. ?member=abc 는 0건", async () => {
    const a = await registerTestOrder(1, { senderId: SEED.fanId });
    await payTestOrder(a);
    const b = await registerTestOrder(1, { senderId: SEED.fanId });
    await payTestOrder(b);
    const other = await registerTestOrder(1, { senderId: SEED.otherFanId });
    await payTestOrder(other);
    const paymentOf = (orderId: string) => psql(`select id from public.payments where order_id = '${orderId}' and kind = 'initial'`);

    const owner = await signedInClient("fankkuk_admin");
    const payments = (await owner.rpc("admin_payment_rows")).data as { unit_kind: "gift" | "gift_box" | "revgift" | "revgift_box"; unit_id: string }[];
    const param = memberParamOf(SEED.fanId);
    expect(param.kind).toBe("member");
    const keys = memberKeysFromRows((await owner.rpc("admin_member_keys", { p_member: SEED.fanId })).data);
    expect(keys).not.toBeNull();
    const shownRows = payments.filter((r) => memberOwnsPaymentUnit(keys!, r.unit_kind, r.unit_id));
    const shown = shownRows.map((r) => r.unit_id);
    expect(shown).toEqual(expect.arrayContaining([paymentOf(a.orderId), paymentOf(b.orderId)]));
    expect(shown).not.toContain(paymentOf(other.orderId));
    // 보인 줄은 모두 별빛이 낸 결제다
    // (선물 결제 줄은 결제 ID, 상자 환불 줄은 상자 ID 다)
    const payers = new Set(
      shownRows.map((r) =>
        r.unit_kind === "gift_box"
          ? psql(`select o.fan_id from public.boxes b join public.orders o on o.id = b.order_id where b.id = '${r.unit_id}'`)
          : psql(`select o.fan_id from public.payments p join public.orders o on o.id = p.order_id where p.id = '${r.unit_id}'`),
      ),
    );
    expect([...payers]).toEqual([SEED.fanId]);

    // 받은 쪽 크리에이터(하루)로 거르면 세 결제 모두 나온다
    const haruKeys = memberKeysFromRows((await owner.rpc("admin_member_keys", { p_member: SEED.creatorProfileId })).data)!;
    for (const o of [a, b, other]) expect(memberOwnsPaymentUnit(haruKeys, "gift", paymentOf(o.orderId))).toBe(true);
    // 다른 크리에이터(모모)가 받은 결제는 하루로 거르면 없고, 모모로 거르면 있다
    const toMomo = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: "00000000-0000-4000-b000-000000000002" });
    await payTestOrder(toMomo);
    const haruAgain = memberKeysFromRows((await owner.rpc("admin_member_keys", { p_member: SEED.creatorProfileId })).data)!;
    expect(memberOwnsPaymentUnit(haruAgain, "gift", paymentOf(toMomo.orderId))).toBe(false);
    const momoKeys = memberKeysFromRows((await owner.rpc("admin_member_keys", { p_member: "00000000-0000-4000-a000-000000000012" })).data)!;
    expect(memberOwnsPaymentUnit(momoKeys, "gift", paymentOf(toMomo.orderId))).toBe(true);

    // ID 꼴이 아닌 값은 거르기 없음이 아니라 빈 결과
    expect(memberParamOf("abc").kind).toBe("invalid");
    expect((await owner.rpc("admin_member_keys", { p_member: crypto.randomUUID() })).data).toEqual([]);
  });

  it("INV-MA6: 1:1 문의는 그 회원이 쓴 것만 — 다른 팬의 문의는 열쇠에 없다", async () => {
    const mine = psql(`insert into public.inquiries (author_id, title, body, kind) values ('${SEED.fanId}', '${TEST_PREFIX}별빛', '본문', 'etc') returning id`).split("\n")[0]!;
    const theirs = psql(`insert into public.inquiries (author_id, title, body, kind) values ('${SEED.otherFanId}', '${TEST_PREFIX}달토끼', '본문', 'etc') returning id`).split("\n")[0]!;
    const staff = await signedInClient("fankkuk_staff");
    const keys = memberKeysFromRows((await staff.rpc("admin_member_keys", { p_member: SEED.fanId })).data)!;
    expect(keys.inquiry.has(mine)).toBe(true);
    expect(keys.inquiry.has(theirs)).toBe(false);
  });
});
