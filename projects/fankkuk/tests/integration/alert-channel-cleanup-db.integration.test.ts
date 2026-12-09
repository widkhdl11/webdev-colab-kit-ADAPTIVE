import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { dispatchNotifications, type DispatchDeps } from "@/features/notification-dispatch/model/dispatch-notifications";
import type { ChannelMessage, NotificationChannel } from "@/features/notification-dispatch/api/channels";
import { adminClient, deleteTestBlocks, deleteTestOrders, payTestOrder, psql, registerTestOrder, SEED, signedInClient, testPhoneKeys } from "./helpers";
import { approve, FAN_PASS, fanSetsWaybill, inspect, paidGift, receiveAndLabel, waybill } from "./office-helpers";
import { labeled, measure, paidOrder } from "./difference-helpers";
import { CV, createCvAccounts, dropCvAccounts, ensureHandle, reject as cvReject, requestOk, resetCv, shiftApp, withdraw as cvWithdraw, as as cvAs } from "./creator-verification-helpers";
import { formatMonthDayKo } from "@/shared/lib/format/datetime";
import { shipParcelNow } from "./ship-batch-helpers";

// 알림 채널 정리 1차 (2026-12-09 결정 — docs/specs/notifications.md 2026-12-10 이력 줄).
// 끄는 알림(INV-N3·N14 · notification-batching INV-NB5) · 새 알림 넷(INV-N23~N26) · 추가 결제 금액·기한(INV-N18) · 템플릿 없는 꼭 가는 알림의 메일(INV-N6).
// 반송 주소 재알림 묶기(INV-N22)는 return-address-db 의 기한 시험이 본다.
// 「(manual/0045 뒤)」가 붙은 시험은 연락처 함수(개인정보 구역을 읽는다 — 사람이 적용)가 바뀌어야 통과한다. 적용 전에는 빨간불이 맞다.
// 승인함 시험(INV-N24 — 승인 줄이 생기는 쪽)은 승인 함수(settle_approval_sign — 개인정보 구역을 읽는다)에 알림 줄을 더하는
// supabase/manual/0046_approval_sign_gift_approved.sql 이 적용돼야 통과한다. 사람이 적용한다 — 적용 전에는 빨간불이 맞다(승인해도 gift_approved 줄이 없다).
// S6g 의 승인함 줄을 쓰는 시험도 0045·0046 둘 다 뒤에 통과한다.

/** 그 주문의 첫 상자에 사무실 상자 줄 — 없으면 입고된 것으로 만든다. 출고 줄은 발송 묶음에 상자를 넣고 닫아야 생긴다(notification-batching INV-NB6) */
function parcelOf(orderId: string): string {
  const found = psql(`select p.id from public.office_parcels p join public.boxes b on b.id = p.box_id where b.order_id = '${orderId}' order by b.seq limit 1`);
  if (found) return found;
  return (
    psql(
      `begin; set local session_replication_role = replica;
       insert into public.office_parcels (box_id, state, received_at) select b.id, 'received', now() from public.boxes b where b.order_id = '${orderId}' order by b.seq limit 1 returning id; commit;`,
    )
      .split("\n")
      .find((l) => /^[0-9a-f-]{36}$/.test(l)) ?? ""
  );
}

const OUTBOX = "public.notification_outbox";
const TEMPLATES = "public.notification_kakao_templates";
const HANEUL_FAN_ID = "00000000-0000-4000-a000-000000000005";
const TEST_INQUIRY_PREFIX = "시험-알림정리-";

afterEach(() => {
  deleteTestOrders();
  psql(`delete from public.inquiries where title like '${TEST_INQUIRY_PREFIX}%'`);
  psql(`delete from ${OUTBOX}`);
  psql(`delete from ${TEMPLATES}`);
});

const staff = (): Promise<SupabaseClient> => signedInClient("fankkuk_staff");

