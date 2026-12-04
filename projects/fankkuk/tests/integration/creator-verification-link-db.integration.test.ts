import { spawn } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  approve,
  appStatus,
  as,
  createCvAccounts,
  creatorRowLockSql,
  CV,
  dropCvAccounts,
  ensureHandle,
  handleOf,
  OWNER,
  recheck,
  reject,
  request,
  requestOk,
  requestWithoutHandle,
  revoke,
  resetCv,
  shiftApp,
  STAFF,
  verified,
  verifyVia,
  withdraw,
} from "./creator-verification-helpers";
import { SenderRefusedError } from "@/entities/payment/api/payment-store";
import { createSupabasePaymentStore } from "@/entities/payment/api/supabase-payment-store";
import { createCreatorRelationReader } from "@/features/gift-register/api/creator-relation";
import { adminClient, anonClient, followForTest, holdRowLock, psql, psqlError, registerTestOrder, SEED, signedInClient } from "./helpers";

// 채널 확인 — 팬꾹 링크 게시 확인의 DB 층 (creator-verification INV-V17·V19·V20·V22, 2026-11-02 결정 카드 3-d1 · INV-V22 는 2026-12-03 다시 씀).
// 사람 이름은 스펙 시나리오를 따른다: 하루(haru)·꿀단지(ggul)·여름밤(summer). 라임 = fankkuk_staff, 모아 = fankkuk_admin.
// 링크 판정 자체(INV-V18 — 같은 링크·같은 채널 이름)는 운영자가 눈으로 보거나 2차 자동 찾기가 쓰는 판정 함수라 단위 시험(gift-link-match)이 본다.

const SOOP = (id: string) => `https://www.sooplive.com/station/${id}`;
const MEMO = "소개란 확인 — 운영자만";

beforeAll(() => {
  createCvAccounts();
  resetCv();
});
beforeEach(() => resetCv());
afterAll(() => dropCvAccounts());

/** 예약 작업이 부르는 유예 끝 처리 — DB 에 직접 붙는 실행자(postgres)만 부를 수 있다. 몇 명을 취소했는지. */
function expireGrace(): number {
  return Number(psql("select public.cv_expire_link_grace()"));
}

/** 같은 처리를 다른 연결에서 끝나기를 기다리지 않고 시작한다(동시 시험). */
function expireGraceAsync(): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-At", "-c", "select public.cv_expire_link_grace()"]);
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d.toString()));
    child.on("exit", (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(`expire 실패 ${code}`))));
  });
}

function creatorCol(who: keyof typeof CV, expr: string): string {
  return psql(`select ${expr} from public.creators where id = '${CV[who].creatorId}'`);
}

/** 확인된 크리에이터의 재확인 칸을 옮긴다(시간이 지난 상태). 칸은 승인·재확인 함수 밖에서 못 바꾸게 막혀 있어 트리거를 끄고 고친다. */
function shiftCreator(who: keyof typeof CV, set: string): void {
  psql(`begin; set local session_replication_role = replica; update public.creators set ${set} where id = '${CV[who].creatorId}'; commit;`);
}

type RecheckRow = { creator_id: string; handle: string | null; recheck_reason: string | null; link_missing_at: string | null; recheck_requested_at: string | null };

async function rechecks(): Promise<RecheckRow[]> {
  const r = await (await as(STAFF)).rpc("admin_creator_rechecks");
  if (r.error) throw new Error(r.error.message);
  return r.data as RecheckRow[];
}

async function recheckOf(who: keyof typeof CV): Promise<RecheckRow | undefined> {
  return (await rechecks()).find((r) => r.creator_id === CV[who].creatorId);
}

function setHandleDirect(who: keyof typeof CV, handle: string): void {
  // 지금 아이디를 묶인 옛 아이디로 돌리고 새 아이디를 넣는다(update_my_creator_handle 과 같은 결과, 30일 잠금 없이)
  psql(
    `update public.creator_handles set retired_until = now() + interval '90 days' where creator_id = '${CV[who].creatorId}' and retired_until is null; insert into public.creator_handles (handle, creator_id) values ('${handle}', '${CV[who].creatorId}'); update public.creators set handle_changed_at = now() where id = '${CV[who].creatorId}'`,
  );
}

function dropHandles(who: keyof typeof CV): void {
  psql(`delete from public.creator_handles where creator_id = '${CV[who].creatorId}'`);
}

/** DB 등록 함수의 「인증 전」 거부 코드(INV-V22). */
const UNVERIFIED_CODE = "FKV22";

/**
 * 선물 등록 DB 함수를 서버 키로 바로 부른다 — 앱 서버의 판정을 거치지 않는다(S22d). 보내는 사람의 팔로우는 시험용으로 깐다.
 * 오류를 던지지 않고 돌려준다(코드를 보려고). 물건 이름은 정리가 지우는 「시험 선물」.
 */
