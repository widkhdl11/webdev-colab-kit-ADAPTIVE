import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { passwordAttemptsOf } from "@/entities/session/api/password-attempts";
import { accountSuspendedOf, suspendedLoginReasonOf } from "@/entities/session/api/suspension-notice";
import { SIGN_IN_FAILED_MESSAGE, signIn } from "@/features/auth/model/sign-in";
import { SITE_INFO } from "@/shared/config/site-info";
import { createTestAccount, device, FIXTURE_PASSWORD, removeTestAccounts, type TestAccount } from "./account-fixtures";
import { adminClient, anonClient, deleteTestFollows, deleteTestOrders, followForTest, payTestOrder, psql, psqlError, registerTestOrder, SEED, signedInClient } from "./helpers";
import { createTestCreator, removeTestCreator, TEST_CREATOR } from "./test-creator";
import { differenceToss, labeled, measure, paidOrder } from "./difference-helpers";
import { deleteTestRevgifts, revgiftArgs } from "./revgift-helpers";

// 운영자 이용 정지·해제 (member-suspension INV-MS1~MS11, 시나리오 S1~S11) — 로컬 DB·로컬 인증 서버에 실제로 붙는다.
// 시드: fankkuk_admin = 대표, fankkuk_staff = 직원. 정지 대상은 시험 계정(팬)과 시험 크리에이터(TEST_CREATOR).
// 차액 결제 시험만 시드 팬 별빛을 정지한다(차액 주문 도구가 별빛 → 하루 주문만 만든다) — 시험마다 정리가 정지를 푼다.

const made: { fans: TestAccount[]; pseudonyms: string[] } = { fans: [], pseudonyms: [] };
let owner: SupabaseClient;
let staff: SupabaseClient;
let ownerId: string;

const ids = () => [...made.fans.map((f) => f.userId), TEST_CREATOR.profileId, SEED.fanId, ...made.pseudonyms].map((i) => `'${i}'`).join(",");

function cleanSuspensions(): void {
  psql(
    [
      "begin; set local session_replication_role = replica;",
      `delete from public.member_suspension_actions where member_id in (${ids()});`,
      `delete from public.member_suspensions where profile_id in (${ids()});`,
      `update auth.users set banned_until = null where id in (${ids()});`,
      `delete from public.revgift_box_payments where box_id in (select id from public.revgift_boxes where creator_id = '${TEST_CREATOR.creatorId}');`,
      `delete from public.revgift_box_invoices where box_id in (select id from public.revgift_boxes where creator_id = '${TEST_CREATOR.creatorId}');`,
      `delete from public.revgift_boxes where creator_id = '${TEST_CREATOR.creatorId}';`,
      `delete from public.creator_handles where creator_id = '${TEST_CREATOR.creatorId}';`,
      `delete from public.creator_hard_items where creator_id = '${TEST_CREATOR.creatorId}';`,
      `delete from public.creator_verification_applications where account_id = '${TEST_CREATOR.profileId}';`,
      `update public.creators set identity_verified = true, reply_wall_visible = false where id = '${TEST_CREATOR.creatorId}';`,
      made.pseudonyms.length ? `delete from public.account_withdrawals where pseudonym_id in (${made.pseudonyms.map((i) => `'${i}'`).join(",")});` : "",
      made.pseudonyms.length ? `delete from public.profiles where id in (${made.pseudonyms.map((i) => `'${i}'`).join(",")});` : "",
      "commit;",
    ].join(" "),
  );
}

beforeAll(async () => {
  createTestCreator();
  [owner, staff] = await Promise.all([signedInClient("fankkuk_admin"), signedInClient("fankkuk_staff")]);
  ownerId = psql("select id from public.profiles where login_id = 'fankkuk_admin'");
});
afterEach(() => {
  cleanSuspensions();
  deleteTestRevgifts();
  deleteTestOrders();
  deleteTestFollows();
  made.pseudonyms = [];
  removeTestAccounts();
  made.fans = [];
});
afterAll(() => {
  cleanSuspensions();
  removeTestCreator();
});

async function testFan(tag = "msfan"): Promise<TestAccount> {
  const fan = await createTestAccount({ tag });
  made.fans.push(fan);
  return fan;
}
const suspend = (who: SupabaseClient, member: string, reason = "결제 취소를 반복함", ground = "payment_abuse") =>
  who.rpc("admin_suspend_member", { p_member: member, p_ground: ground, p_reason: reason });
const unsuspend = (who: SupabaseClient, member: string, reason = "소명 확인") => who.rpc("admin_unsuspend_member", { p_member: member, p_reason: reason });
const stateOf = (member: string) => psql(`select coalesce((select ground || '|' || reason from public.member_suspensions where profile_id = '${member}'), 'none')`);
const logOf = (member: string) =>
  psql(`select coalesce(string_agg(action || '|' || coalesce(ground, '-') || '|' || reason || '|' || (actor_id = '${ownerId}')::text, ',' order by at, id), '') from public.member_suspension_actions where member_id = '${member}'`);