/** 그 주문의 줄을 「종류|차례|받는 아이디|통로」로 */
function rows(orderId: string, kinds: string[]): string[] {
  const out = psql(
    `select o.kind || '|' || o.round || '|' || p.login_id || '|' || o.channel from ${OUTBOX} o join public.profiles p on p.id = o.account_id
     where o.order_id = '${orderId}' and o.kind in (${kinds.map((k) => `'${k}'`).join(",")}) order by 1`,
  );
  return out === "" ? [] : out.split("\n");
}

function claimOneRow(id: string): Record<string, unknown> {
  psql(`update ${OUTBOX} set next_attempt_at = case when id = '${id}' then now() - interval '1 second' else now() + interval '1 day' end where status = 'pending'`);
  const out = psql(`select row_to_json(c)::text from public.notification_claim(1) c`);
  const row = JSON.parse(out) as Record<string, unknown>;
  if (row.id !== id) throw new Error(`꺼낸 줄이 다르다: ${out}`);
  return row;
}

function claimStatus(id: string): string {
  psql(`update ${OUTBOX} set next_attempt_at = case when id = '${id}' then now() - interval '1 second' else now() + interval '1 day' end where status = 'pending'`);
  psql(`select count(*) from public.notification_claim(1)`);
  return psql(`select status || coalesce('|' || error_code, '') from ${OUTBOX} where id = '${id}'`);
}

type Capture = NotificationChannel & { sent: ChannelMessage[] };
function capture(): Capture {
  const sent: ChannelMessage[] = [];
  return {
    sent,
    fake: false,
    async send(m) {
      sent.push(m);
      return { providerMessageId: null };
    },
    lookup: null,
  };
}
function depsWith(email: Capture): DispatchDeps {
  return { admin: adminClient(), phoneKeys: testPhoneKeys, appOrigin: "http://127.0.0.1:3311", chooseChannels: () => ({ email, kakao: null }) };
}

// ── 끄는 알림 ───────────────────────────────────────────────────────

describe("끄는 알림 — 입고·검수 끝·상자 도착·받았다고 확인 (INV-N3·N14, notification-batching INV-NB5)", () => {
  it("INV-N3 · N14 (S3e·S14): 상자 둘인 주문 — 두 상자 입고·검수까지 입고·검수 끝·상자 도착 줄이 하나도 없고, 하루 묶음 소식도 없다", async () => {
    const g = await paidGift(2);
    await approve(g);
    const op = await staff();
    const qrs: string[] = [];
    for (const boxId of g.boxIds) {
      const no = waybill();
      await fanSetsWaybill(boxId, no);
      qrs.push(await receiveAndLabel(op, no));
    }
    for (const qr of qrs) expect(await inspect(op, qr, FAN_PASS)).toBe("inspected");
    expect(psql(`select status from public.orders where id = '${g.orderId}'`)).toBe("inspected");
    expect(rows(g.orderId, ["arrived", "inspected", "box_arrived"])).toEqual([]);
    const parcels = `select id from public.office_parcels where box_id in (${g.boxIds.map((b) => `'${b}'`).join(",")})`;
    expect(psql(`select count(*) from ${OUTBOX} where kind = 'box_arrived' and parcel_id in (${parcels})`)).toBe("0");
    expect(psql(`select count(*) from public.notification_digest_items where kind = 'box_arrived' and parcel_id in (${parcels})`)).toBe("0");
  });

  it("INV-N3 · N14 (실패경로): 공통 함수를 끈 종류로 직접 불러도 줄이 생기지 않는다 — 출고(shipped)는 발송 묶음이 닫힐 때 그대로 생긴다(2026-12-10)", async () => {
    const g = await paidGift(1);
    const parcel = "null";
    for (const kind of ["arrived", "inspected", "box_arrived", "gift_received"]) {
      expect(psql(`select public.notification_enqueue('${kind}', '${g.orderId}', null, 1::smallint, '${SEED.fanId}', now())`)).toBe("0");
    }
    psql(`select public.gift_reply_enqueue('gift_received', '${g.orderId}', ${parcel}, '${SEED.fanId}')`);
    expect(rows(g.orderId, ["arrived", "inspected", "box_arrived", "gift_received"])).toEqual([]);
    // 끄지 않은 종류는 그대로 — 바로 받기를 켠 팬에게 출고 줄
    psql(`insert into public.notification_preferences (account_id, instant) values ('${SEED.fanId}', true) on conflict (account_id) do update set instant = true`);
    shipParcelNow(g.orderId, parcelOf(g.orderId));
    expect(rows(g.orderId, ["shipped"])).toEqual(["shipped|1|byeolbit_fan|email"]);
  });
});