async function registerRaw(senderId: string, creatorId: string) {
  followForTest(senderId, creatorId);
  const code = crypto.randomUUID().replaceAll("-", "");
  return adminClient().rpc("register_order", {
    p_fan_id: senderId,
    p_creator_id: creatorId,
    p_order_no: `FC-T${code.slice(0, 6).toUpperCase()}`,
    p_item_kind: "시험 선물",
    p_has_electronics_or_metal: false,
    p_tiers: ["small"],
    p_toss_order_id: `pay_test_${code.slice(6, 18)}`,
    p_goods_krw: 0,
    p_service_fee_krw: 1400,
    p_inspection_fee_krw: 1500,
    p_shipping_fee_krw: 4000,
    p_amount_krw: 6900,
  });
}

function ordersTo(who: keyof typeof CV, senderId?: string): string {
  return psql(`select count(*) from public.orders where creator_id = '${CV[who].creatorId}'${senderId ? ` and fan_id = '${senderId}'` : ""}`);
}

/** 크리에이터 공개 정보 행을 지금 다른 처리가 쓰기 잠금으로 쥐고 있는가(공유 잠금을 못 잡으면 참). */
function creatorRowBusy(who: keyof typeof CV): boolean {
  const rows = psql(`begin; select id from public.creators where id = '${CV[who].creatorId}' for share skip locked; commit;`).split("\n");
  return !rows.includes(CV[who].creatorId);
}

/** 다른 연결이 쓰기 잠금을 잡을 때까지 기다린다(동시 시험에서 순서를 정해 두려고). */
async function untilCreatorRowBusy(who: keyof typeof CV): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (creatorRowBusy(who)) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error("다른 연결이 공개 정보 행을 잡지 않았다");
}

describe("확인 요청 (INV-V17)", () => {
  it("INV-V17 (실패경로): 링크용 아이디가 없으면 요청을 거부하고 「팬꾹 링크를 먼저 만들어 주세요」, 요청 0건", async () => {
    dropHandles("haru");
    const r = await requestWithoutHandle("haru", SOOP("haru"));
    expect(r.error?.code).toBe("FKV17");
    expect(r.error?.message).toContain("팬꾹 링크를 먼저 만들어 주세요");
    expect(psql(`select count(*) from public.creator_verification_applications where account_id = '${CV.haru.id}'`)).toBe("0");
  });

  it("INV-V17 (S17): 요청은 만들어질 때 바로 확인 대기이고, 그때의 링크용 아이디가 요청 줄에 남는다", async () => {
    const handle = ensureHandle("haru");
    const a = await requestOk("haru", SOOP("haru"));
    expect(a.link_handle).toBe(handle);
    expect(psql(`select status || '|' || method || '|' || link_handle || '|' || (posted_at is not null) from public.creator_verification_applications where id = '${a.application_id}'`)).toBe(
      `posted|link|${handle}|true`,
    );
  });

  it("INV-V17 (실패경로): 요청 뒤에 아이디를 바꿔도 요청 줄의 아이디는 그대로이고, 표를 직접 고칠 수도 없다", async () => {
    const before = ensureHandle("haru");
    const a = await requestOk("haru", SOOP("haru"));
    setHandleDirect("haru", "cvh_haru2");
    expect(psql(`select link_handle from public.creator_verification_applications where id = '${a.application_id}'`)).toBe(before);
    expect(psqlError(`update public.creator_verification_applications set link_handle = 'cvh_other' where id = '${a.application_id}'`)).toMatch(/고칠 수 없다/);
  });

  it("INV-V17 (실패경로): 요청에 아이디·계정 값을 붙이면 그런 함수가 없다고 거부된다 — 인자는 채널 주소 하나", async () => {
    ensureHandle("haru");
    const r = await (await as("haru")).rpc("request_creator_verification", { p_channel_url: SOOP("haru"), p_link_handle: "someone" });
    expect(r.error).not.toBeNull();
    expect(psql(`select count(*) from public.creator_verification_applications where account_id = '${CV.haru.id}'`)).toBe("0");
  });

  it("INV-V17 (실패경로): 코드 단계의 함수(다시 받기·코드 올렸어요·자동 확인)는 없다", async () => {
    const c = await as("haru");
    for (const fn of ["regenerate_creator_verification_code", "mark_creator_verification_posted", "claim_creator_verification_auto_check", "confirm_creator_verification_auto_check"]) {
      expect([fn, psql(`select count(*) from pg_proc where proname = '${fn}' and pronamespace = 'public'::regnamespace`)]).toEqual([fn, "0"]);
    }
    expect((await c.rpc("regenerate_creator_verification_code")).error).not.toBeNull();
  });

  it("INV-V15·V17: 확인 방식이 바뀌어 닫힌 옛 코드 신청(method_changed)은 3번 횟수에 세지 않는다", async () => {
    ensureHandle("haru");
    const tries = Number(psql("select public.cv_verification_tries()"));
    for (let i = 0; i < tries; i++) {
      psql(
        `begin; set local session_replication_role = replica; insert into public.creator_verification_applications (account_id, platform, channel_key, channel_url, code, method, status, ended_at, reason_code) values ('${CV.haru.id}', 'soop', 'haruold', 'https://www.sooplive.com/station/haruold', public.cv_new_code(), 'code', 'closed', now(), 'method_changed'); commit;`,
      );
    }
    const a = await requestOk("haru", SOOP("haruold"));
    const rows = (await (await as("haru")).rpc("my_creator_verifications")).data as { id: string; remaining_count: number }[];
    expect(rows.find((r) => r.id === a.application_id)?.remaining_count).toBe(tries);
  });
});