const bannedUntil = (member: string) => psql(`select coalesce(banned_until::text, 'null') from auth.users where id = '${member}'`);

describe("정지·해제는 대표만, 사유와 기록 (member-suspension INV-MS1)", () => {
  it("INV-MS1 (S1): 대표가 사유를 적고 정지하면 이용 정지·기록 한 줄, 해제하면 정상·기록 두 줄", async () => {
    const fan = await testFan();
    expect((await suspend(owner, fan.userId)).error).toBeNull();
    expect(stateOf(fan.userId)).toBe("payment_abuse|결제 취소를 반복함");
    expect(logOf(fan.userId)).toBe("suspend|payment_abuse|결제 취소를 반복함|true");
    expect(bannedUntil(fan.userId)).not.toBe("null");

    expect((await unsuspend(owner, fan.userId)).error).toBeNull();
    expect(stateOf(fan.userId)).toBe("none");
    expect(logOf(fan.userId)).toBe("suspend|payment_abuse|결제 취소를 반복함|true,unsuspend|-|소명 확인|true");
    expect(bannedUntil(fan.userId)).toBe("null");
  });

  it("INV-MS1 (S1b, 실패경로): 직원의 정지·해제, 사유 빈칸, 운영자 계정 대상은 거부되고 상태·기록이 그대로다", async () => {
    const fan = await testFan();
    expect((await suspend(staff, fan.userId)).error?.code).toBe("42501");
    expect((await suspend(owner, fan.userId, "   ")).error?.code).toBe("P0026");
    const staffId = psql("select id from public.profiles where login_id = 'fankkuk_staff'");
    expect((await suspend(owner, staffId)).error?.code).toBe("P0002");
    expect(stateOf(fan.userId)).toBe("none");
    expect(logOf(fan.userId)).toBe("");
    expect(stateOf(staffId)).toBe("none");

    expect((await suspend(owner, fan.userId)).error).toBeNull();
    expect((await unsuspend(staff, fan.userId)).error?.code).toBe("42501");
    expect((await unsuspend(owner, fan.userId, "")).error?.code).toBe("P0026");
    expect(stateOf(fan.userId)).toBe("payment_abuse|결제 취소를 반복함");
    expect(logOf(fan.userId).split(",")).toHaveLength(1);
  });

  it("INV-MS1: 화면 키로는 정지 표를 직접 읽지도 쓰지도 못한다 — 함수로만", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId);
    for (const client of [anonClient(), staff, owner]) {
      expect((await client.from("member_suspensions").select("reason")).data ?? []).toEqual([]);
      expect((await client.from("member_suspension_actions").select("reason")).data ?? []).toEqual([]);
    }
    expect((await anonClient().rpc("admin_unsuspend_member", { p_member: fan.userId, p_reason: "x" })).error).not.toBeNull();
  });

  it("INV-MS1·MA5: 운영자는 목록 「이용 정지」 거르기·상세 상태·조치 기록을 읽는다. 운영자가 아니면 빈 결과", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId);
    for (const client of [owner, staff]) {
      const rows = (await client.rpc("admin_members", { p_status: "suspended" })).data as { id: string; status: string }[];
      expect(rows.find((r) => r.id === fan.userId)?.status).toBe("suspended");
      expect(rows.every((r) => r.status === "suspended")).toBe(true);
      const all = (await client.rpc("admin_members", {})).data as { id: string; status: string }[];
      expect(all.find((r) => r.id === fan.userId)?.status).toBe("suspended");
      expect((await client.rpc("admin_member_suspension", { p_member: fan.userId })).data).toEqual([
        expect.objectContaining({ ground: "payment_abuse", reason: "결제 취소를 반복함" }),
      ]);
      expect(((await client.rpc("admin_member_actions", { p_member: fan.userId })).data as unknown[]).length).toBe(1);
    }
    const other = await signedInClient("byeolbit_fan");
    expect((await other.rpc("admin_member_suspension", { p_member: fan.userId })).data).toEqual([]);
    expect((await other.rpc("admin_member_actions", { p_member: fan.userId })).data).toEqual([]);
  });
});