// ── 결제 완료 (INV-N23) ─────────────────────────────────────────────

describe("결제 완료 알림 (INV-N23)", () => {
  it("INV-N23 (S23): 결제가 끝나면 보낸 팬에게 결제 완료 줄 하나(템플릿 없으면 메일만) — 결제 확정이 다시 와도 늘지 않고, 꼭 가는 알림이다", async () => {
    const o = await registerTestOrder(1);
    await payTestOrder(o);
    expect(rows(o.orderId, ["payment_done"])).toEqual(["payment_done|1|byeolbit_fan|email"]);
    await payTestOrder(o);
    expect(rows(o.orderId, ["payment_done"])).toEqual(["payment_done|1|byeolbit_fan|email"]);
    const id = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'payment_done'`);
    const c = claimOneRow(id);
    expect([c.kind, c.order_no, c.must_deliver]).toEqual(["payment_done", o.orderNo, true]);
  });

  it("INV-N23 (S23): 결제 완료 알림톡 템플릿이 있으면 카카오 줄도 하나 생긴다", async () => {
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('payment_done', 'KA01TP_TEST')`);
    const o = await registerTestOrder(1);
    await payTestOrder(o);
    expect(rows(o.orderId, ["payment_done"])).toEqual(["payment_done|1|byeolbit_fan|email", "payment_done|1|byeolbit_fan|kakao"]);
  });

  it("INV-N23 (S23, 실패경로): 차액 결제가 끝나도 결제 완료 줄은 늘지 않는다", async () => {
    const o = await paidOrder(["small"]);
    const qr = await labeled(o.boxIds[0]!);
    expect((await measure(qr, "medium")).error).toBeNull();
    const toss = psql(`select toss_order_id from public.payments where order_id = '${o.orderId}' and kind = 'difference'`);
    expect(toss).not.toBe("");
    const { error } = await adminClient().rpc("settle_payment", {
      p_toss_order_id: toss, p_status: "done", p_payment_key: `pk_${toss}`, p_request_id: `apr_diff_${toss}`, p_payload: "x", p_requested_at: new Date().toISOString(),
    });
    expect(error).toBeNull();
    expect(psql(`select status from public.payments where toss_order_id = '${toss}'`)).toBe("done");
    expect(rows(o.orderId, ["payment_done"])).toEqual(["payment_done|1|byeolbit_fan|email"]);
  });

  it("INV-N23 (S23b, 실패경로): 차단으로 결제 전에 거절된 주문이 뒤늦게 결제되면 결제 완료 줄 없이 거절 알림만", async () => {
    const haru = await signedInClient("haru_creator");
    const blockedOrder = await registerTestOrder(1, { senderId: HANEUL_FAN_ID });
    const blocked = { ...blockedOrder, requestId: await payTestOrder(blockedOrder) };
    const latePaid = await registerTestOrder(1, { senderId: HANEUL_FAN_ID });
    expect((await haru.rpc("decline_gift", { p_request_id: blocked.requestId, p_block: true })).error).toBeNull();
    await payTestOrder(latePaid);
    expect(rows(latePaid.orderId, ["payment_done", "gift_undelivered"])).toEqual(["gift_undelivered|1|haneul_fan|email"]);
    deleteTestBlocks();
  });
});