describe("운영자 판정 (INV-V18·V19)", () => {
  it("INV-V18: 운영자 목록은 찾을 링크의 아이디(요청 때 값)와 가입 때 적은 채널 이름을 준다", async () => {
    const handle = ensureHandle("summer");
    const a = await requestOk("summer", SOOP("summernight"));
    setHandleDirect("summer", "cvh_summer2");
    const rows = (await (await as(STAFF)).rpc("admin_creator_verifications")).data as { id: string; link_handle: string; channel_title: string }[];
    expect(rows.find((r) => r.id === a.application_id)).toMatchObject({ link_handle: handle, channel_title: `${CV.summer.name} 채널` });
  });

  it("INV-V19 (S19): 새 반려 사유 넷은 받고, 크리에이터에게 사유 값만 보이고 메모는 없다", async () => {
    for (const code of ["link_not_found", "link_mismatch", "channel_unreachable", "other"]) {
      const a = await requestOk("ggul", SOOP(`ggul${code.replace(/_/g, "")}`.slice(0, 24)));
      expect([code, (await reject(a.application_id, code, MEMO)).error]).toEqual([code, null]);
      const mine = (await (await as("ggul")).rpc("my_creator_verifications")).data as { id: string; reason_code: string }[];
      expect(mine.find((m) => m.id === a.application_id)?.reason_code).toBe(code);
      expect(JSON.stringify(mine)).not.toContain(MEMO);
      psql(`delete from public.creator_verification_unlocks where account_id = '${CV.ggul.id}'`);
    }
  });

  it("INV-V19 (실패경로): 옛 반려 사유(코드를 찾지 못함·가입 정보 다름·채널 이름이 다름)는 거부, 요청은 확인 대기 그대로", async () => {
    const a = await requestOk("ggul", SOOP("ggulold"));
    for (const code of ["code_not_found", "profile_mismatch", "name_mismatch"]) expect((await reject(a.application_id, code)).error?.code).toBe("22023");
    expect(appStatus(a.application_id)).toBe("posted");
  });

  it("INV-V19 (실패경로): 크리에이터는 자기 요청을 승인할 수 없고, 운영자 확인에는 기한이 없다", async () => {
    const a = await requestOk("ggul", SOOP("ggulself"));
    expect((await approve(a.application_id, CV.ggul.login)).error?.code).toBe("42501");
    shiftApp(a.application_id, "issued_at = now() - interval '200 days', posted_at = now() - interval '200 days'");
    expect((await approve(a.application_id, OWNER)).error).toBeNull();
    expect(verified("ggul")).toBe("t");
  });
});