describe("사유 검사 (member-suspension INV-MS7·MS10)", () => {
  it("INV-MS7: 약관 제16조 세 사유 밖의 갈래는 거부한다", async () => {
    const fan = await testFan();
    expect((await suspend(owner, fan.userId, "사유", "rude")).error?.code).toBe("22023");
    expect(stateOf(fan.userId)).toBe("none");
  });

  it("INV-MS10 (S10): 빈칸·201자·숫자 10자리 이상(이어 쓰든 빈칸으로 끊든)은 거부, 상태·기록 그대로. 200자는 받는다", async () => {
    const fan = await testFan();
    const limit = 200;
    for (const [reason, code] of [
      ["", "P0026"],
      ["가".repeat(limit + 1), "P0026"],
      ["01012345678", "P0027"],
      // 환불 메모와 같은 검사 — 빈칸·하이픈이 셋까지 끼어도 이어진 숫자로 센다(시나리오 S10 문장과 다르다, 보고에 적음)
      ["010 1234 5678", "P0027"],
    ] as const) {
      expect((await suspend(owner, fan.userId, reason)).error?.code, reason).toBe(code);
    }
    expect(stateOf(fan.userId)).toBe("none");
    expect(logOf(fan.userId)).toBe("");
    expect((await suspend(owner, fan.userId, "가".repeat(limit))).error).toBeNull();
    expect((await unsuspend(owner, fan.userId, "01012345678")).error?.code).toBe("P0027");
  });
});

describe("로그인 막기 (member-suspension INV-MS2·MS3·MS8)", () => {
  const signInDeps = () => {
    const admin = adminClient();
    return { attempts: passwordAttemptsOf(admin), auth: anonClient().auth, env: { NODE_ENV: "development" }, suspendedReason: suspendedLoginReasonOf(admin) };
  };

  it("INV-MS3 (S3): 로그인해 있던 회원을 정지하면 세션 갱신이 실패하고 그 세션으로 사람 확인도 되지 않는다", async () => {
    const fan = await testFan();
    const client = await device(fan.loginEmail);
    const before = (await client.auth.getSession()).data.session;
    expect(before).not.toBeNull();
    expect((await suspend(owner, fan.userId)).error).toBeNull();
    expect(psql(`select count(*) from auth.sessions where user_id = '${fan.userId}'`)).toBe("0");
    const refreshed = await client.auth.refreshSession({ refresh_token: before?.refresh_token ?? "" });
    expect(refreshed.error).not.toBeNull();
    expect(refreshed.data.session).toBeNull();
    expect((await client.auth.getUser(before?.access_token)).error).not.toBeNull();
  });

  it("INV-MS2·MS8 (S2·S8): 정지된 회원은 비밀번호가 맞으면 정지 안내와 사유, 틀리면 평소 실패와 같다 — 어느 쪽도 세션이 생기지 않는다", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId, "물품 반복 위반");
    const right = await signIn(signInDeps(), { loginId: fan.loginId, password: FIXTURE_PASSWORD });
    expect(right).toMatchObject({ ok: false, status: 403 });
    expect(!right.ok && right.message).toContain("물품 반복 위반");
    expect(!right.ok && right.message).toContain(SITE_INFO.supportEmail);
    const wrong = await signIn(signInDeps(), { loginId: fan.loginId, password: "it-wrong-0000" });
    expect(wrong).toEqual({ ok: false, status: 401, message: SIGN_IN_FAILED_MESSAGE });
    expect(psql(`select count(*) from auth.sessions where user_id = '${fan.userId}'`)).toBe("0");
    // 인증 서버 자체도 막는다 — 비밀번호 로그인(일반·운영자 로그인 화면이 같이 쓴다)
    const direct = await anonClient().auth.signInWithPassword({ email: fan.loginEmail, password: FIXTURE_PASSWORD });
    expect(direct.error?.code).toBe("user_banned");
    expect(direct.data.session).toBeNull();
  });

  it("INV-MS8: 사유 읽기 함수는 서버 키 전용이고 비밀번호가 맞을 때만 한 줄을 준다", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId, "물품 반복 위반");
    const admin = adminClient();
    expect((await admin.rpc("suspended_login_notice", { p_email: fan.loginEmail, p_password: FIXTURE_PASSWORD })).data).toEqual([
      { ground: "payment_abuse", reason: "물품 반복 위반" },
    ]);
    expect((await admin.rpc("suspended_login_notice", { p_email: fan.loginEmail, p_password: "it-wrong-0000" })).data).toEqual([]);
    expect((await anonClient().rpc("suspended_login_notice", { p_email: fan.loginEmail, p_password: FIXTURE_PASSWORD })).error).not.toBeNull();
    expect((await staff.rpc("suspended_login_notice", { p_email: fan.loginEmail, p_password: FIXTURE_PASSWORD })).error).not.toBeNull();
  });

  it("INV-MS2: 알림 링크 로그인이 묻는 정지 여부 — 정지면 true, 해제하면 false. 링크 로그인 값 확인도 인증 서버가 막는다", async () => {
    const fan = await testFan();
    const suspended = accountSuspendedOf(adminClient());
    expect(await suspended(fan.userId)).toBe(false);
    await suspend(owner, fan.userId);
    expect(await suspended(fan.userId)).toBe(true);
    const link = await adminClient().auth.admin.generateLink({ type: "magiclink", email: fan.loginEmail });
    const otp = await anonClient().auth.verifyOtp({ token_hash: link.data.properties?.hashed_token ?? "", type: "magiclink" });
    expect(otp.data.session).toBeNull();
    await unsuspend(owner, fan.userId);
    expect(await suspended(fan.userId)).toBe(false);
    expect((await device(fan.loginEmail)).auth).toBeDefined(); // 해제하면 다시 로그인된다
  });
});