// ── 승인함 (INV-N24) ────────────────────────────────────────────────

describe("승인함 알림 (INV-N24)", () => {
  it("INV-N24 (S24): 하루가 승인하면 별빛에게 승인함 줄 하나 — 꺼낼 때 하루의 공개 이름이 들어가고 꼭 가는 알림이다. 메일 본문에 이름이 들어간다", async () => {
    const g = await paidGift();
    expect(rows(g.orderId, ["gift_approved"])).toEqual([]);
    await approve(g);
    expect(rows(g.orderId, ["gift_approved"])).toEqual(["gift_approved|1|byeolbit_fan|email"]);
    const id = psql(`select id from ${OUTBOX} where order_id = '${g.orderId}' and kind = 'gift_approved'`);
    const haruName = psql(`select coalesce(c.name, p.nickname) from public.creators c join public.profiles p on p.id = c.profile_id where c.id = '${SEED.haruCreatorId}'`);
    const c = claimOneRow(id);
    expect([c.sender_name, c.order_no, c.must_deliver]).toEqual([haruName, g.orderNo, true]);
    psql(`update ${OUTBOX} set status = 'pending', claimed_at = null where id = '${id}'`);
    const email = capture();
    expect((await dispatchNotifications(depsWith(email))).ok).toBe(true);
    const mine = email.sent.filter((m) => m.outboxId === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toContain(`${haruName}님이 선물을 승인했습니다`);
  });

  it("INV-N24 (S24, 실패경로): 거절하면 승인함 줄이 없다", async () => {
    const g = await paidGift();
    expect((await (await signedInClient("haru_creator")).rpc("decline_gift", { p_request_id: g.requestId, p_block: false })).error).toBeNull();
    expect(rows(g.orderId, ["gift_approved"])).toEqual([]);
  });
});

// ── 1:1 문의 답변 (INV-N25) ─────────────────────────────────────────

describe("1:1 문의 답변 알림 (INV-N25)", () => {
  async function inquiry(): Promise<string> {
    const r = await (await signedInClient("byeolbit_fan")).rpc("create_inquiry", {
      p_kind: "shipping", p_title: `${TEST_INQUIRY_PREFIX}배송`, p_body: "선물이 아직 안 갔어요.", p_order_no: null,
    });
    if (r.error) throw new Error(`create_inquiry 실패: ${r.error.message}`);
    return r.data as string;
  }
  const replyRows = (inquiryId: string) =>
    psql(`select string_agg(o.kind || '|' || p.login_id || '|' || o.channel, ',') from ${OUTBOX} o join public.profiles p on p.id = o.account_id where o.inquiry_id = '${inquiryId}'`);

  it("INV-N25 (S25): 운영자가 답변을 등록하면 문의를 남긴 별빛에게 답변 알림 줄 하나 — 주문번호 없이, 꼭 가는 알림. 메일에 문의·답변 내용이 없다", async () => {
    const id = await inquiry();
    expect(replyRows(id)).toBe("");
    expect((await (await staff()).rpc("admin_answer_inquiry", { p_id: id, p_answer: "오늘 출고돼요." })).error).toBeNull();
    expect(replyRows(id)).toBe("inquiry_reply|byeolbit_fan|email");
    const rowId = psql(`select id from ${OUTBOX} where inquiry_id = '${id}'`);
    const c = claimOneRow(rowId);
    expect([c.kind, c.order_no, c.must_deliver]).toEqual(["inquiry_reply", null, true]);
    psql(`update ${OUTBOX} set status = 'pending', claimed_at = null where id = '${rowId}'`);
    const email = capture();
    expect((await dispatchNotifications(depsWith(email))).ok).toBe(true);
    const mine = email.sent.filter((m) => m.outboxId === rowId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).not.toContain("오늘 출고돼요");
    expect(mine[0]!.text).not.toContain("선물이 아직 안 갔어요");
    expect(mine[0]!.text).not.toContain(TEST_INQUIRY_PREFIX);
  });

  it("INV-N25 (실패경로): 이미 답한 문의에 다시 답하면 거부되고 줄은 그대로 하나", async () => {
    const id = await inquiry();
    const op = await staff();
    expect((await op.rpc("admin_answer_inquiry", { p_id: id, p_answer: "첫 답" })).error).toBeNull();
    expect((await op.rpc("admin_answer_inquiry", { p_id: id, p_answer: "둘째 답" })).error?.code).toBe("55000");
    expect(replyRows(id)).toBe("inquiry_reply|byeolbit_fan|email");
  });
});

// ── 채널 인증 안내 (INV-N26) ────────────────────────────────────────

describe("채널 인증 안내 메일 (INV-N26)", () => {
  beforeAll(() => {
    createCvAccounts();
    resetCv();
  });
  afterAll(() => dropCvAccounts());
  afterEach(() => resetCv());

  const ggul = CV.ggul;
  const created = (ago: string) => psql(`update public.creators set channel_created_at = now() - interval '${ago}' where id = '${ggul.creatorId}'`);
  const verifyRows = () =>
    psql(`select coalesce(string_agg(round || '|' || channel, ',' order by round, channel), '') from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}'`);
  const runDue = async () => {
    const r = await adminClient().rpc("notification_enqueue_due");
    if (r.error) throw new Error(`notification_enqueue_due 실패: ${r.error.message}`);
  };

  it("INV-N26 (S26): 채널을 만들고 24시간이 지났고 인증 요청이 없으면 차례 1 메일 줄 하나(두 번 돌려도 하나), 7일째에 차례 2 — 카카오 줄은 없고 꼭 가는 알림이 아니다", async () => {
    created("23 hours 59 minutes");
    await runDue();
    expect(verifyRows()).toBe("");
    created("24 hours");
    await runDue();
    await runDue();
    expect(verifyRows()).toBe("1|email");
    created("6 days 23 hours");
    await runDue();
    expect(verifyRows()).toBe("1|email");
    created("7 days");
    await runDue();
    await runDue();
    expect(verifyRows()).toBe("1|email,2|email");
    const id = psql(`select id from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}' and round = 1`);
    const c = claimOneRow(id);
    expect([c.kind, c.order_no, c.must_deliver, c.nickname]).toEqual(["channel_verify", null, false, ggul.name]);
  });

  it("INV-N26 (S26, 실패경로): 인증을 요청한 크리에이터 — 줄을 만들지 않고, 이미 만든 줄은 꺼낼 때 건너뜀. 8일이 지난 채널·채널 만든 시각이 없는 계정에는 만들지 않는다", async () => {
    created("25 hours");
    await runDue();
    const id = psql(`select id from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}'`);
    expect(id).not.toBe("");
    ensureHandle("ggul");
    const req = await (await cvAs("ggul")).rpc("request_creator_verification", { p_channel_url: "https://www.youtube.com/@GgulDanji" });
    expect(req.error).toBeNull();
    expect(claimStatus(id)).toBe("skipped|channel_verify_not_needed");
    created("7 days 1 hour");
    await runDue();
    expect(verifyRows()).toBe("1|email");
    psql(`delete from ${OUTBOX} where kind = 'channel_verify'`);
    resetCv();
    created("8 days 1 minute");
    await runDue();
    expect(verifyRows()).toBe("");
    psql(`update public.creators set channel_created_at = null where id = '${ggul.creatorId}'`);
    await runDue();
    expect(verifyRows()).toBe("");
  });

  it("INV-N26 (기한 지난 신청): 올리기 기한이 지난 코드 신청은 「인증 요청함」이 아니다 — 줄을 만들고 꺼낼 때 건너뛰지 않는다. 기한 안의 신청은 막는다", async () => {
    created("25 hours");
    const a = await requestOk("ggul", "https://www.youtube.com/@GgulDanji");
    // 옛 인증 코드 신청(코드 받음)으로 둔다 — 기한(7일) 안이면 살아 있는 신청이다
    shiftApp(a.application_id, "status = 'issued', issued_at = now() - interval '1 day'");
    await runDue();
    expect(verifyRows()).toBe("");
    shiftApp(a.application_id, "issued_at = now() - interval '8 days'");
    await runDue();
    expect(verifyRows()).toBe("1|email");
    const id = psql(`select id from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}'`);
    expect(claimStatus(id)).toBe("sending");
  });

  it("INV-N26 (반려): 지금 반려된 상태면 만들지 않고 꺼낼 때도 건너뛴다 — 반려 뒤 다시 요청했다가 거둔 크리에이터는 막지 않는다", async () => {
    created("25 hours");
    const first = await requestOk("ggul", "https://www.youtube.com/@GgulDanji");
    expect((await cvReject(first.application_id)).error).toBeNull();
    await runDue();
    expect(verifyRows()).toBe("");
    // 이미 만든 줄이 있었어도 지금 반려 상태면 꺼낼 때 건너뛴다
    psql(`insert into ${OUTBOX} (kind, round, account_id, channel, event_at) values ('channel_verify', 1, '${ggul.id}', 'email', now())`);
    const early = psql(`select id from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}'`);
    expect(claimStatus(early)).toBe("skipped|channel_verify_not_needed");
    psql(`delete from ${OUTBOX} where kind = 'channel_verify'`);
    // 다시 요청 → 거둠: 마지막 신청은 반려가 아니다
    const second = await requestOk("ggul", "https://www.youtube.com/@GgulDanji");
    expect((await cvWithdraw("ggul", second.application_id)).error).toBeNull();
    await runDue();
    expect(verifyRows()).toBe("1|email");
    const id = psql(`select id from ${OUTBOX} where kind = 'channel_verify' and account_id = '${ggul.id}'`);
    expect(claimStatus(id)).toBe("sending");
  });

  it("INV-N26: 채널 만들기가 빈 닉네임을 처음 채우는 순간 채널을 만든 시각이 남는다", async () => {
    psql(
      `begin; set local session_replication_role = replica; update public.profiles set nickname = null where id = '${ggul.id}'; update public.creators set name = null, channel_created_at = null where id = '${ggul.creatorId}'; commit;`,
    );
    // 채널 만들기는 태그를 1~5개 받는다 — 숨기지 않은 선택지 하나
    const tag = psql("select id from public.creator_tag_options where not hidden order by position limit 1");
    const r = await (await cvAs("ggul")).rpc("create_my_channel", { p_nickname: ggul.name, p_fan_name: null, p_tag_ids: [tag], p_custom_tag: null });
    expect(r.error).toBeNull();
    expect(psql(`select (channel_created_at > now() - interval '1 minute')::text from public.creators where id = '${ggul.creatorId}'`)).toBe("true");
  });
});

// ── 추가 결제 요청의 금액·기한 (INV-N18) ───────────────────────────

describe("추가 결제 요청 — 금액과 기한 (INV-N18)", () => {
  it("INV-N18 (S18): 꺼낼 때 그 상자의 추가 금액과 기한(검수 완료 + 결제 기한)을 DB 가 정하고, 메일에 금액과 날짜가 들어간다", async () => {
    const o = await paidOrder(["small"]);
    const qr = await labeled(o.boxIds[0]!);
    expect((await measure(qr, "medium")).error).toBeNull();
    expect(await inspect(await staff(), qr, FAN_PASS)).toBe("inspected");
    const id = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'difference_due' and channel = 'email'`);
    const amount = Number(psql(`select amount_krw from public.payments where order_id = '${o.orderId}' and kind = 'difference'`));
    const due = psql(`select to_json(public.difference_due_at('${o.boxIds[0]}'))#>>'{}'`);
    expect(amount).toBeGreaterThan(0);
    const c = claimOneRow(id);
    expect(c.amount_krw).toBe(amount);
    expect(Date.parse(c.due_at as string)).toBe(Date.parse(due));
    psql(`update ${OUTBOX} set status = 'pending', claimed_at = null where id = '${id}'`);
    const email = capture();
    expect((await dispatchNotifications(depsWith(email))).ok).toBe(true);
    const mine = email.sent.filter((m) => m.outboxId === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toContain(`${amount.toLocaleString("ko-KR")}원`);
    expect(mine[0]!.text).toContain(formatMonthDayKo(due));
  });
});

// ── 템플릿 없는 꼭 가는 알림의 메일 (INV-N6) ───────────────────────

describe("꼭 가는 알림 메일 — 알림톡 템플릿이 없으면 이메일을 끈 사람에게도 (INV-N6, manual/0045 뒤)", () => {
  const notifyEmail = (on: boolean) => psql(`update pii.account_contacts set notify_email = ${on} where account_id = '${SEED.fanId}'`);
  afterEach(() => notifyEmail(true));

  it("INV-N6 (S6g): 이메일을 끈 별빛 — 템플릿이 없는 꼭 가는 알림(결제 완료)은 메일이 가고, 템플릿이 있으면 건너뛴다. 꼭 가는 알림이 아닌 종류는 템플릿이 없어도 건너뛴다", async () => {
    notifyEmail(false);
    const o = await registerTestOrder(1);
    await payTestOrder(o);
    const email = capture();
    await dispatchNotifications(depsWith(email));
    const paid = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'payment_done' and channel = 'email'`);
    expect(psql(`select status from ${OUTBOX} where id = '${paid}'`)).toBe("sent");
    expect(email.sent.filter((m) => m.outboxId === paid)).toHaveLength(1);

    // 템플릿이 있는 종류 — 메일은 이메일 칸을 따른다(2026-12-03)
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('gift_approved', 'KA01TP_TEST')`);
    const g = await paidGift();
    await approve(g);
    await dispatchNotifications(depsWith(email));
    expect(psql(`select status || '|' || coalesce(error_code, '') from ${OUTBOX} where order_id = '${g.orderId}' and kind = 'gift_approved' and channel = 'email'`)).toBe("skipped|no_contact");

    // 꼭 가는 알림이 아닌 종류(출고) — 템플릿이 없어도 이메일 칸을 따른다
    psql(`insert into public.notification_preferences (account_id, instant) values ('${SEED.fanId}', true) on conflict (account_id) do update set instant = true`);
    shipParcelNow(g.orderId, parcelOf(g.orderId));
    await dispatchNotifications(depsWith(email));
    expect(psql(`select status || '|' || coalesce(error_code, '') from ${OUTBOX} where order_id = '${g.orderId}' and kind = 'shipped' and channel = 'email'`)).toBe("skipped|no_contact");
  });

  it("INV-N6 (S6g 반대편): 템플릿이 있는 꼭 가는 알림(승인함)도 이메일 칸을 켠 사람에게는 메일이 간다", async () => {
    notifyEmail(true);
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('gift_approved', 'KA01TP_TEST')`);
    const g = await paidGift();
    await approve(g);
    const email = capture();
    await dispatchNotifications(depsWith(email));
    const id = psql(`select id from ${OUTBOX} where order_id = '${g.orderId}' and kind = 'gift_approved' and channel = 'email'`);
    expect(psql(`select status from ${OUTBOX} where id = '${id}'`)).toBe("sent");
    expect(email.sent.filter((m) => m.outboxId === id)).toHaveLength(1);
  });
});