describe("재확인 (INV-V20)", () => {
  it("INV-V20: 승인하면 마지막 확인 시각과 확인한 아이디가 적히고 재확인 목록에 없다", async () => {
    const handle = ensureHandle("haru");
    await verifyVia("haru", SOOP("haru"));
    expect(creatorCol("haru", "(link_checked_at > now() - interval '1 minute') || '|' || link_checked_handle")).toBe(`true|${handle}`);
    expect(await recheckOf("haru")).toBeUndefined();
  });

  it("INV-V20 (S20): 마지막 확인에서 90일이 지나면 재확인 목록에 오르고, 「링크 있음」이면 마지막 확인 시각이 지금으로 바뀌어 빠진다", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '90 days 1 minute'");
    expect(await recheckOf("haru")).toMatchObject({ recheck_reason: "days", link_missing_at: null });
    expect((await recheck(CV.haru.creatorId, true, MEMO)).error).toBeNull();
    expect(creatorCol("haru", "(link_checked_at > now() - interval '1 minute')")).toBe("t");
    expect(await recheckOf("haru")).toBeUndefined();
    expect(psql(`select action || '|' || reason from public.creator_verification_events where creator_id = '${CV.haru.creatorId}' order by id desc limit 1`)).toBe(`recheck_found|${MEMO}`);
  });

  it("INV-V20 (실패경로): 89일이면 목록에 없고, 목록에 없는 크리에이터의 재확인은 「이미 처리됨」", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '89 days'");
    expect(await recheckOf("haru")).toBeUndefined();
    expect((await recheck(CV.haru.creatorId, true)).error?.code).toBe("55000");
    expect((await recheck(CV.haru.creatorId, false)).error?.code).toBe("55000");
  });

  it("INV-V20 (S20b): 링크용 아이디를 바꾸면 바로 재확인 목록에 오른다 — 찾을 링크는 지금 아이디", async () => {
    await verifyVia("haru", SOOP("haru"));
    setHandleDirect("haru", "cvh_haru2");
    expect(await recheckOf("haru")).toMatchObject({ recheck_reason: "handle", handle: "cvh_haru2" });
    expect((await recheck(CV.haru.creatorId, true)).error).toBeNull();
    expect(creatorCol("haru", "link_checked_handle")).toBe("cvh_haru2");
    expect(await recheckOf("haru")).toBeUndefined();
  });

  it("INV-V20 (S20c): 「링크 없음」이면 유예가 시작되고, 유예 동안 확인됨·선물 받기는 그대로, 크리에이터는 「다시 확인 요청」을 낼 수 있다", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    expect((await recheck(CV.haru.creatorId, false)).error).toBeNull();
    expect(await recheckOf("haru")).toMatchObject({ link_missing_at: expect.any(String) });
    expect(verified("haru")).toBe("t");
    await registerTestOrder(1, { creatorId: CV.haru.creatorId });
    const st = (await (await as("haru")).rpc("my_creator_verification_state")).data as { grace_until: string | null }[];
    expect(Date.parse(st[0]?.grace_until ?? "") - Date.now()).toBeGreaterThan(13 * 86_400_000);
    expect((await (await as("haru")).rpc("request_creator_link_recheck")).error).toBeNull();
    expect((await recheckOf("haru"))?.recheck_requested_at).not.toBeNull();
    // 유예 중에 다시 「링크 없음」은 한 번만 반영된다
    expect((await recheck(CV.haru.creatorId, false)).error?.code).toBe("55000");
    // 「링크 있음」이면 유예가 끝난다
    expect((await recheck(CV.haru.creatorId, true)).error).toBeNull();
    expect(creatorCol("haru", "coalesce(link_missing_at::text, '-') || '|' || coalesce(recheck_requested_at::text, '-')")).toBe("-|-");
  });

  it("INV-V20 (S20d): 유예 14일이 지나도 다시 확인되지 않으면 예약 작업이 승인을 취소한다 — 사유 「팬꾹 링크가 채널에서 내려감」, 이미 등록된 주문은 그대로", async () => {
    await verifyVia("haru", SOOP("haru"));
    const order = await registerTestOrder(1, { creatorId: CV.haru.creatorId });
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    expect((await recheck(CV.haru.creatorId, false)).error).toBeNull();
    shiftCreator("haru", "link_missing_at = now() - interval '14 days 1 minute'");
    expect(expireGrace()).toBe(1);
    expect(verified("haru")).toBe("f");
    expect(psql(`select action || '|' || reason_code || '|' || acted_by from public.creator_verification_events where creator_id = '${CV.haru.creatorId}' order by id desc limit 1`)).toBe(
      "revoke|link_removed|00000000-0000-4000-a000-000000000022",
    );
    const mine = (await (await as("haru")).rpc("my_creator_verifications")).data as { status: string; reason_code: string }[];
    expect(mine[0]).toMatchObject({ status: "approved", reason_code: "link_removed" });
    expect(psql(`select status from public.orders where id = '${order.orderId}'`)).toBe("pending_payment");
    // 승인 취소 뒤에는 인증 전이라 새 선물 등록이 거부된다(INV-V22·V10, 2026-12-04)
    await expect(registerTestOrder(1, { creatorId: CV.haru.creatorId })).rejects.toThrow(/채널 인증 전/);
    // 채널이 풀려 다시 요청할 수 있다
    await requestOk("haru", SOOP("haru"));
  });

  it("INV-V20 (실패경로): 유예가 아직 남았으면(13일) 예약 작업은 아무것도 하지 않는다", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    expect((await recheck(CV.haru.creatorId, false)).error).toBeNull();
    shiftCreator("haru", "link_missing_at = now() - interval '13 days'");
    expireGrace();
    expect(verified("haru")).toBe("t");
  });

  it("INV-V20 (실패경로): 재확인은 운영자만, 「다시 확인 요청」은 유예 중인 본인만 — 유예가 아니면 「이미 처리됨」", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    for (const who of [CV.haru.login, CV.ggul.login, "byeolbit_fan"]) {
      expect((await recheck(CV.haru.creatorId, false, "", who)).error?.code).toBe("42501");
    }
    expect((await (await as("haru")).rpc("request_creator_link_recheck")).error?.code).toBe("55000");
    expect(creatorCol("haru", "coalesce(link_missing_at::text, '-')")).toBe("-");
    expect((await (await signedInClient("byeolbit_fan")).rpc("admin_creator_rechecks")).data).toEqual([]);
    expect(psqlError(`update public.creators set link_missing_at = now() where id = '${CV.haru.creatorId}'`)).toMatch(/재확인/);
  });

  it("INV-V20 (실패경로): 예약 작업 함수는 앱 서버 키·로그인한 사람이 부를 수 없다", async () => {
    expect((await anonClient().rpc("cv_expire_link_grace")).error).not.toBeNull();
    expect((await (await as(STAFF)).rpc("cv_expire_link_grace")).error).not.toBeNull();
    expect(psql(`select schedule || '|' || command from cron.job where jobname = 'fankkuk-link-grace'`)).toBe("7 * * * *|select public.cv_expire_link_grace()");
  });

  it("INV-V20 (동시): 유예 끝 처리와 운영자 「링크 있음」이 겹쳐도 하나만 반영된다", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    expect((await recheck(CV.haru.creatorId, false)).error).toBeNull();
    shiftCreator("haru", "link_missing_at = now() - interval '15 days'");
    const held = await holdRowLock(creatorRowLockSql("haru"), 1);
    const [found, expired] = await Promise.all([recheck(CV.haru.creatorId, true), expireGraceAsync()]);
    await held.released;
    if (found.error === null) {
      expect(verified("haru")).toBe("t");
      expect(expired).toBe("0");
      expect(creatorCol("haru", "coalesce(link_missing_at::text, '-')")).toBe("-");
    } else {
      expect(found.error.code).toBe("55000");
      expect(expired).toBe("1");
      expect(verified("haru")).toBe("f");
    }
  });
});