describe("끊기기 전의 요청도 DB 가 막는다 (member-suspension INV-MS3·MS9)", () => {
  it("INV-MS3 (S3): 정지된 팬의 선물 등록·결제·선물함 신청은 DB 가 거부한다(남아 있는 접근 토큰으로 보내도)", async () => {
    const fan = await testFan();
    const client = await device(fan.loginEmail);
    followForTest(fan.userId, TEST_CREATOR.creatorId);
    const pending = await registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId });
    const box = psql(
      `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status) values ('${TEST_CREATOR.profileId}', '${TEST_CREATOR.creatorId}', '시험 선물함', 10, true, 'open') returning id`,
    ).split("\n")[0];
    expect((await suspend(owner, fan.userId)).error).toBeNull();

    await expect(registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId })).rejects.toThrow(/이용 정지/);
    expect((await adminClient().rpc("claim_payment", { p_toss_order_id: pending.tossOrderId })).data).toBe(false);
    expect(psql(`select status from public.payments where toss_order_id = '${pending.tossOrderId}'`)).toBe("pending");
    const applied = await client.rpc("revgift_box_apply", { p_box_id: box, p_token: null, p_envelope: null, p_region: null });
    expect(applied.error?.code).toBe("FKM01");
    expect(psql(`select count(*) from public.revgift_box_applications where box_id = '${box}'`)).toBe("0");

    // 해제하면 다시 된다 — 막은 것이 정지였는지 확인
    await unsuspend(owner, fan.userId);
    expect((await adminClient().rpc("claim_payment", { p_toss_order_id: pending.tossOrderId })).data).toBe(true);
  });

  it("INV-MS3: 정지된 크리에이터의 팬에게 보내기와 정지된 팬 앞으로 가는 몫은 넣는 순간 거부된다", async () => {
    const fan = await testFan();
    await suspend(owner, TEST_CREATOR.profileId);
    // 줄을 넣는 순간의 거부만 본다 — 넣어지면 되돌린다
    const sendErr = psqlError(
      `begin; insert into public.revgift_sends (sender_id, creator_id, toss_order_id, amount_krw, goods_krw, service_fee_krw, inspection_fee_krw, shipping_fee_krw) values ('${TEST_CREATOR.profileId}', '${TEST_CREATOR.creatorId}', 'rg_it_ms_${Date.now()}', 0, 0, 0, 0, 0); rollback;`,
    );
    expect(sendErr).toContain("이용 정지된 회원");
    await unsuspend(owner, TEST_CREATOR.profileId);
    await suspend(owner, fan.userId);
    const shareErr = psqlError(
      `begin; insert into public.revgift_shares (send_id, seq, order_no, fan_id, tier, amount_krw, shipping_fee_krw) values (gen_random_uuid(), 1, 'RG-IT-MS', '${fan.userId}', 'small', 0, 0); rollback;`,
    );
    expect(shareErr).toContain("이용 정지된 회원");
  });
});

describe("정지된 크리에이터 (member-suspension INV-MS4·MS5·MS6·MS9)", () => {
  it("INV-MS5 (S5): 정지된 크리에이터 앞 주문 등록은 승인 취소와 같은 거부, 공개 읽기·팔로우에서 빠진다. 해제하면 돌아온다", async () => {
    const fan = await testFan();
    const fanClient = await device(fan.loginEmail);
    expect(((await adminClient().rpc("creator_rows", { p_only: TEST_CREATOR.creatorId })).data as unknown[]).length).toBe(1);
    expect((await suspend(owner, TEST_CREATOR.profileId)).error).toBeNull();

    await expect(registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId })).rejects.toThrow(/받을 수 없는 크리에이터/);
    expect((await adminClient().rpc("creator_rows", { p_only: TEST_CREATOR.creatorId })).data).toEqual([]);
    expect((await anonClient().rpc("creator_link_extras", { p_creator_id: TEST_CREATOR.creatorId })).data).toEqual([]);
    expect((await fanClient.rpc("creator_looks", { p_ids: [TEST_CREATOR.creatorId] })).data).toEqual([]);
    const found = (await anonClient().rpc("find_creators_look")).data as { id: string }[];
    expect(found.some((r) => r.id === TEST_CREATOR.creatorId)).toBe(false);
    expect((await fanClient.rpc("set_follow", { p_creator_id: TEST_CREATOR.creatorId, p_following: true })).error?.code).toBe("P0002");

    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(((await adminClient().rpc("creator_rows", { p_only: TEST_CREATOR.creatorId })).data as unknown[]).length).toBe(1);
    expect((await fanClient.rpc("set_follow", { p_creator_id: TEST_CREATOR.creatorId, p_following: true })).error).toBeNull();
    await expect(registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId })).resolves.toBeDefined();
  });

  it("INV-MS6 (S6): 결제된 승인 대기 주문은 크리에이터를 정지해도 상태·금액이 그대로다", async () => {
    const fan = await testFan();
    const o = await registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId });
    await payTestOrder(o);
    const snapshot = () => psql(`select o.status || '|' || p.status || '|' || p.amount_krw from public.orders o join public.payments p on p.order_id = o.id and p.kind = 'initial' where o.id = '${o.orderId}'`);
    const before = snapshot();
    expect((await suspend(owner, TEST_CREATOR.profileId)).error).toBeNull();
    expect(snapshot()).toBe(before);
  });

  it("INV-MS9 (S9): 정지 전에 등록된 결제 전 주문은 받는 크리에이터가 정지돼도 결제된다. 새 등록은 거부(S5)", async () => {
    const fan = await testFan();
    const o = await registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId });
    await suspend(owner, TEST_CREATOR.profileId);
    expect((await adminClient().rpc("claim_payment", { p_toss_order_id: o.tossOrderId })).data).toBe(true);
    await payTestOrder(o);
    expect(psql(`select status from public.payments where toss_order_id = '${o.tossOrderId}'`)).toBe("done");
    await expect(registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId })).rejects.toThrow(/받을 수 없는 크리에이터/);
  });

  it("INV-MS4 (S4): 정지된 크리에이터 앞 승인 대기 주문도 기한이 지나면 자동 처리가 평소처럼 처리한다", async () => {
    const fan = await testFan();
    const o = await registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId });
    await payTestOrder(o);
    await suspend(owner, TEST_CREATOR.profileId);
    // 승인 기한을 넘긴 것처럼 등록 시각을 30일 앞으로(경계를 보는 시험이 아니다 — 기한 값은 deadline-clocks 시험이 본다)
    psql(`begin; set local session_replication_role = replica; update public.orders set registered_at = now() - interval '30 days' where id = '${o.orderId}'; commit;`);
    const r = await staff.rpc("office_run_expiry", { p_order_no: o.orderNo });
    expect(r.error).toBeNull();
    expect(psql(`select status from public.orders where id = '${o.orderId}'`)).toBe("expired");
  });
});

describe("조치 기록 보관 (member-suspension INV-MS11)", () => {
  it("INV-MS11 (S11): 3년 하루 지난 조치 기록은 보관 기한 지우기로 없어지고, 3년 안 된 것은 남는다", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId);
    await unsuspend(owner, fan.userId);
    psql(
      `begin; set local session_replication_role = replica; update public.member_suspension_actions set at = now() - interval '3 years 1 day' where member_id = '${fan.userId}' and action = 'suspend'; update public.member_suspension_actions set at = now() - interval '3 years' + interval '1 day' where member_id = '${fan.userId}' and action = 'unsuspend'; commit;`,
    );
    psql("select public.purge_member_suspension_actions()");
    expect(psql(`select string_agg(action, ',') from public.member_suspension_actions where member_id = '${fan.userId}'`)).toBe("unsuspend");
    // 지우기가 끝나면 다시 고치거나 지울 수 없다
    expect(() => psql(`delete from public.member_suspension_actions where member_id = '${fan.userId}'`)).toThrow();
  });

  it("INV-MS11 (S11): 회원이 탈퇴하면 그 회원의 조치 기록은 가명 계정을 가리킨다 — 원래 계정을 가리키는 줄이 남지 않는다", async () => {
    const fan = await testFan();
    await suspend(owner, fan.userId);
    await unsuspend(owner, fan.userId);
    await suspend(owner, fan.userId, "다시 정지");
    const w = await owner.rpc("withdraw_account", { p_login_id: fan.loginId });
    expect(w.error).toBeNull();
    const pseudonym = (w.data as { pseudonym: string }).pseudonym;
    made.pseudonyms.push(pseudonym);
    expect(psql(`select count(*) from public.member_suspension_actions where member_id = '${fan.userId}'`)).toBe("0");
    expect(psql(`select count(*) from public.member_suspension_actions where member_id = '${pseudonym}'`)).toBe("3");
    expect(psql(`select count(*) from public.member_suspensions where profile_id in ('${fan.userId}', '${pseudonym}')`)).toBe("0");
    expect(psql(`select withdrawn_at is not null from public.profiles where id = '${pseudonym}'`)).toBe("t");
  });
});