describe("확인 전 크리에이터도 공개 — 확인됨은 표시와 순서만 (INV-V22, 2026-12-03)", () => {
  type FoundRow = { id: string; verified: boolean };
  async function found(): Promise<FoundRow[]> {
    const r = await anonClient().rpc("find_creators");
    if (r.error) throw new Error(r.error.message);
    return r.data as FoundRow[];
  }
  async function byId(creatorId: string): Promise<FoundRow[]> {
    const r = await anonClient().rpc("creator_by_id", { p_id: creatorId });
    if (r.error) throw new Error(r.error.message);
    return r.data as FoundRow[];
  }
  async function resolved(handle: string): Promise<unknown[]> {
    const r = await anonClient().rpc("resolve_creator_handle", { p_handle: handle });
    if (r.error) throw new Error(r.error.message);
    return r.data as unknown[];
  }
  /** 시험 계정은 같은 순간에 만들어져 원래 순서가 id 순서다 — 하루(b3)가 새벽(b4)보다 앞. 새벽만 확인하면 확인됨 순서가 그 반대를 만든다. */
  function searchableCv(): void {
    psql(`update public.creators set searchable = true where id in ('${CV.haru.creatorId}', '${CV.dawn.creatorId}')`);
  }

  it("INV-V22 (S22): 채널이 있는 확인 전 하루와 확인된 새벽이 둘 다 찾기에 나오고, 확인된 새벽이 앞, 확인 표시 값은 새벽만 참이다", async () => {
    searchableCv();
    await verifyVia("dawn", SOOP("dawn"));
    expect(verified("haru")).toBe("f");
    const rows = await found();
    const haru = rows.findIndex((c) => c.id === CV.haru.creatorId);
    const dawn = rows.findIndex((c) => c.id === CV.dawn.creatorId);
    expect(haru).toBeGreaterThanOrEqual(0);
    expect(dawn).toBeGreaterThanOrEqual(0);
    expect(dawn).toBeLessThan(haru);
    expect(rows[dawn]?.verified).toBe(true);
    expect(rows[haru]?.verified).toBe(false);
    // 묶음 사이 경계 — 확인된 줄이 모두 확인 전 줄보다 앞이다
    const firstUnverified = rows.findIndex((c) => !c.verified);
    expect(rows.slice(firstUnverified).every((c) => !c.verified)).toBe(true);
  });

  it("INV-V22 (S22): 다른 크리에이터 목록·꾸밈·받는 상태도 확인 전 크리에이터를 돌려준다", async () => {
    searchableCv();
    const others = (await anonClient().rpc("list_other_creators", { p_exclude: CV.dawn.creatorId, p_limit: 12 })).data as FoundRow[];
    const all = (await anonClient().rpc("find_creators")).data as FoundRow[];
    // 목록은 앞 12명까지라, 하루가 그 안에 드는 경우에만 볼 수 있다 — 대신 꾸밈·받는 상태·한 명 읽기는 id 로 직접 본다
    if (all.length <= 12) expect(others.map((c) => c.id)).toContain(CV.haru.creatorId);
    expect(((await anonClient().rpc("find_creators_look")).data as { id: string }[]).map((c) => c.id)).toContain(CV.haru.creatorId);
    // 고른 크리에이터 꾸밈은 로그인한 사람만 읽는다
    expect((await (await signedInClient("byeolbit_fan")).rpc("creator_looks", { p_ids: [CV.haru.creatorId] })).data).toHaveLength(1);
    expect((await anonClient().rpc("creator_receiving", { p_ids: [CV.haru.creatorId] })).data).toHaveLength(1);
    expect((await anonClient().rpc("creator_link_extras", { p_creator_id: CV.haru.creatorId })).data).toHaveLength(1);
  });

  it("INV-V22 (S22b, 실패경로): 하루의 팬꾹 링크가 보통 공개 페이지로 열리고(확인 표시 값 거짓), 팬이 팔로우는 하지만 선물 등록은 「인증 전」으로 거부·주문 0건", async () => {
    const handle = ensureHandle("haru");
    expect(await resolved(handle)).toHaveLength(1);
    const [one] = await byId(CV.haru.creatorId);
    expect(one?.verified).toBe(false);
    // 「채널 확인 중」 읽기는 없어졌다
    expect((await anonClient().rpc("verifying_creator_by_handle", { p_handle: handle })).error).not.toBeNull();
    const fan = await signedInClient("byeolbit_fan");
    const follow = await fan.rpc("set_follow", { p_creator_id: CV.haru.creatorId, p_following: true });
    expect(follow.error).toBeNull();
    expect(psql(`select count(*) from public.follows where creator_id = '${CV.haru.creatorId}'`)).toBe("1");
    expect((await registerRaw(SEED.fanId, CV.haru.creatorId)).error?.code).toBe(UNVERIFIED_CODE);
    expect(ordersTo("haru")).toBe("0");
  });

  it("INV-V22 (S22c, 실패경로): 이용 정지된 하루는 찾기·공개 페이지에 없고 선물 등록이 거부된다", async () => {
    searchableCv();
    const handle = ensureHandle("haru");
    // 인증 전이면 등록이 「인증 전」으로 먼저 거부된다(2026-12-04) — 정지 거부를 보려고 하루를 인증시켜 둔다
    await verifyVia("haru", SOOP("haru"));
    const operator = psql(`select id from public.profiles where login_id = '${OWNER}'`);
    psql(`insert into public.member_suspensions (profile_id, ground, reason, suspended_by) values ('${CV.haru.id}', 'payment_abuse', '시험', '${operator}')`);
    try {
      expect((await found()).map((c) => c.id)).not.toContain(CV.haru.creatorId);
      expect(await byId(CV.haru.creatorId)).toEqual([]);
      expect(await resolved(handle)).toEqual([]);
      await expect(registerTestOrder(1, { creatorId: CV.haru.creatorId })).rejects.toThrow(/받을 수 없는 크리에이터/);
      expect(psql(`select count(*) from public.orders where creator_id = '${CV.haru.creatorId}'`)).toBe("0");
    } finally {
      psql(`delete from public.member_suspensions where profile_id = '${CV.haru.id}'`);
    }
  });

  it("INV-V22 (S22c, 실패경로): 채널을 만들기 전의 크리에이터(닉네임·이름 빈 값)는 찾기·공개 읽기에 없고 팔로우·선물 등록이 거부된다", async () => {
    searchableCv();
    const fan = await signedInClient("byeolbit_fan");
    // 채널 없음 = 닉네임·이름이 빈 값(signup INV-U21). 닉네임을 비우는 길은 트리거가 막아 트리거를 끄고 만든다
    psql(`begin; set local session_replication_role = replica; update public.profiles set nickname = null where id = '${CV.haru.id}'; update public.creators set name = null where id = '${CV.haru.creatorId}'; commit;`);
    try {
      expect((await found()).map((c) => c.id)).not.toContain(CV.haru.creatorId);
      expect(await byId(CV.haru.creatorId)).toEqual([]);
      expect((await fan.rpc("set_follow", { p_creator_id: CV.haru.creatorId, p_following: true })).error?.code).toBe("P0002");
      await expect(registerTestOrder(1, { creatorId: CV.haru.creatorId })).rejects.toThrow(/선물을 받을 수 없는 크리에이터/);
      expect(psql(`select count(*) from public.orders where creator_id = '${CV.haru.creatorId}'`)).toBe("0");
    } finally {
      psql(`begin; set local session_replication_role = replica; update public.profiles set nickname = '${CV.haru.name}' where id = '${CV.haru.id}'; update public.creators set name = '${CV.haru.name}' where id = '${CV.haru.creatorId}'; commit;`);
    }
  });

  /** 하루를 확인시킨 뒤 사유를 주고 취소한다. 공개 읽기는 searchable 로 찾기에 나오게 둔다. */
  async function verifiedThenRevoked(reason: string): Promise<string> {
    searchableCv();
    const handle = ensureHandle("haru");
    await verifyVia("haru", SOOP("haru"));
    expect((await revoke(CV.haru.creatorId, reason, "시험")).error).toBeNull();
    expect(verified("haru")).toBe("f");
    return handle;
  }
  const sanctioned = (): string => psql(`select public.creator_verification_sanctioned('${CV.haru.creatorId}')`);

  for (const reason of ["not_owner_confirmed", "policy_violation"]) {
    it(`INV-V10 (S10h, 실패경로) · INV-V22: 「${reason}」로 취소된 하루는 찾기·한 명 읽기·링크 주소·꾸밈에 없고 팔로우·새 선물 등록이 거부된다 — 취소 전 주문은 그대로`, async () => {
      searchableCv();
      ensureHandle("haru");
      await verifyVia("haru", SOOP("haru"));
      const before = await registerTestOrder(1, { creatorId: CV.haru.creatorId });
      expect((await revoke(CV.haru.creatorId, reason, "시험")).error).toBeNull();
      expect(sanctioned()).toBe("t");
      expect((await found()).map((c) => c.id)).not.toContain(CV.haru.creatorId);
      expect(await byId(CV.haru.creatorId)).toEqual([]);
      expect(await resolved(handleOf("haru"))).toEqual([]);
      expect((await anonClient().rpc("creator_link_extras", { p_creator_id: CV.haru.creatorId })).data).toEqual([]);
      expect((await anonClient().rpc("creator_receiving", { p_ids: [CV.haru.creatorId] })).data).toEqual([]);
      const fan = await signedInClient("daltokki_fan");
      expect((await fan.rpc("set_follow", { p_creator_id: CV.haru.creatorId, p_following: true })).error?.code).toBe("P0002");
      await expect(registerTestOrder(1, { creatorId: CV.haru.creatorId })).rejects.toThrow(/선물을 받을 수 없는 크리에이터/);
      expect(psql(`select count(*) from public.orders where creator_id = '${CV.haru.creatorId}'`)).toBe("1");
      expect(psql(`select status from public.orders where id = '${before.orderId}'`)).toBe("pending_payment");
    });
  }

  it("INV-V10 (S10i, 실패경로) · INV-V22: 「link_removed」·「channel_gone」으로 취소된 하루는 확인 전과 같다 — 찾기에 나오되 체크 값 거짓, 팔로우 됨, 선물 등록은 「인증 전」으로 거부", async () => {
    for (const reason of ["link_removed", "channel_gone"]) {
      resetCv();
      await verifiedThenRevoked(reason);
      expect(sanctioned()).toBe("f");
      const row = (await found()).find((c) => c.id === CV.haru.creatorId);
      expect([reason, row?.verified]).toEqual([reason, false]);
      expect(await resolved(handleOf("haru"))).toHaveLength(1);
      const fan = await signedInClient("daltokki_fan");
      expect((await fan.rpc("set_follow", { p_creator_id: CV.haru.creatorId, p_following: true })).error).toBeNull();
      expect([reason, (await registerRaw(SEED.otherFanId, CV.haru.creatorId)).error?.code]).toEqual([reason, UNVERIFIED_CODE]);
      expect(ordersTo("haru")).toBe("0");
    }
  });

  it("INV-V10 (S10j): 「not_owner_confirmed」로 취소된 하루가 새로 요청해 다시 승인되면 찾기에 다시 나오고 체크 값이 참이다", async () => {
    await verifiedThenRevoked("not_owner_confirmed");
    expect((await found()).map((c) => c.id)).not.toContain(CV.haru.creatorId);
    await verifyVia("haru", SOOP("haru"));
    expect(sanctioned()).toBe("f");
    expect((await found()).find((c) => c.id === CV.haru.creatorId)?.verified).toBe(true);
    await registerTestOrder(1, { creatorId: CV.haru.creatorId });
  });

  it("INV-V10 (S10j, 순서): 가장 최근 취소의 사유만 본다 — 「policy_violation」 취소 뒤 재승인 → 「other」 취소면 공개", async () => {
    await verifiedThenRevoked("policy_violation");
    await verifyVia("haru", SOOP("haru"));
    expect((await revoke(CV.haru.creatorId, "other", "시험")).error).toBeNull();
    expect(sanctioned()).toBe("f");
    expect((await found()).map((c) => c.id)).toContain(CV.haru.creatorId);
  });

  it("INV-V22 (실패경로): 탈퇴한 크리에이터 행은 찾기·한 명 읽기에 없다", async () => {
    const ghost = psql(
      `insert into public.creators (slug, name, channel, withdrawn_at) values ('cvt-gone-${Date.now()}', '탈퇴한 크리에이터', '', now()) returning id`,
    ).split("\n")[0] ?? "";
    try {
      expect((await found()).map((c) => c.id)).not.toContain(ghost);
      expect(await byId(ghost)).toEqual([]);
    } finally {
      psql(`delete from public.creators where id = '${ghost}'`);
    }
  });
});