// ── 리뷰 반영(12-03): 빠진 갈래마다 「정지면 거부·숨김」과 「해제 뒤 원래대로」 ──────────

const rand = () => Math.random().toString(36).slice(2, 8);
const asReplica = (sql: string) => psql(`begin; set local session_replication_role = replica; ${sql}; commit;`);

describe("정지·해제의 상태 거부 (member-suspension INV-MS1)", () => {
  it("INV-MS1 (실패경로): 이미 정지인데 또 정지·정지 아닌데 해제는 P0023, 탈퇴한 회원 대상은 P0002 — 기록이 늘지 않는다", async () => {
    const fan = await testFan();
    expect((await unsuspend(owner, fan.userId)).error?.code).toBe("P0023");
    expect(logOf(fan.userId)).toBe("");
    expect((await suspend(owner, fan.userId)).error).toBeNull();
    expect((await suspend(owner, fan.userId, "또 정지")).error?.code).toBe("P0023");
    expect(logOf(fan.userId).split(",")).toHaveLength(1);
    expect(stateOf(fan.userId)).toBe("payment_abuse|결제 취소를 반복함");
    expect((await unsuspend(owner, fan.userId)).error).toBeNull();
    expect((await unsuspend(owner, fan.userId)).error?.code).toBe("P0023");
    expect(logOf(fan.userId).split(",")).toHaveLength(2);

    const ghost = psql(
      `insert into public.profiles (id, login_id, nickname, role, withdrawn_at) values (gen_random_uuid(), 'withdrawn_itms' || substr(md5(random()::text), 1, 10), '탈퇴한 회원', 'fan', now()) returning id`,
    ).split("\n")[0]!;
    made.pseudonyms.push(ghost);
    expect((await suspend(owner, ghost)).error?.code).toBe("P0002");
    expect((await unsuspend(owner, ghost)).error?.code).toBe("P0002");
    expect(logOf(ghost)).toBe("");
  });
});

describe("결제 시작의 정지 검사 (member-suspension INV-MS3·MS9)", () => {
  it("INV-MS3: 정지된 팬의 차액 결제는 시작되지 않고, 해제하면 시작된다", async () => {
    const g = await paidOrder(["small"]);
    const qr = await labeled(g.boxIds[0]!);
    expect((await measure(qr, "medium")).error).toBeNull();
    const toss = differenceToss(g.orderId);
    expect(toss).not.toBe("");
    expect((await suspend(owner, SEED.fanId)).error).toBeNull();
    expect((await adminClient().rpc("claim_difference_payment", { p_toss_order_id: toss })).data).toBe(false);
    expect(psql(`select status from public.payments where toss_order_id = '${toss}'`)).toBe("pending");
    await unsuspend(owner, SEED.fanId);
    expect((await adminClient().rpc("claim_difference_payment", { p_toss_order_id: toss })).data).toBe(true);
  });

  it("INV-MS3: 정지된 크리에이터의 팬에게 보내기 결제는 시작되지 않고, 해제하면 시작된다", async () => {
    const fan = await testFan();
    followForTest(fan.userId, TEST_CREATOR.creatorId);
    const args = revgiftArgs([{ fanId: fan.userId, tier: "small" }], TEST_CREATOR.profileId);
    const reg = await adminClient().rpc("register_revgift", args);
    expect(reg.error).toBeNull();
    expect((await suspend(owner, TEST_CREATOR.profileId)).error).toBeNull();
    expect((await adminClient().rpc("claim_revgift_payment", { p_toss_order_id: args.p_toss_order_id })).data).toBe(false);
    expect(psql(`select status from public.revgift_sends where toss_order_id = '${args.p_toss_order_id}'`)).toBe("pending");
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect((await adminClient().rpc("claim_revgift_payment", { p_toss_order_id: args.p_toss_order_id })).data).toBe(true);
  });

  it("INV-MS3: 정지된 크리에이터(선물함 주인)의 선물함 결제는 시작되지 않고, 해제하면 시작된다", async () => {
    const box = psql(
      `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, code_voided_at, carton_count, box_requested_at, first_received_at)
       values ('${TEST_CREATOR.profileId}', '${TEST_CREATOR.creatorId}', '시험 선물함', 10, true, 'arrived', public.inbound_code_draw(), now(), 1, now(), now()) returning id`,
    ).split("\n")[0]!;
    // 명세서 줄 없이 명세서만 둔다(줄 합 검사 트리거는 이 준비에서만 끈다) — 여기서 보는 것은 결제 시작의 정지 갈래뿐
    const invoice = crypto.randomUUID();
    asReplica(
      `insert into public.revgift_box_invoices (id, box_id, amount_krw, shipping_fee_krw, service_fee_krw) values ('${invoice}', '${box}', 5400, 4000, 1400);
       update public.revgift_boxes set status = 'invoiced', invoiced_at = now() where id = '${box}'`,
    );
    const toss = `gbpay_${crypto.randomUUID().replaceAll("-", "")}`;
    psql(`insert into public.revgift_box_payments (box_id, invoice_id, toss_order_id, amount_krw) values ('${box}', '${invoice}', '${toss}', 5400)`);
    expect((await suspend(owner, TEST_CREATOR.profileId)).error).toBeNull();
    expect((await adminClient().rpc("claim_revgift_box_payment", { p_toss_order_id: toss })).data).toBe(false);
    expect(psql(`select status from public.revgift_box_payments where toss_order_id = '${toss}'`)).toBe("pending");
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect((await adminClient().rpc("claim_revgift_box_payment", { p_toss_order_id: toss })).data).toBe(true);
  });
});

describe("정지된 크리에이터의 선물함 (member-suspension INV-MS5)", () => {
  it("INV-MS5: 정지된 크리에이터의 선물함에는 (정지되지 않은) 팬도 신청하지 못하고, 해제하면 이 거부가 없어진다", async () => {
    const fan = await testFan();
    const client = await device(fan.loginEmail);
    followForTest(fan.userId, TEST_CREATOR.creatorId);
    const box = psql(
      `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status) values ('${TEST_CREATOR.profileId}', '${TEST_CREATOR.creatorId}', '시험 선물함', 10, true, 'open') returning id`,
    ).split("\n")[0]!;
    await suspend(owner, TEST_CREATOR.profileId);
    const apply = () => client.rpc("revgift_box_apply", { p_box_id: box, p_token: null, p_envelope: null, p_region: null });
    expect((await apply()).error?.code).toBe("FKM01");
    expect(psql(`select count(*) from public.revgift_box_applications where box_id = '${box}'`)).toBe("0");
    await unsuspend(owner, TEST_CREATOR.profileId);
    // 해제 뒤에는 정지 거부가 아니다(봉인 주소 없이 보냈으니 다른 검사에서 거부될 수 있다 — 여기서 보는 것은 정지 갈래뿐)
    expect((await apply()).error?.code).not.toBe("FKM01");
  });
});