describe("인증 전 크리에이터에게는 선물을 보낼 수 없다 (INV-V22, 2026-12-04 · INV-V24)", () => {
  it("INV-V22 (S22d, 실패경로): 앱 서버 확인 없이 DB 등록 함수를 바로 불러도 인증 전 하루에게 가는 등록은 「인증 전」 오류로 거부되고 주문 0건", async () => {
    expect(verified("haru")).toBe("f");
    const r = await registerRaw(SEED.fanId, CV.haru.creatorId);
    expect(r.error?.code).toBe(UNVERIFIED_CODE);
    expect(r.error?.message).toMatch(/채널 인증 전/);
    expect(ordersTo("haru")).toBe("0");
  });

  it("INV-V22 (S22e): 크리에이터끼리 — 확인된 새벽 → 인증 전 하루는 거부, 인증 전 하루 → 새벽은 주문 1건(보내는 쪽 인증은 보지 않는다)", async () => {
    await verifyVia("dawn", SOOP("dawn"));
    expect(verified("haru")).toBe("f");
    expect((await registerRaw(CV.dawn.id, CV.haru.creatorId)).error?.code).toBe(UNVERIFIED_CODE);
    expect(ordersTo("haru")).toBe("0");
    expect((await registerRaw(CV.haru.id, CV.dawn.creatorId)).error).toBeNull();
    expect(ordersTo("dawn", CV.haru.id)).toBe("1");
  });

  it("INV-V22 (S22f): 운영자가 하루의 요청을 승인하면 같은 팬의 같은 등록이 주문 1건으로 받아진다", async () => {
    ensureHandle("haru");
    expect((await registerRaw(SEED.fanId, CV.haru.creatorId)).error?.code).toBe(UNVERIFIED_CODE);
    await verifyVia("haru", SOOP("haru"));
    expect((await registerRaw(SEED.fanId, CV.haru.creatorId)).error).toBeNull();
    expect(ordersTo("haru")).toBe("1");
  });

  it("INV-V22 (실패경로): 앱 서버의 결제 저장소는 DB 의 「인증 전」 거부를 unverified 사유로 바꾼다", async () => {
    followForTest(SEED.fanId, CV.haru.creatorId);
    const store = createSupabasePaymentStore(adminClient());
    const code = crypto.randomUUID().replaceAll("-", "");
    const attempt = store.create({
      orderId: `pay_test_${code.slice(0, 16)}`,
      orderNo: `FC-T${code.slice(16, 22).toUpperCase()}`,
      charge: { goodsKrw: 0, serviceFeeKrw: 1400, inspectionFeeKrw: 1500, shippingFeeKrw: 4000, totalKrw: 6900 },
      registration: { fanId: SEED.fanId, creatorId: CV.haru.creatorId, itemCategory: "other", itemOther: "시험 선물", hasElectronicsOrMetal: false, anniversaryName: null, hardNoticeCategory: null, boxes: ["small"] },
    });
    await expect(attempt).rejects.toBeInstanceOf(SenderRefusedError);
    await expect(attempt).rejects.toMatchObject({ reason: "unverified" });
  });

  it("INV-V22: 앱 서버의 관계 읽기는 받는 크리에이터의 인증 여부를 표에서 읽는다 — 인증 전 거짓, 승인 뒤 참", async () => {
    const read = createCreatorRelationReader(adminClient());
    expect(await read(SEED.fanId, CV.haru.creatorId)).toMatchObject({ receiverIsSelf: false, receiverVerified: false });
    await verifyVia("haru", SOOP("haru"));
    expect(await read(SEED.fanId, CV.haru.creatorId)).toMatchObject({ receiverIsSelf: false, receiverVerified: true });
  });

  it("INV-V24 (S24, 동시·실패경로): 운영자 승인 취소가 먼저 하루의 행을 쥐고 있으면, 그 사이 시작한 등록은 취소가 끝날 때까지 기다렸다가 「인증 전」으로 거부된다 — 주문 0건", async () => {
    await verifyVia("haru", SOOP("haru"));
    const operator = psql(`select id from public.profiles where login_id = '${OWNER}'`);
    const held = await holdRowLock(`select public.cv_revoke('${CV.haru.creatorId}', 'channel_gone', '시험', '${operator}')`, 2);
    await untilCreatorRowBusy("haru");
    const r = await registerRaw(SEED.fanId, CV.haru.creatorId);
    await held.released;
    expect(r.error?.code).toBe(UNVERIFIED_CODE);
    expect(verified("haru")).toBe("f");
    expect(ordersTo("haru")).toBe("0");
  });

  it("INV-V24 (S24, 동시·실패경로): 재확인 유예 끝 취소(예약 작업)가 먼저 행을 쥐고 있어도 같다 — 등록은 기다렸다가 거부, 주문 0건", async () => {
    await verifyVia("haru", SOOP("haru"));
    shiftCreator("haru", "link_checked_at = now() - interval '91 days'");
    expect((await recheck(CV.haru.creatorId, false)).error).toBeNull();
    shiftCreator("haru", "link_missing_at = now() - (public.cv_link_grace() + interval '1 minute')");
    const held = await holdRowLock("select public.cv_expire_link_grace()", 2);
    await untilCreatorRowBusy("haru");
    const r = await registerRaw(SEED.fanId, CV.haru.creatorId);
    await held.released;
    expect(r.error?.code).toBe(UNVERIFIED_CODE);
    expect(verified("haru")).toBe("f");
    expect(ordersTo("haru")).toBe("0");
  });

  it("INV-V24 (S24, 동시): 승인 취소와 등록이 함께 줄을 서도 — 등록이 먼저면 주문 1건이 남고 취소도 되고, 취소가 먼저면 등록 거부·주문 0건", async () => {
    await verifyVia("haru", SOOP("haru"));
    followForTest(SEED.fanId, CV.haru.creatorId);
    const held = await holdRowLock(creatorRowLockSql("haru"), 1);
    const [rv, reg] = await Promise.all([revoke(CV.haru.creatorId), registerRaw(SEED.fanId, CV.haru.creatorId)]);
    await held.released;
    expect(rv.error).toBeNull();
    expect(verified("haru")).toBe("f");
    if (reg.error === null) {
      expect(ordersTo("haru")).toBe("1");
    } else {
      expect(reg.error.code).toBe(UNVERIFIED_CODE);
      expect(ordersTo("haru")).toBe("0");
    }
  });
});