describe("공개 읽기에서 정지된 크리에이터 숨김 (member-suspension INV-MS5)", () => {
  async function paidToCreator(fan: TestAccount) {
    const o = await registerTestOrder(1, { senderId: fan.userId, creatorId: TEST_CREATOR.creatorId });
    await payTestOrder(o);
    return o;
  }

  it("INV-MS5: 링크 주소(resolve_creator_handle)는 정지면 없는 주소, 해제하면 다시 찾힌다", async () => {
    const handle = `itms${rand()}`;
    psql(`insert into public.creator_handles (handle, creator_id) values ('${handle}', '${TEST_CREATOR.creatorId}')`);
    const resolve = async () => (await anonClient().rpc("resolve_creator_handle", { p_handle: handle })).data as unknown[];
    expect(await resolve()).toHaveLength(1);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await resolve()).toEqual([]);
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(await resolve()).toHaveLength(1);
  });

  it("INV-MS5: 확인 중 링크 페이지(verifying_creator_by_handle)도 정지면 없는 페이지, 해제하면 다시 보인다", async () => {
    const handle = `itms${rand()}`;
    const key = `itms${rand()}`;
    psql(`insert into public.creator_handles (handle, creator_id) values ('${handle}', '${TEST_CREATOR.creatorId}')`);
    asReplica(
      `update public.creators set identity_verified = false where id = '${TEST_CREATOR.creatorId}';
       insert into public.creator_verification_applications (account_id, platform, channel_key, channel_url, method, status, posted_at, link_handle)
       values ('${TEST_CREATOR.profileId}', 'soop', '${key}', public.cv_channel_url('soop', '${key}'), 'link', 'posted', now(), '${handle}')`,
    );
    const page = async () => (await anonClient().rpc("verifying_creator_by_handle", { p_handle: handle })).data as unknown[];
    expect(await page()).toHaveLength(1);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await page()).toEqual([]);
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(await page()).toHaveLength(1);
  });

  it("INV-MS5: 받는 상태(creator_receiving)·받기 어려운 품목(creator_hard_items)은 정지면 빈 결과, 해제하면 돌아온다", async () => {
    psql(`insert into public.creator_hard_items (creator_id, categories, reason, period, action) values ('${TEST_CREATOR.creatorId}', '{doll}', 'many', 'manual', 'notice')`);
    const receiving = async () => (await anonClient().rpc("creator_receiving", { p_ids: [TEST_CREATOR.creatorId] })).data as unknown[];
    const hard = async () => (await anonClient().rpc("creator_hard_items", { p_ids: [TEST_CREATOR.creatorId] })).data as unknown[];
    expect(await receiving()).toHaveLength(1);
    expect(await hard()).toHaveLength(1);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await receiving()).toEqual([]);
    expect(await hard()).toEqual([]);
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(await receiving()).toHaveLength(1);
    expect(await hard()).toHaveLength(1);
  });

  it("INV-MS5: 이번 달 보낸 팬 수(creator_month_fan_total)는 정지면 0, 해제하면 원래 수", async () => {
    const fan = await testFan();
    await paidToCreator(fan);
    const total = async () => (await anonClient().rpc("creator_month_fan_total", { p_creator_id: TEST_CREATOR.creatorId })).data as number;
    const before = await total();
    expect(before).toBeGreaterThanOrEqual(1);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await total()).toBe(0);
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(await total()).toBe(before);
  });

  it("INV-MS5: 답장 벽(creator_reply_wall)은 정지면 빈 결과, 해제하면 돌아온다", async () => {
    const fan = await testFan();
    const o = await paidToCreator(fan);
    const boxId = psql(`select id from public.boxes where order_id = '${o.orderId}' order by seq limit 1`);
    asReplica(
      `update public.creators set reply_wall_visible = true where id = '${TEST_CREATOR.creatorId}';
       insert into public.gift_replies (box_id, order_id, received_at, phrase, replied_at, fan_public) values ('${boxId}', '${o.orderId}', now() - interval '10 days', 'thanks', now() - interval '9 days', true)
       on conflict (box_id) do update set received_at = excluded.received_at, phrase = excluded.phrase, replied_at = excluded.replied_at, fan_public = true, deleted_at = null`,
    );
    const wall = async () => (await anonClient().rpc("creator_reply_wall", { p_creator_id: TEST_CREATOR.creatorId })).data as unknown[];
    expect((await wall()).length).toBeGreaterThanOrEqual(1);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await wall()).toEqual([]);
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect((await wall()).length).toBeGreaterThanOrEqual(1);
  });

  it("INV-MS5: 팬의 「함께한 기록」(my_together)에서 정지된 크리에이터의 링크 주소는 비고, 해제하면 다시 보인다", async () => {
    const fan = await testFan();
    const handle = `itms${rand()}`;
    psql(`insert into public.creator_handles (handle, creator_id) values ('${handle}', '${TEST_CREATOR.creatorId}')`);
    await paidToCreator(fan);
    const client = await device(fan.loginEmail);
    const mine = async () => ((await client.rpc("my_together", { p_creator_id: TEST_CREATOR.creatorId })).data as { creator_handle: string | null }[])[0]?.creator_handle;
    expect(await mine()).toBe(handle);
    await suspend(owner, TEST_CREATOR.profileId);
    expect(await mine()).toBeNull();
    await unsuspend(owner, TEST_CREATOR.profileId);
    expect(await mine()).toBe(handle);
  });
});

describe("탈퇴 때 조치 기록의 사유 글 (member-suspension INV-MS11)", () => {
  it("INV-MS11: 탈퇴하면 회원 칸만 가명이 되고 사유 글은 그대로 남는다 — 1:1 문의가 탈퇴 때 본문을 그대로 두는 것과 같은 규칙", async () => {
    const fan = await testFan();
    // 같은 규칙인지 — 1:1 문의 본문도 탈퇴 뒤 그대로인지 같이 본다
    const inquiry = psql(
      `insert into public.inquiries (author_id, title, body, kind) values ('${fan.userId}', '시험-정지-문의', '문의 본문 그대로', 'etc') returning id`,
    ).split("\n")[0]!;
    await suspend(owner, fan.userId, "닉네임이 적힌 사유");
    const w = await owner.rpc("withdraw_account", { p_login_id: fan.loginId });
    expect(w.error).toBeNull();
    const pseudonym = (w.data as { pseudonym: string }).pseudonym;
    made.pseudonyms.push(pseudonym);
    expect(psql(`select reason from public.member_suspension_actions where member_id = '${pseudonym}'`)).toBe("닉네임이 적힌 사유");
    expect(psql(`select author_id || '|' || body from public.inquiries where id = '${inquiry}'`)).toBe(`${pseudonym}|문의 본문 그대로`);
    psql(`delete from public.inquiries where id = '${inquiry}'`);
  });
});
